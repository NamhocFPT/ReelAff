"""YouTube Data API v3: video thịnh hành theo quốc gia và tìm video nhiều lượt xem gần đây.

Chỉ đọc siêu dữ liệu công khai (tiêu đề, kênh, lượt xem, ảnh thu nhỏ chính thức). Không tải video.
Chi phí hạn mức (quota) theo tài liệu Google: videos.list = 1 đơn vị, search.list = 100 đơn vị;
mặc định mỗi dự án có 10.000 đơn vị/ngày, reset lúc 0h giờ Thái Bình Dương.
"""

import re
from dataclasses import asdict, dataclass
from datetime import UTC, datetime, timedelta

import httpx

API = "https://www.googleapis.com/youtube/v3"
DAILY_QUOTA = 10_000
UNITS = {"videos": 1, "search": 100}
SHORT_MAX_SECONDS = 60

# Danh mục phổ biến (videoCategoryId). Một số danh mục không có bảng "thịnh hành" ở VN.
CATEGORIES = {
    "": "Tất cả",
    "26": "Mẹo & phong cách",
    "22": "Đời sống & vlog",
    "24": "Giải trí",
    "23": "Hài",
    "28": "Khoa học & công nghệ",
    "10": "Âm nhạc",
    "20": "Trò chơi",
    "17": "Thể thao",
    "25": "Tin tức",
}


class YouTubeError(RuntimeError):
    """`code`: invalid_key | api_disabled | quota | not_found | forbidden | network | http."""

    def __init__(self, message: str, code: str = "http", raw: str = "") -> None:
        super().__init__(message)
        self.code = code
        self.raw = raw


@dataclass
class TrendVideo:
    video_id: str
    title: str
    channel: str
    published_at: str
    views: int
    likes: int
    comments: int
    duration_s: int
    views_per_hour: float
    thumb_url: str
    url: str
    is_short: bool

    def to_dict(self) -> dict:
        return asdict(self)


_DUR = re.compile(r"P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?")


def parse_duration(iso: str) -> int:
    """ISO 8601 (PT1M5S) → giây."""
    m = _DUR.fullmatch(iso or "")
    if not m:
        return 0
    d, h, mi, s = (int(x or 0) for x in m.groups())
    return d * 86400 + h * 3600 + mi * 60 + s


def _explain(resp: httpx.Response) -> YouTubeError:
    raw = resp.text[:500]
    try:
        err = resp.json().get("error", {})
    except ValueError:
        err = {}
    reasons = {e.get("reason", "") for e in err.get("errors", [])}
    msg = str(err.get("message", ""))
    low = msg.lower()
    if "quotaExceeded" in reasons or "dailyLimitExceeded" in reasons:
        return YouTubeError(
            "Đã hết hạn mức YouTube hôm nay (reset lúc 14–15h giờ Việt Nam).", "quota", raw
        )
    if (
        "keyInvalid" in reasons
        or "api key not valid" in low
        or ("badRequest" in reasons and "key" in low)
    ):
        return YouTubeError(
            "YouTube từ chối khoá API (khoá sai hoặc đã bị xoá).", "invalid_key", raw
        )
    if "accessNotConfigured" in reasons or "has not been used" in low or "disabled" in low:
        return YouTubeError(
            "Dự án Google Cloud của khoá này chưa bật YouTube Data API v3.", "api_disabled", raw
        )
    if resp.status_code == 404 or "videoChartNotFound" in reasons:
        return YouTubeError("Danh mục này không có bảng thịnh hành ở Việt Nam.", "not_found", raw)
    if resp.status_code == 403:
        return YouTubeError(
            "Khoá không được phép gọi YouTube (giới hạn IP/ứng dụng?).", "forbidden", raw
        )
    return YouTubeError(f"YouTube trả lỗi {resp.status_code}: {msg[:160]}", "http", raw)


class YouTubeClient:
    def __init__(self, api_key: str, http: httpx.Client) -> None:
        self.key = api_key
        self.http = http
        self.units = 0  # đơn vị hạn mức đã tiêu trong client này

    def _get(self, path: str, params: dict) -> dict:
        try:
            r = self.http.get(f"{API}/{path}", params={**params, "key": self.key}, timeout=15)
        except httpx.HTTPError as e:
            msg = str(e).replace(self.key, "***")  # không bao giờ để lộ khoá trong lỗi
            raise YouTubeError(f"Không kết nối được YouTube: {msg}", "network", msg) from None
        self.units += UNITS.get(path, 1)
        if r.status_code != 200:
            err = _explain(r)
            err.raw = err.raw.replace(self.key, "***")
            raise err
        return r.json()

    def check(self) -> int:
        """Gọi nhẹ nhất (1 đơn vị). Trả số video thịnh hành nhận được."""
        data = self._get(
            "videos", {"part": "id", "chart": "mostPopular", "regionCode": "VN", "maxResults": 1}
        )
        return len(data.get("items", []))

    def _videos(self, data: dict, now: datetime) -> list[TrendVideo]:
        out: list[TrendVideo] = []
        for it in data.get("items", []):
            sn, st = it.get("snippet", {}), it.get("statistics", {})
            dur = parse_duration(it.get("contentDetails", {}).get("duration", ""))
            pub = sn.get("publishedAt", "")
            try:
                dt = datetime.fromisoformat(pub.replace("Z", "+00:00"))
                hours = max((now - dt).total_seconds() / 3600, 1.0)
            except ValueError:
                hours = 1.0
            views = int(st.get("viewCount", 0) or 0)
            thumbs = sn.get("thumbnails", {})
            thumb = next(
                (thumbs[k]["url"] for k in ("medium", "high", "default") if k in thumbs), ""
            )
            vid = it.get("id", "")
            out.append(
                TrendVideo(
                    video_id=vid,
                    title=sn.get("title", ""),
                    channel=sn.get("channelTitle", ""),
                    published_at=pub,
                    views=views,
                    likes=int(st.get("likeCount", 0) or 0),
                    comments=int(st.get("commentCount", 0) or 0),
                    duration_s=dur,
                    views_per_hour=round(views / hours, 1),
                    thumb_url=thumb,
                    url=(
                        f"https://www.youtube.com/shorts/{vid}"
                        if 0 < dur <= SHORT_MAX_SECONDS
                        else f"https://www.youtube.com/watch?v={vid}"
                    ),
                    is_short=0 < dur <= SHORT_MAX_SECONDS,
                )
            )
        return out

    def most_popular(
        self, region: str = "VN", category: str = "", limit: int = 50, now: datetime | None = None
    ) -> list[TrendVideo]:
        params = {
            "part": "snippet,statistics,contentDetails",
            "chart": "mostPopular",
            "regionCode": region,
            "maxResults": max(1, min(limit, 50)),
            "hl": "vi",
        }
        if category:
            params["videoCategoryId"] = category
        return self._videos(self._get("videos", params), now or datetime.now(UTC))

    def search(
        self,
        q: str,
        days: int = 7,
        shorts: bool = True,
        region: str = "VN",
        limit: int = 25,
        now: datetime | None = None,
    ) -> list[TrendVideo]:
        now = now or datetime.now(UTC)
        after = (now - timedelta(days=days)).strftime("%Y-%m-%dT%H:%M:%SZ")
        params = {
            "part": "id",
            "type": "video",
            "q": q,
            "order": "viewCount",
            "publishedAfter": after,
            "regionCode": region,
            "relevanceLanguage": "vi",
            "maxResults": max(1, min(limit, 50)),
        }
        if shorts:
            params["videoDuration"] = "short"  # < 4 phút; lọc tiếp ≤ 60 giây bên dưới
        ids = [it["id"]["videoId"] for it in self._get("search", params).get("items", [])]
        if not ids:
            return []
        data = self._get(
            "videos", {"part": "snippet,statistics,contentDetails", "id": ",".join(ids)}
        )
        vids = self._videos(data, now)
        return [v for v in vids if v.is_short] if shorts else vids


# ---------------------------------------------------------------- nghiên cứu (kênh, bình luận)

UNITS.update({"channels": 1, "playlistItems": 1, "commentThreads": 1})

_HANDLE = re.compile(r"(?:youtube\.com/)?(@[\w.\-]{3,30})")
_CHANNEL_ID = re.compile(r"(UC[\w-]{22})")


@dataclass
class ChannelInfo:
    channel_id: str
    title: str
    handle: str
    subscribers: int
    hidden_subs: bool
    views: int
    videos: int
    country: str
    created_at: str
    thumb_url: str
    uploads: str
    url: str

    def to_dict(self) -> dict:
        return asdict(self)


def parse_channel_ref(text: str) -> tuple[str, str] | None:
    """Link / @handle / ID kênh → ("id", UC…) | ("handle", @…)."""
    text = text.strip()
    if m := _CHANNEL_ID.search(text):
        return "id", m.group(1)
    if m := _HANDLE.search(text):
        return "handle", m.group(1)
    return None


def _channel(it: dict) -> ChannelInfo:
    sn, st = it.get("snippet", {}), it.get("statistics", {})
    thumbs = sn.get("thumbnails", {})
    handle = sn.get("customUrl", "") or ""
    return ChannelInfo(
        channel_id=it.get("id", ""),
        title=sn.get("title", ""),
        handle=handle,
        subscribers=int(st.get("subscriberCount", 0) or 0),
        hidden_subs=bool(st.get("hiddenSubscriberCount", False)),
        views=int(st.get("viewCount", 0) or 0),
        videos=int(st.get("videoCount", 0) or 0),
        country=sn.get("country", "") or "",
        created_at=sn.get("publishedAt", ""),
        thumb_url=next((thumbs[k]["url"] for k in ("medium", "default") if k in thumbs), ""),
        uploads=it.get("contentDetails", {}).get("relatedPlaylists", {}).get("uploads", ""),
        url=f"https://www.youtube.com/{handle}"
        if handle.startswith("@")
        else f"https://www.youtube.com/channel/{it.get('id', '')}",
    )


class ResearchClient(YouTubeClient):
    """Thêm các lệnh đọc kênh, video đã đăng, bình luận (đều 1 đơn vị) và search thô."""

    def channels(self, ids: list[str]) -> list[ChannelInfo]:
        out: list[ChannelInfo] = []
        for i in range(0, len(ids), 50):
            chunk = ids[i : i + 50]
            data = self._get(
                "channels",
                {
                    "part": "snippet,statistics,contentDetails",
                    "id": ",".join(chunk),
                    "maxResults": 50,
                },
            )
            out.extend(_channel(it) for it in data.get("items", []))
        return out

    def channel_by_ref(self, ref: str) -> ChannelInfo:
        parsed = parse_channel_ref(ref)
        if not parsed:
            raise YouTubeError(
                "Không nhận ra kênh. Dán link kênh, @tên hoặc ID (UC…).", "not_found"
            )
        kind, value = parsed
        params = {"part": "snippet,statistics,contentDetails"}
        params["id" if kind == "id" else "forHandle"] = value
        items = self._get("channels", params).get("items", [])
        if not items:
            raise YouTubeError(f"Không tìm thấy kênh {value}.", "not_found")
        return _channel(items[0])

    def recent_uploads(
        self, uploads: str, limit: int = 50, now: datetime | None = None
    ) -> list[TrendVideo]:
        data = self._get(
            "playlistItems",
            {"part": "contentDetails", "playlistId": uploads, "maxResults": max(1, min(limit, 50))},
        )
        ids = [it["contentDetails"]["videoId"] for it in data.get("items", [])]
        if not ids:
            return []
        vids = self._get(
            "videos", {"part": "snippet,statistics,contentDetails", "id": ",".join(ids)}
        )
        return self._videos(vids, now or datetime.now(UTC))

    def video_details(self, video_id: str) -> tuple[TrendVideo, dict]:
        """Video + phần snippet thô (tag, mô tả, kênh)."""
        data = self._get("videos", {"part": "snippet,statistics,contentDetails", "id": video_id})
        items = data.get("items", [])
        if not items:
            raise YouTubeError("Không tìm thấy video (đã xoá hoặc riêng tư).", "not_found")
        v = self._videos(data, datetime.now(UTC))[0]
        sn = items[0].get("snippet", {})
        thumbs = sn.get("thumbnails", {})
        raw = {
            "tags": sn.get("tags", []) or [],
            "description": (sn.get("description", "") or "")[:2000],
            "channel_id": sn.get("channelId", ""),
            "thumb_hd": next(
                (thumbs[k]["url"] for k in ("maxres", "high", "medium", "default") if k in thumbs),
                "",
            ),
            "language": sn.get("defaultAudioLanguage") or sn.get("defaultLanguage") or "",
        }
        return v, raw

    def comments(self, video_id: str, limit: int = 50) -> list[dict]:
        try:
            data = self._get(
                "commentThreads",
                {
                    "part": "snippet",
                    "videoId": video_id,
                    "order": "relevance",
                    "maxResults": max(1, min(limit, 100)),
                    "textFormat": "plainText",
                },
            )
        except YouTubeError as e:
            if "commentsDisabled" in e.raw:
                return []
            raise
        out = []
        for it in data.get("items", []):
            top = it.get("snippet", {}).get("topLevelComment", {}).get("snippet", {})
            out.append(
                {
                    "text": (top.get("textDisplay", "") or "")[:500],
                    "likes": int(top.get("likeCount", 0) or 0),
                    "replies": int(it.get("snippet", {}).get("totalReplyCount", 0) or 0),
                }
            )
        return out

    def search_ids(
        self,
        q: str,
        days: int = 30,
        shorts: bool = True,
        limit: int = 50,
        order: str = "viewCount",
        now: datetime | None = None,
    ) -> tuple[list[str], int]:
        """search.list thô (100 đơn vị) → (id video, tổng số kết quả ước tính của YouTube)."""
        now = now or datetime.now(UTC)
        params = {
            "part": "id",
            "type": "video",
            "q": q,
            "order": order,
            "publishedAfter": (now - timedelta(days=days)).strftime("%Y-%m-%dT%H:%M:%SZ"),
            "regionCode": "VN",
            "relevanceLanguage": "vi",
            "maxResults": max(1, min(limit, 50)),
        }
        if shorts:
            params["videoDuration"] = "short"
        data = self._get("search", params)
        ids = [
            it["id"]["videoId"] for it in data.get("items", []) if it.get("id", {}).get("videoId")
        ]
        return ids, int(data.get("pageInfo", {}).get("totalResults", 0) or 0)

    def videos_by_ids(self, ids: list[str], now: datetime | None = None):
        out: list[TrendVideo] = []
        raw_channels: dict[str, str] = {}
        for i in range(0, len(ids), 50):
            data = self._get(
                "videos",
                {"part": "snippet,statistics,contentDetails", "id": ",".join(ids[i : i + 50])},
            )
            for it in data.get("items", []):
                raw_channels[it.get("id", "")] = it.get("snippet", {}).get("channelId", "")
            out.extend(self._videos(data, now or datetime.now(UTC)))
        return out, raw_channels
