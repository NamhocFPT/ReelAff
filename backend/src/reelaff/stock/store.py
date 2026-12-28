"""Tải cảnh nền về `data/media/stock/` một lần rồi dùng lại (theo kho + id + loại + người dùng)."""

import re
import uuid
from pathlib import Path

import httpx
from sqlmodel import Session, select

from reelaff.models import StockAsset, User
from reelaff.stock.providers import StockError, StockItem

MAX_VIDEO_BYTES = 25 * 1024 * 1024  # video nền nhỏ (540–720p) thường 2–10 MB
MAX_IMAGE_BYTES = 10 * 1024 * 1024
SAFE_NAME = re.compile(r"^(pexels|pixabay|gemini)-[a-z0-9]+-[a-f0-9]{8}\.(mp4|jpg|png|webp)$")
ALLOWED_HOSTS = (
    "pexels.com",
    "pixabay.com",
    "vimeo.com",  # Pexels phát video qua CDN Vimeo
    "vimeocdn.com",
)


def stock_dir(media_root: Path) -> Path:
    path = Path(media_root) / "stock"
    path.mkdir(parents=True, exist_ok=True)
    return path


def _host_ok(url: str) -> bool:
    host = httpx.URL(url).host.lower()
    return url.startswith("https://") and any(
        host == h or host.endswith("." + h) for h in ALLOWED_HOSTS
    )


def _ext(item: StockItem, content_type: str) -> str:
    if item.kind == "video":
        return "mp4"
    if "png" in content_type:
        return "png"
    if "webp" in content_type:
        return "webp"
    return "jpg"


def find_cached(session: Session, user: User, item_provider: str, item_id: str, kind: str):
    return session.exec(
        select(StockAsset).where(
            StockAsset.user_id == user.id,
            StockAsset.provider == item_provider,
            StockAsset.external_id == item_id,
            StockAsset.kind == kind,
        )
    ).first()


def download(
    session: Session,
    user: User,
    http: httpx.Client,
    media_root: Path,
    item: StockItem,
    query: str = "",
) -> tuple[StockAsset, bool]:
    """Trả (asset, đã_có_sẵn). Chỉ tải từ máy chủ của kho; giới hạn dung lượng."""
    cached = find_cached(session, user, item.provider, item.id, item.kind)
    if cached and (stock_dir(media_root) / cached.file_name).exists():
        return cached, True
    if not item.download_url or not _host_ok(item.download_url):
        raise StockError("bad_file", "Kho không trả về file tải được cho mục này")
    limit = MAX_VIDEO_BYTES if item.kind == "video" else MAX_IMAGE_BYTES
    data = bytearray()
    try:
        with http.stream("GET", item.download_url, timeout=60, follow_redirects=True) as res:
            if res.status_code >= 400:
                raise StockError("download_failed", f"Tải file thất bại ({res.status_code})")
            if not _host_ok(str(res.url)):
                raise StockError("bad_file", "File chuyển hướng tới máy chủ lạ, đã chặn")
            content_type = res.headers.get("content-type", "")
            for chunk in res.iter_bytes():
                data.extend(chunk)
                if len(data) > limit:
                    raise StockError(
                        "too_large",
                        f"File quá lớn (trên {limit // (1024 * 1024)} MB), chọn mục khác",
                    )
    except httpx.TimeoutException as e:
        raise StockError("timeout", "Hết thời gian tải file") from e
    except httpx.HTTPError as e:
        raise StockError("network", "Không tải được file") from e
    if not data:
        raise StockError("bad_file", "File tải về bị rỗng")
    name = f"{item.provider}-{item.id.lower()}-{uuid.uuid4().hex[:8]}.{_ext(item, content_type)}"
    if not SAFE_NAME.match(name):
        raise StockError("bad_file", "Mã mục không hợp lệ")
    (stock_dir(media_root) / name).write_bytes(bytes(data))
    asset = cached or StockAsset(
        user_id=user.id, provider=item.provider, external_id=item.id, kind=item.kind, file_name=name
    )
    asset.file_name = name
    asset.width, asset.height, asset.duration = item.width, item.height, item.duration
    asset.author, asset.author_url = item.author[:120], item.author_url[:300]
    asset.page_url, asset.license, asset.query = item.page_url[:300], item.license, query[:80]
    session.add(asset)
    session.commit()
    session.refresh(asset)
    return asset, False


def credit_line(asset: StockAsset) -> str:
    if asset.provider == "gemini":
        return "Ảnh AI · Gemini"
    source = "Pexels" if asset.provider == "pexels" else "Pixabay"
    who = f"{asset.author} / " if asset.author else ""
    return f"{who}{source}"
