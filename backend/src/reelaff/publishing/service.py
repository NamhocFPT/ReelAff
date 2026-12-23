"""Dịch vụ đăng: áp luật -> đăng Reel -> bình luận link aff -> cập nhật trạng thái."""

from collections.abc import Callable
from datetime import datetime
from pathlib import Path

from sqlmodel import Session, select

from reelaff.models import Product, Video, VideoStatus, utcnow
from reelaff.publishing.facebook import ReelPublisher
from reelaff.publishing.rules import PublishPolicy, PublishRefusedError, build_first_comment


class PublishingService:
    def __init__(
        self,
        session: Session,
        publisher: ReelPublisher,
        policy: PublishPolicy,
        clock: Callable[[], datetime] = utcnow,
    ) -> None:
        self.session = session
        self.publisher = publisher
        self.policy = policy
        self.clock = clock

    def published_today(self) -> int:
        today = self.policy.local_day(self.clock())
        rows = self.session.exec(select(Video).where(Video.status == VideoStatus.PUBLISHED)).all()
        return sum(
            1
            for v in rows
            if v.published_at and self.policy.local_day(_aware(v.published_at)) == today
        )

    def publish(self, video_id: int) -> Video:
        video = self.session.get(Video, video_id)
        if video is None:
            raise LookupError(f"Không tìm thấy video {video_id}")
        self.policy.check(video.status, self.published_today())

        product = self.session.get(Product, video.product_id) if video.product_id else None
        # Video nội dung tự do: không có link tiếp thị -> không bình luận link
        comment = build_first_comment(product.aff_link) if product else None
        if not video.render_path:
            raise PublishRefusedError("Video chưa có file render.")

        fb_id = self.publisher.publish_reel(Path(video.render_path), video.caption)
        if comment:
            self.publisher.comment(fb_id, comment)

        video.fb_video_id = fb_id
        video.status = VideoStatus.PUBLISHED
        video.published_at = self.clock()
        self.session.add(video)
        self.session.commit()
        self.session.refresh(video)
        return video


def _aware(dt: datetime) -> datetime:
    # SQLite trả datetime không có tzinfo; coi như UTC.
    from datetime import UTC

    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)
