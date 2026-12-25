"""Gọi API Pexels / Pixabay (chỉ API chính thức, có khoá của người dùng).

- Tìm theo từ khoá (ưu tiên khung dọc), trả kết quả chung một dạng `StockItem`.
- Lấy lại đúng một mục theo id trước khi tải: không bao giờ tải URL do trình duyệt gửi lên.
- Chọn file nhỏ nhất đủ nét (cảnh nền sẽ bị làm mờ nên 540–720p là đủ).
"""

import time
from dataclasses import asdict, dataclass
from typing import Protocol

import httpx

PEXELS_API = "https://api.pexels.com"
PIXABAY_API = "https://pixabay.com/api"
PEXELS_LICENSE = "Pexels License (miễn phí, không bắt buộc ghi công)"
PIXABAY_LICENSE = "Pixabay Content License (miễn phí, không bắt buộc ghi công)"
MIN_WIDTH, MAX_WIDTH = 540, 1280
KINDS = ("video", "image")


class StockError(RuntimeError):
    def __init__(self, code: str, message: str, status: int | None = None):
        super().__init__(message)
        self.code = code
        self.status = status


@dataclass
class StockItem:
    provider: str
    id: str
    kind: str  # video | image
    thumb: str
    width: int
    height: int
    duration: float | None
    author: str
    author_url: str
    page_url: str
    license: str
    download_url: str = ""  # chỉ dùng phía backend, không trả cho trình duyệt

    @property
    def portrait(self) -> bool:
        return self.height > self.width

    def public(self) -> dict:
        d = asdict(self)
        d.pop("download_url")
        d["portrait"] = self.portrait
        return d


class StockProvider(Protocol):
    name: str

    def search(self, query: str, kind: str, page: int = 1) -> list[StockItem]: ...

    def get(self, item_id: str, kind: str) -> StockItem: ...

    def check(self) -> int: ...


def _pick_file(files: list[dict], w_key: str = "width") -> dict | None:
    """File nhỏ nhất có chiều ngắn ≥ MIN_WIDTH và không quá MAX_WIDTH; không có thì nhỏ nhất."""
    usable = [f for f in files if f.get("link") or f.get("url")]
    if not usable:
        return None

    def short_side(f: dict) -> int:
        return min(int(f.get(w_key) or 0), int(f.get("height") or 0)) or int(f.get(w_key) or 0)

    good = [f for f in usable if MIN_WIDTH <= short_side(f) <= MAX_WIDTH]
    pool = good or usable
    return min(pool, key=lambda f: abs(short_side(f) - 720))


def _raise_for(res: httpx.Response, provider: str) -> None:
    if res.status_code in (401, 403) or (
        provider == "pixabay" and res.status_code == 400 and "key" in res.text.lower()
    ):
        raise StockError("invalid_key", "API key không hợp lệ hoặc đã bị thu hồi", res.status_code)
    if res.status_code == 429:
        raise StockError("rate_limited", "Gọi API quá nhiều lần", 429)
    if res.status_code == 404:
        raise StockError("not_found", "Không tìm thấy mục này trên kho", 404)
    if res.status_code >= 500:
        raise StockError("server_error", "Máy chủ kho đang gặp sự cố", res.status_code)
    if res.status_code >= 400:
        raise StockError(
            "bad_request", f"Yêu cầu không hợp lệ ({res.status_code})", res.status_code
        )


def _get(http: httpx.Client, url: str, provider: str, **kw) -> dict:
    try:
        res = http.get(url, timeout=15, **kw)
    except httpx.TimeoutException as e:
        raise StockError("timeout", "Hết thời gian chờ phản hồi") from e
    except httpx.HTTPError as e:
        raise StockError("network", "Không kết nối được máy chủ") from e
    _raise_for(res, provider)
    try:
        return res.json()
    except ValueError as e:
        raise StockError("bad_response", "Kho trả về dữ liệu không đọc được") from e


class PexelsClient:
    name = "pexels"

    def __init__(self, api_key: str, http: httpx.Client):
        self.http = http
        self.headers = {"Authorization": api_key}

    def _video(self, v: dict) -> StockItem:
        f = _pick_file(v.get("video_files") or []) or {}
        user = v.get("user") or {}
        return StockItem(
            "pexels",
            str(v["id"]),
            "video",
            v.get("image") or "",
            # kích thước của đúng file sẽ tải (≤720p), không phải bản gốc 4K
            int(f.get("width") or v.get("width") or 0),
            int(f.get("height") or v.get("height") or 0),
            float(v["duration"]) if v.get("duration") else None,
            user.get("name") or "",
            user.get("url") or "",
            v.get("url") or "",
            PEXELS_LICENSE,
            f.get("link") or "",
        )

    def _photo(self, p: dict) -> StockItem:
        src = p.get("src") or {}
        return StockItem(
            "pexels",
            str(p["id"]),
            "image",
            src.get("tiny") or src.get("medium") or "",
            int(p.get("width") or 0),
            int(p.get("height") or 0),
            None,
            p.get("photographer") or "",
            p.get("photographer_url") or "",
            p.get("url") or "",
            PEXELS_LICENSE,
            src.get("portrait") or src.get("large") or src.get("original") or "",
        )

    def search(self, query: str, kind: str, page: int = 1) -> list[StockItem]:
        params = {"query": query, "orientation": "portrait", "per_page": 15, "page": page}
        if kind == "video":
            data = _get(
                self.http,
                f"{PEXELS_API}/videos/search",
                "pexels",
                params=params,
                headers=self.headers,
            )
            return [self._video(v) for v in data.get("videos", [])]
        data = _get(
            self.http, f"{PEXELS_API}/v1/search", "pexels", params=params, headers=self.headers
        )
        return [self._photo(p) for p in data.get("photos", [])]

    def get(self, item_id: str, kind: str) -> StockItem:
        if kind == "video":
            return self._video(
                _get(
                    self.http,
                    f"{PEXELS_API}/videos/videos/{item_id}",
                    "pexels",
                    headers=self.headers,
                )
            )
        return self._photo(
            _get(self.http, f"{PEXELS_API}/v1/photos/{item_id}", "pexels", headers=self.headers)
        )

    def check(self) -> int:
        data = _get(
            self.http,
            f"{PEXELS_API}/v1/search",
            "pexels",
            params={"query": "nature", "per_page": 1},
            headers=self.headers,
        )
        return int(data.get("total_results") or 0)


# Pixabay yêu cầu lưu tạm kết quả tìm kiếm 24 giờ (và giới hạn 100 lượt/60 giây):
# cùng khoá + từ khoá + loại trong 24 giờ thì dùng lại kết quả cũ, không gọi API.
CACHE_TTL = 24 * 3600
_SEARCH_CACHE: dict[tuple, tuple[float, list]] = {}


def _cached(key: tuple, fetch):
    now = time.monotonic()
    hit = _SEARCH_CACHE.get(key)
    if hit and now - hit[0] < CACHE_TTL:
        return hit[1]
    items = fetch()
    if len(_SEARCH_CACHE) > 500:
        _SEARCH_CACHE.clear()
    _SEARCH_CACHE[key] = (now, items)
    return items


class PixabayClient:
    name = "pixabay"

    def __init__(self, api_key: str, http: httpx.Client):
        self.http = http
        self.key = api_key

    def _video(self, v: dict) -> StockItem:
        sizes = v.get("videos") or {}
        files = [{**f, "link": f.get("url")} for f in sizes.values() if isinstance(f, dict)]
        f = _pick_file(files) or {}
        tiny = sizes.get("tiny") or sizes.get("small") or {}
        return StockItem(
            "pixabay",
            str(v["id"]),
            "video",
            tiny.get("thumbnail") or "",
            int(f.get("width") or 0),
            int(f.get("height") or 0),
            float(v["duration"]) if v.get("duration") else None,
            v.get("user") or "",
            f"https://pixabay.com/users/{v.get('user')}-{v.get('user_id')}/"
            if v.get("user")
            else "",
            v.get("pageURL") or "",
            PIXABAY_LICENSE,
            f.get("link") or "",
        )

    def _photo(self, p: dict) -> StockItem:
        return StockItem(
            "pixabay",
            str(p["id"]),
            "image",
            p.get("previewURL") or p.get("webformatURL") or "",
            int(p.get("imageWidth") or 0),
            int(p.get("imageHeight") or 0),
            None,
            p.get("user") or "",
            f"https://pixabay.com/users/{p.get('user')}-{p.get('user_id')}/"
            if p.get("user")
            else "",
            p.get("pageURL") or "",
            PIXABAY_LICENSE,
            p.get("largeImageURL") or p.get("webformatURL") or "",
        )

    def _params(self, **kw) -> dict:
        return {"key": self.key, "safesearch": "true", **kw}

    def search(self, query: str, kind: str, page: int = 1) -> list[StockItem]:
        key = (hash(self.key), query.lower().strip(), kind, page)
        return _cached(key, lambda: self._search(query, kind, page))

    def _search(self, query: str, kind: str, page: int) -> list[StockItem]:
        if kind == "video":
            data = _get(
                self.http,
                f"{PIXABAY_API}/videos/",
                "pixabay",
                params=self._params(q=query, per_page=20, page=page),
            )
            items = [self._video(v) for v in data.get("hits", [])]
        else:
            data = _get(
                self.http,
                f"{PIXABAY_API}/",
                "pixabay",
                params=self._params(
                    q=query, per_page=15, page=page, orientation="vertical", image_type="photo"
                ),
            )
            items = [self._photo(p) for p in data.get("hits", [])]
        return sorted(items, key=lambda i: not i.portrait)  # khung dọc lên trước

    def get(self, item_id: str, kind: str) -> StockItem:
        url = f"{PIXABAY_API}/videos/" if kind == "video" else f"{PIXABAY_API}/"
        hits = _get(self.http, url, "pixabay", params=self._params(id=item_id)).get("hits") or []
        if not hits:
            raise StockError("not_found", "Không tìm thấy mục này trên kho", 404)
        return self._video(hits[0]) if kind == "video" else self._photo(hits[0])

    def check(self) -> int:
        data = _get(
            self.http, f"{PIXABAY_API}/", "pixabay", params=self._params(q="nature", per_page=3)
        )
        return int(data.get("totalHits") or 0)


def make_provider(name: str, api_key: str, http: httpx.Client) -> StockProvider:
    if name == "pexels":
        return PexelsClient(api_key, http)
    if name == "pixabay":
        return PixabayClient(api_key, http)
    raise StockError("bad_request", "Kho không hỗ trợ")
