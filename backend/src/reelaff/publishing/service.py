"""Dịch vụ đăng: áp luật -> đăng Reel -> bình luận link aff -> cập nhật trạng thái."""

from collections.abc import Callable
from datetime import datetime
from pathlib import Path

from sqlmodel import Session, select

from reelaff.models import Product, Video, VideoStatus, utcnow
from reelaff.publishing.facebook import ReelPublisher
from reelaff.publishing.rules import PublishPolicy, PublishRefusedError, build_first_comment
from reelaff.publishing.schedule import aware


def owner_of(session: Session, video: Video) -> int | None:
    if video.user_id is not None:
        return video.user_id
    product = session.get(Product, video.product_id) if video.product_id else None
    return product.user_id if product else None


def reel_url(fb_id: str) -> str:
    return f"https://www.facebook.com/reel/{fb_id}"


class PublishingService:
    def __init__(
        self,
        session: Session,
        publisher: ReelPublisher,
        policy: PublishPolicy,
        clock: Callable[[], datetime] = utcnow,
        media_root: Path | None = None,
    ) -> None:
        self.session = session
        self.publisher = publisher
        self.policy = policy
        self.clock = clock
        self.media_root = media_root

    def published_today(self, owner: int | None = None, *, any_owner: bool = True) -> int:
        """Số Reel đã đăng hôm nay (giờ VN); `any_owner=False` chỉ đếm của cùng chủ tài khoản."""
        today = self.policy.local_day(self.clock())
        rows = self.session.exec(select(Video).where(Video.status == VideoStatus.PUBLISHED)).all()
        return sum(
            1
            for v in rows
            if v.published_at
            and self.policy.local_day(aware(v.published_at)) == today
            and (any_owner or owner_of(self.session, v) == owner)
        )

    def video_file(self, video: Video) -> Path:
        path = Path(video.render_path or "")
        if self.media_root and not path.is_absolute():
            path = self.media_root / "videos" / str(video.id) / path.name
        return path

    def publish(self, video_id: int) -> Video:
        video = self.session.get(Video, video_id)
        if video is None:
            raise LookupError(f"Không tìm thấy video {video_id}")
        owner = owner_of(self.session, video)
        self.policy.check(video.status, self.published_today(owner, any_owner=owner is None))

        product = self.session.get(Product, video.product_id) if video.product_id else None
        # Video nội dung tự do: không có link tiếp thị -> không bình luận link
        comment = build_first_comment(product.aff_link) if product else None
        if not video.render_path:
            raise PublishRefusedError("Video chưa có file dựng xong.")
        path = self.video_file(video)
        if self.media_root and not path.exists():
            raise PublishRefusedError("Không tìm thấy file video đã dựng. Dựng lại rồi thử lại.")

        from reelaff.music.library import with_music_credit

        # Ghi công nhạc CC BY luôn có trong mô tả (xoá tay cũng được gắn lại lúc đăng)
        text = video.post_caption or video.caption or ""
        if video.music_credit:
            text = with_music_credit(text, video.music_credit)
        fb_id = self.publisher.publish_reel(path, text)
        # Ghi ngay: nếu bình luận lỗi thì KHÔNG đăng lại Reel lần nữa
        video.fb_video_id = fb_id
        video.fb_post_url = reel_url(fb_id)
        video.status = VideoStatus.PUBLISHED
        video.published_at = self.clock()
        video.publish_error = None
        video.next_attempt_at = None
        self.session.add(video)
        self.session.commit()
        if comment:
            try:
                video.first_comment_id = self.publisher.comment(fb_id, comment)
            except Exception as e:  # noqa: BLE001
                video.publish_error = (
                    "Reel đã đăng nhưng chưa bình luận được link. Hãy dán link vào bình luận "
                    f"đầu tiên trên Facebook. ({e})"
                )
            self.session.add(video)
            self.session.commit()
        self.session.refresh(video)
        return video
