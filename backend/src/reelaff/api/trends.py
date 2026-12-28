"""Bảng xu hướng: video YouTube thịnh hành / nhiều lượt xem gần đây qua YouTube Data API v3.

- Chỉ API chính thức, chỉ siêu dữ liệu công khai; không tải hay cào video.
- Giữ kết quả 6 giờ (bảng `TrendCache`) và đếm đơn vị hạn mức đã tiêu trong ngày
  (ngày tính theo giờ Thái Bình Dương, giống cách Google reset hạn mức).
- "Phân tích" một xu hướng dùng luồng Video mẫu có sẵn (Gemini đọc link YouTube) — Lái tự động
  dùng các mẫu đã phân tích làm chủ đề nội dung tự do; nội dung luôn được viết mới theo giọng Vẹt.
"""

import json
from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlmodel import Session, col, func, select

from reelaff.api.deps import AppContext, ctx, current_user, get_session, load_credentials
from reelaff.models import IntegrationProvider, TrendCache, User, utcnow
from reelaff.publishing.schedule import aware
from reelaff.trends.youtube import CATEGORIES, DAILY_QUOTA, UNITS, YouTubeClient, YouTubeError

router = APIRouter(prefix="/api/trends", tags=["trends"])

CACHE_HOURS = 6
PACIFIC = ZoneInfo("America/Los_Angeles")


def quota_day_start(now: datetime) -> datetime:
    local = aware(now).astimezone(PACIFIC)
    return local.replace(hour=0, minute=0, second=0, microsecond=0).astimezone(UTC)


def units_today(session: Session, user: User, now: datetime | None = None) -> int:
    start = quota_day_start(now or utcnow())
    total = session.exec(
        select(func.coalesce(func.sum(TrendCache.units), 0)).where(
            TrendCache.user_id == user.id,
            TrendCache.source == "youtube",
            col(TrendCache.fetched_at) >= start,
        )
    ).one()
    return int(total or 0)


def _client(session: Session, c: AppContext, user: User) -> YouTubeClient:
    creds = load_credentials(session, c, user, IntegrationProvider.YOUTUBE)
    if creds is None:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Chưa có khoá YouTube Data API. Vào Cài đặt → Kết nối → YouTube để thêm.",
        )
    return YouTubeClient(creds.secret, c.http_factory())


def _status_of(e: YouTubeError) -> int:
    return {
        "invalid_key": status.HTTP_409_CONFLICT,
        "api_disabled": status.HTTP_409_CONFLICT,
        "quota": status.HTTP_429_TOO_MANY_REQUESTS,
        "not_found": status.HTTP_404_NOT_FOUND,
    }.get(e.code, status.HTTP_502_BAD_GATEWAY)


@router.get("/youtube/options")
def options(
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    return {
        "connected": load_credentials(session, c, user, IntegrationProvider.YOUTUBE) is not None,
        "categories": [{"id": k, "label": v} for k, v in CATEGORIES.items()],
        "units_today": units_today(session, user),
        "daily_quota": DAILY_QUOTA,
        "cost": {"popular": UNITS["videos"], "search": UNITS["search"] + UNITS["videos"]},
        "cache_hours": CACHE_HOURS,
    }


@router.get("/youtube")
def youtube_trends(
    mode: str = Query("popular", pattern="^(popular|search)$"),
    q: str = Query("", max_length=100),
    category: str = Query("", pattern="^[0-9]{0,3}$"),
    days: int = Query(7, ge=1, le=30),
    shorts: bool = True,
    refresh: bool = False,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    q = " ".join(q.split())
    if mode == "search" and not q:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Nhập từ khoá để tìm")
    key = (
        f"popular:VN:{category}"
        if mode == "popular"
        else f"search:VN:{days}:{int(shorts)}:{q.lower()}"
    )
    now = utcnow()
    cached = session.exec(
        select(TrendCache)
        .where(TrendCache.user_id == user.id, TrendCache.key == key)
        .order_by(col(TrendCache.fetched_at).desc())
    ).first()
    fresh = cached and aware(cached.fetched_at) > aware(now) - timedelta(hours=CACHE_HOURS)
    if fresh and not refresh:
        items = json.loads(cached.payload_json)
        used, fetched_at, from_cache = 0, cached.fetched_at, True
    else:
        yt = _client(session, c, user)
        try:
            vids = (
                yt.most_popular(category=category, now=now)
                if mode == "popular"
                else yt.search(q, days=days, shorts=shorts, now=now)
            )
        except YouTubeError as e:
            if yt.units:
                session.add(TrendCache(user_id=user.id, key=f"error:{key}", units=yt.units))
                session.commit()
            raise HTTPException(_status_of(e), str(e)) from None
        if mode == "popular" and shorts:
            vids = [v for v in vids if v.is_short] or vids  # bảng thịnh hành ít Shorts: giữ hết
        items = [v.to_dict() for v in vids]
        session.add(
            TrendCache(
                user_id=user.id,
                key=key,
                payload_json=json.dumps(items, ensure_ascii=False),
                units=yt.units,
                fetched_at=now,
            )
        )
        session.commit()
        used, fetched_at, from_cache = yt.units, now, False
    items.sort(key=lambda v: v.get("views_per_hour", 0), reverse=True)
    return {
        "items": items,
        "cached": from_cache,
        "fetched_at": aware(fetched_at).isoformat(),
        "units_used": used,
        "units_today": units_today(session, user),
        "daily_quota": DAILY_QUOTA,
    }
