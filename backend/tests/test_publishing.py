from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest

from reelaff.models import Product, Video, VideoStatus
from reelaff.publishing.rules import (
    PublishPolicy,
    PublishRefusedError,
    build_first_comment,
)
from reelaff.publishing.service import PublishingService

NOW = datetime(2026, 12, 16, 5, 0, tzinfo=UTC)  # 12:00 giờ VN


class FakePublisher:
    def __init__(self):
        self.reels: list[tuple[Path, str]] = []
        self.comments: list[tuple[str, str]] = []

    def publish_reel(self, video_path, description):
        self.reels.append((video_path, description))
        return f"fb_{len(self.reels)}"

    def comment(self, object_id, message):
        self.comments.append((object_id, message))
        return "c1"


@pytest.mark.parametrize(
    "status",
    [VideoStatus.DRAFT, VideoStatus.PENDING_REVIEW, VideoStatus.REJECTED, VideoStatus.FAILED],
)
def test_policy_refuses_unapproved(status):
    with pytest.raises(PublishRefusedError):
        PublishPolicy().check(status, published_today=0)


def test_policy_enforces_daily_limit():
    policy = PublishPolicy(max_per_day=2)
    policy.check(VideoStatus.APPROVED, published_today=1)
    with pytest.raises(PublishRefusedError):
        policy.check(VideoStatus.APPROVED, published_today=2)


@pytest.mark.parametrize("bad", [0, 4, 10])
def test_policy_cannot_exceed_hard_cap(bad):
    with pytest.raises(ValueError):
        PublishPolicy(max_per_day=bad)


def test_first_comment_requires_link():
    assert "https://s.shopee.vn/a" in build_first_comment("https://s.shopee.vn/a")
    with pytest.raises(PublishRefusedError):
        build_first_comment(None)


def _add(session, status, published_at=None):
    p = Product(shopee_item_id="1", name="X", price=1, aff_link="https://s.shopee.vn/x")
    session.add(p)
    session.commit()
    v = Video(
        product_id=p.id,
        title="t",
        caption="Review nhanh #shopee",
        render_path="renders/x.mp4",
        status=status,
        published_at=published_at,
    )
    session.add(v)
    session.commit()
    return v


def test_service_never_posts_unapproved(session):
    pub = FakePublisher()
    v = _add(session, VideoStatus.PENDING_REVIEW)
    svc = PublishingService(session, pub, PublishPolicy(), clock=lambda: NOW)
    with pytest.raises(PublishRefusedError):
        svc.publish(v.id)
    assert pub.reels == [] and pub.comments == []


def test_service_publishes_with_aff_link_in_first_comment(session):
    pub = FakePublisher()
    v = _add(session, VideoStatus.APPROVED)
    svc = PublishingService(session, pub, PublishPolicy(), clock=lambda: NOW)
    out = svc.publish(v.id)
    assert out.status == VideoStatus.PUBLISHED
    assert out.fb_video_id == "fb_1"
    assert "https://s.shopee.vn/x" not in pub.reels[0][1]  # không có link trong caption
    assert pub.comments == [
        (
            "fb_1",
            "👉 Link sản phẩm: https://s.shopee.vn/x\nVideo có chứa link tiếp thị liên kết Shopee",
        )
    ]


def test_service_enforces_daily_limit(session):
    pub = FakePublisher()
    _add(session, VideoStatus.PUBLISHED, published_at=NOW - timedelta(hours=1))
    _add(session, VideoStatus.PUBLISHED, published_at=NOW - timedelta(hours=2))
    # Hôm qua (giờ VN) — không tính
    _add(session, VideoStatus.PUBLISHED, published_at=NOW - timedelta(days=1))
    v = _add(session, VideoStatus.APPROVED)
    svc = PublishingService(session, pub, PublishPolicy(max_per_day=2), clock=lambda: NOW)
    assert svc.published_today() == 2
    with pytest.raises(PublishRefusedError):
        svc.publish(v.id)
    assert pub.reels == []


def test_publish_appends_music_credit_even_if_caption_edited(session):
    from reelaff.music.library import kevin_credit

    pub = FakePublisher()
    v = _add(session, VideoStatus.APPROVED)
    v.music_credit = kevin_credit("Bài CC")
    v.post_caption = "Caption tôi tự sửa, không có ghi công"
    session.add(v)
    session.commit()
    PublishingService(session, pub, PublishPolicy(), clock=lambda: NOW).publish(v.id)
    assert pub.reels[0][1].endswith("Nhạc: " + kevin_credit("Bài CC"))
    assert pub.reels[0][1].startswith("Caption tôi tự sửa")
