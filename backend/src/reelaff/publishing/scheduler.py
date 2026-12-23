"""Bộ hẹn giờ đăng: chạy nền, đăng các Reel đã duyệt + đã hẹn giờ khi tới giờ.

- Chỉ video `scheduled` (người đã duyệt và chọn giờ), không lưu trữ, đã tới giờ.
- Tài khoản tạm dừng hàng đợi -> bỏ qua.
- Chưa kết nối Fanpage -> giữ nguyên trong hàng đợi, ghi "Chờ kết nối Fanpage", KHÔNG đăng.
- Lỗi mạng / Graph API -> thử lại sau 5, 10 phút; quá 3 lần -> `failed` kèm lý do tiếng Việt.
"""

import logging
from collections.abc import Callable
from datetime import datetime, timedelta
from pathlib import Path

import httpx
from sqlmodel import Session, select

from reelaff.models import BrandKit, User, Video, VideoStatus
from reelaff.publishing.facebook import FacebookApiError, ReelPublisher
from reelaff.publishing.rules import PublishPolicy, PublishRefusedError
from reelaff.publishing.schedule import aware
from reelaff.publishing.service import PublishingService, owner_of

log = logging.getLogger(__name__)

MAX_ATTEMPTS = 3
RETRY_BASE = timedelta(minutes=5)
WAITING_FACEBOOK = "Chờ kết nối Fanpage: vào Cài đặt để kết nối, Reel sẽ được đăng sau đó."


def friendly_error(e: Exception) -> str:
    """Lỗi đăng -> câu tiếng Việt dễ hiểu."""
    if isinstance(e, PublishRefusedError):
        return str(e)
    if isinstance(e, FacebookApiError):
        if e.code == 190:
            return "Page token hết hạn hoặc không hợp lệ. Kết nối lại Fanpage trong Cài đặt."
        if e.code in (10, 200) or (e.code and 200 <= e.code < 300):
            return "Token chưa đủ quyền đăng Reels (cần pages_manage_posts, publish_video)."
        if e.kind in ("timeout", "network", "ssl"):
            return f"Không kết nối được Facebook ({e})."
        return f"Facebook từ chối: {e}"
    if isinstance(e, httpx.HTTPStatusError):
        try:
            msg = e.response.json().get("error", {}).get("message", "")
        except ValueError:
            msg = ""
        code = e.response.status_code
        if code in (401, 403):
            return f"Facebook từ chối quyền đăng (HTTP {code}). {msg}".strip()
        return f"Facebook báo lỗi HTTP {code}. {msg}".strip()
    if isinstance(e, httpx.TimeoutException):
        return "Facebook không phản hồi (hết thời gian chờ)."
    if isinstance(e, httpx.HTTPError):
        return "Không kết nối được Facebook (lỗi mạng)."
    return f"Lỗi khi đăng: {e}"


def _kit(session: Session, user_id: int | None) -> BrandKit | None:
    if user_id is None:
        return None
    return session.exec(select(BrandKit).where(BrandKit.user_id == user_id)).first()


def due_videos(session: Session, now: datetime) -> list[Video]:
    rows = session.exec(
        select(Video).where(Video.status == VideoStatus.SCHEDULED, Video.archived == False)  # noqa: E712
    ).all()
    out = []
    for v in rows:
        if not v.scheduled_at or aware(v.scheduled_at) > now:
            continue
        if v.next_attempt_at and aware(v.next_attempt_at) > now:
            continue
        out.append(v)
    return sorted(out, key=lambda v: aware(v.scheduled_at))


def publish_due(
    session: Session,
    now: datetime,
    publisher_for: Callable[[Session, User], ReelPublisher | None],
    media_root: Path | None = None,
) -> list[int]:
    """Đăng các Reel tới giờ. `publisher_for` trả None khi tài khoản chưa kết nối Fanpage.
    Trả về id các video đã đăng."""
    done: list[int] = []
    for video in due_videos(session, now):
        owner_id = owner_of(session, video)
        user = session.get(User, owner_id) if owner_id else None
        if user is None:
            continue
        kit = _kit(session, owner_id)
        if kit and kit.queue_paused:
            continue
        publisher = publisher_for(session, user)
        if publisher is None:
            if video.publish_error != WAITING_FACEBOOK:
                video.publish_error = WAITING_FACEBOOK
                session.add(video)
                session.commit()
            continue
        per_day = kit.posts_per_day if kit else 2
        svc = PublishingService(
            session,
            publisher,
            PublishPolicy(max_per_day=per_day),
            clock=lambda: now,
            media_root=media_root,
        )
        try:
            svc.publish(video.id)
            done.append(video.id)
        except Exception as e:  # noqa: BLE001 — một Reel lỗi không được chặn cả hàng đợi
            session.rollback()
            video = session.get(Video, video.id)
            if video.status == VideoStatus.PUBLISHED:  # đã lên, lỗi về sau
                continue
            video.publish_attempts += 1
            reason = friendly_error(e)
            if video.publish_attempts >= MAX_ATTEMPTS or isinstance(e, PublishRefusedError):
                video.status = VideoStatus.FAILED
                video.next_attempt_at = None
                video.publish_error = f"Không đăng được: {reason}"
            else:
                wait = RETRY_BASE * (2 ** (video.publish_attempts - 1))
                video.next_attempt_at = now + wait
                video.publish_error = (
                    f"Lần {video.publish_attempts} lỗi: {reason} "
                    f"Tự thử lại sau {int(wait.total_seconds() // 60)} phút."
                )
            session.add(video)
            session.commit()
            log.warning("Đăng video %s lỗi: %s", video.id, reason)
    return done
