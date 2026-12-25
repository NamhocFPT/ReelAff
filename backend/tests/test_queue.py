"""Kho video, hàng đợi đăng, luật xếp lịch, bộ hẹn giờ đăng, tiến trình 8 bước, việc cần làm."""

from datetime import UTC, datetime, timedelta
from zoneinfo import ZoneInfo

import pytest
from sqlmodel import Session, select

from reelaff.models import Product, Scene, SceneStatus, User, Video, VideoStatus, utcnow
from reelaff.publishing.facebook import FacebookApiError
from reelaff.publishing.schedule import ScheduleError, SchedulePolicy
from reelaff.publishing.scheduler import MAX_ATTEMPTS, WAITING_FACEBOOK, publish_due
from reelaff.workflow import summarize, video_steps
from tests.test_freeform import create_free
from tests.test_publishing import FakePublisher
from tests.test_storyboard import product_id  # noqa: F401  (fixture)

VN = ZoneInfo("Asia/Ho_Chi_Minh")
NOW = datetime(2026, 12, 16, 3, 0, tzinfo=UTC)  # 10:00 giờ VN


def vn(day: int, hour: int, minute: int = 0) -> datetime:
    return datetime(2026, 12, day, hour, minute, tzinfo=VN)


# ---------- Luật xếp lịch ----------


def test_schedule_rejects_past_and_too_soon():
    p = SchedulePolicy()
    with pytest.raises(ScheduleError, match="hiện tại"):
        p.check(NOW - timedelta(hours=1), [], NOW)
    with pytest.raises(ScheduleError):
        p.check(NOW + timedelta(minutes=2), [], NOW)
    p.check(NOW + timedelta(hours=1), [], NOW)


def test_schedule_daily_cap_counts_vietnam_day():
    p = SchedulePolicy(posts_per_day=2, min_gap_hours=0)
    taken = [vn(16, 11, 30), vn(16, 20)]
    with pytest.raises(ScheduleError, match="2/2"):
        p.check(vn(16, 23, 30), taken, NOW)
    # 00:30 ngày 17 giờ VN (vẫn là 16/12 theo UTC) -> ngày khác, được phép
    p.check(vn(17, 0, 30), taken, NOW)


def test_schedule_min_gap():
    p = SchedulePolicy(posts_per_day=3, min_gap_hours=3)
    with pytest.raises(ScheduleError, match="3 giờ"):
        p.check(vn(16, 13), [vn(16, 11, 30)], NOW)
    p.check(vn(16, 14, 30), [vn(16, 11, 30)], NOW)


@pytest.mark.parametrize("bad", [0, 4])
def test_schedule_policy_hard_cap(bad):
    with pytest.raises(ValueError):
        SchedulePolicy(posts_per_day=bad)


def test_suggest_golden_slots_in_vietnam_time():
    slots = SchedulePolicy(posts_per_day=2).suggest([vn(16, 11, 30)], NOW, count=3)
    local = [s.astimezone(VN).strftime("%d %H:%M") for s in slots]
    assert local == ["16 20:00", "17 11:30", "17 20:00"]


# ---------- Tiến trình 8 bước ----------


def _video(status=VideoStatus.DRAFT, **kw):
    return Video(id=5, title="t", status=status, **kw)


def _scenes(n=3, approved=True, status=SceneStatus.DONE):
    return [Scene(video_id=5, narration="x", approved=approved, status=status) for _ in range(n)]


def states(video, scenes):
    return {s.key: s.state for s in video_steps(video, scenes)}


def test_workflow_states_by_status():
    s = states(_video(), _scenes(approved=False, status=SceneStatus.DRAFT))
    assert s["idea"] == s["script"] == "done"
    assert s["scenes"] == "needs_you" and s["media"] == "locked" and s["review"] == "locked"

    s = states(_video(), _scenes(status=SceneStatus.DRAFT))
    assert s["scenes"] == "done" and s["media"] == "todo"

    s = states(_video(), _scenes(status=SceneStatus.GENERATING_VOICE))
    assert s["media"] == "running"

    s = states(_video(VideoStatus.RENDERING), _scenes())
    assert s["render"] == "running"

    s = states(_video(VideoStatus.PENDING_REVIEW, render_path="f.mp4"), _scenes())
    assert s["render"] == "done" and s["review"] == "needs_you" and s["schedule"] == "locked"

    s = states(_video(VideoStatus.APPROVED, render_path="f.mp4"), _scenes())
    assert s["review"] == "done" and s["schedule"] == "needs_you"

    at = NOW + timedelta(days=1)
    s = states(_video(VideoStatus.SCHEDULED, render_path="f.mp4", scheduled_at=at), _scenes())
    assert s["schedule"] == "done" and s["publish"] == "todo"

    s = states(
        _video(
            VideoStatus.SCHEDULED,
            render_path="f.mp4",
            scheduled_at=at,
            publish_error=WAITING_FACEBOOK,
        ),
        _scenes(),
    )
    assert s["publish"] == "error"

    s = states(_video(VideoStatus.PUBLISHED, render_path="f.mp4"), _scenes())
    assert set(s.values()) == {"done"}

    s = states(_video(VideoStatus.REJECTED, render_path="f.mp4", review_note="Sai giá"), _scenes())
    assert s["review"] == "error"


def test_workflow_who_labels_and_summary():
    steps = video_steps(_video(VideoStatus.PENDING_REVIEW, render_path="f.mp4"), _scenes())
    who = {s.key: s.who for s in steps}
    assert who["review"] == who["schedule"] == "manual"
    assert who["media"] == who["render"] == who["publish"] == "auto"
    assert who["idea"] == who["scenes"] == "auto_check"
    sm = summarize(steps)
    assert sm["total"] == 8 and sm["done"] == 5 and sm["current"]["key"] == "review"


# ---------- API: kho video + hàng đợi ----------


def _rendered(client, vid, status="pending_review"):
    with Session(client.app.state.engine) as s:
        v = s.get(Video, vid)
        v.status, v.render_path = status, "final-v1.mp4"
        s.add(v)
        for sc in s.exec(select(Scene).where(Scene.video_id == vid)).all():
            sc.approved, sc.status = True, SceneStatus.DONE
            s.add(sc)
        s.commit()


def _new_free(client, **extra):
    vid = create_free(client, **extra)["video"]["id"]
    _rendered(client, vid)
    return vid


def _iso(dt):
    return dt.isoformat()


def test_queue_approve_schedule_flow(auth_client):
    vid = _new_free(auth_client)
    q = auth_client.get("/api/queue").json()
    assert [v["id"] for v in q["review"]] == [vid]
    assert q["review"][0]["progress"]["current"]["key"] == "review"
    assert q["facebook"]["connected"] is False and q["posts_per_day"] == 2
    assert len(q["suggested_slots"]) == 6

    # chưa duyệt thì không lên lịch được
    when = utcnow() + timedelta(days=1)
    assert (
        auth_client.post(
            f"/api/videos/{vid}/schedule", json={"scheduled_at": _iso(when)}
        ).status_code
        == 409
    )

    assert auth_client.post(f"/api/videos/{vid}/approve", json={}).status_code == 200
    item = auth_client.get("/api/queue").json()["ready"][0]
    assert item["post"]["affiliate"] is False and item["post"]["first_comment"] == ""

    # caption có link bị chặn
    bad = auth_client.patch(f"/api/videos/{vid}/post", json={"caption": "Xem tại https://x.vn"})
    assert bad.status_code == 422
    ok = auth_client.patch(f"/api/videos/{vid}/post", json={"caption": "Ngủ trưa bao lâu? 👇"})
    assert ok.json()["post"]["caption"] == "Ngủ trưa bao lâu? 👇" and ok.json()["post"]["edited"]

    res = auth_client.post(f"/api/videos/{vid}/schedule", json={"scheduled_at": _iso(when)})
    assert res.status_code == 200, res.text
    q = auth_client.get("/api/queue").json()
    assert [v["id"] for v in q["scheduled"]] == [vid]
    wf = auth_client.get(f"/api/videos/{vid}/workflow").json()
    assert {s["key"]: s["state"] for s in wf["steps"]}["schedule"] == "done"

    # video thứ hai quá gần giờ -> 422; cách 4 giờ -> được
    vid2 = _new_free(auth_client)
    auth_client.post(f"/api/videos/{vid2}/approve", json={})
    near = auth_client.post(
        f"/api/videos/{vid2}/schedule", json={"scheduled_at": _iso(when + timedelta(hours=1))}
    )
    assert near.status_code == 422 and "cách nhau" in near.json()["detail"]

    assert auth_client.post(f"/api/videos/{vid}/unschedule").json()["status"] == "approved"


def test_schedule_product_video_needs_aff_link(auth_client, request):
    from tests.test_storyboard import create

    pid = request.getfixturevalue("product_id")
    vid = create(auth_client, pid)["video"]["id"]
    _rendered(auth_client, vid, "approved")
    when = _iso(utcnow() + timedelta(days=1))
    res = auth_client.post(f"/api/videos/{vid}/schedule", json={"scheduled_at": when})
    assert res.status_code == 409 and "link tiếp thị" in res.json()["detail"]
    with Session(auth_client.app.state.engine) as s:
        p = s.get(Product, pid)
        p.aff_link = "https://s.shopee.vn/abc"
        s.add(p)
        s.commit()
    res = auth_client.post(f"/api/videos/{vid}/schedule", json={"scheduled_at": when})
    assert res.status_code == 200
    post = res.json()["post"]
    assert post["affiliate"] and "https://s.shopee.vn/abc" in post["first_comment"]
    assert "https://" not in post["caption"]


def test_queue_settings_bounds(auth_client):
    assert auth_client.put("/api/queue/settings", json={"posts_per_day": 4}).status_code == 422
    out = auth_client.put("/api/queue/settings", json={"posts_per_day": 3, "paused": True}).json()
    assert out == {"paused": True, "posts_per_day": 3, "min_gap_hours": 3}


def test_library_duplicate_archive_delete(auth_client):
    vid = _new_free(auth_client)
    lst = auth_client.get("/api/videos").json()
    assert lst[0]["scene_count"] > 0 and lst[0]["progress"]["total"] == 8

    dup = auth_client.post(f"/api/videos/{vid}/duplicate")
    assert dup.status_code == 201
    d = dup.json()
    assert d["parent_id"] == vid and d["status"] == "draft" and d["render_path"] is None
    assert d["scene_count"] == lst[0]["scene_count"]

    assert auth_client.post(f"/api/videos/{vid}/archive").json()["archived"] is True
    assert auth_client.post(f"/api/videos/{vid}/unarchive").json()["archived"] is False

    assert auth_client.delete(f"/api/videos/{d['id']}").status_code == 204
    with Session(auth_client.app.state.engine) as s:
        assert s.get(Video, d["id"]) is None
        assert s.exec(select(Scene).where(Scene.video_id == d["id"])).all() == []
        v = s.get(Video, vid)
        v.status, v.published_at, v.fb_video_id = "published", utcnow(), "fb1"
        s.add(v)
        s.commit()
    # Video đã đăng: xoá khỏi ReelAff (ẩn), giữ bản ghi cho báo cáo; bài Facebook không bị đụng tới
    assert auth_client.delete(f"/api/videos/{vid}").status_code == 204
    assert all(x["id"] != vid for x in auth_client.get("/api/videos").json())
    assert auth_client.get(f"/api/videos/{vid}/storyboard").status_code == 404
    with Session(auth_client.app.state.engine) as s:
        v = s.get(Video, vid)
        assert v is not None and v.deleted_at is not None and v.fb_video_id == "fb1"
        assert s.exec(select(Scene).where(Scene.video_id == vid)).all() == []
    report = auth_client.get("/api/reports/summary")
    assert report.status_code == 200, report.text
    assert "published" in str(report.json()["video_status"])


def test_delete_video_linked_to_auto_run_and_reference(auth_client):
    """Lỗi thật: video tạo bằng "Tự động" / "Áp dụng mẫu" -> FOREIGN KEY constraint failed."""
    from reelaff.models import AutoRun, Reference

    vid = _new_free(auth_client)
    user_id = auth_client.get("/api/auth/me").json()["id"]
    with Session(auth_client.app.state.engine) as s:
        run = AutoRun(user_id=user_id, video_id=vid)
        ref = Reference(user_id=user_id, title="Mẫu", video_id=vid)
        s.add(run)
        s.add(ref)
        s.commit()
        run_id, ref_id = run.id, ref.id
    assert auth_client.delete(f"/api/videos/{vid}").status_code == 204
    with Session(auth_client.app.state.engine) as s:
        assert s.get(Video, vid) is None
        assert s.get(AutoRun, run_id).video_id is None and s.get(Reference, ref_id).video_id is None


def test_bulk_delete_reports_each_video(auth_client):
    a, b = _new_free(auth_client), _new_free(auth_client)
    with Session(auth_client.app.state.engine) as s:
        v = s.get(Video, b)
        v.status = VideoStatus.RENDERING
        s.add(v)
        s.commit()
    out = auth_client.post("/api/videos/bulk-delete", json={"ids": [a, b, 99999]}).json()
    assert out["deleted"] == [a]
    reasons = {f["id"]: f["reason"] for f in out["failed"]}
    assert "đang dựng" in reasons[b] and "Không tìm thấy" in reasons[99999]
    with Session(auth_client.app.state.engine) as s:
        assert s.get(Video, a) is None and s.get(Video, b) is not None


def test_onboarding_checklist(auth_client):
    out = auth_client.get("/api/onboarding").json()
    items = {i["key"]: i for i in out["items"]}
    assert items["account"]["done"] and not items["facebook"]["done"]
    assert items["shopee"]["optional"] and not items["facebook"]["optional"]
    assert not items["first_video"]["done"] and out["complete"] is False
    create_free(auth_client)
    items = {i["key"]: i for i in auth_client.get("/api/onboarding").json()["items"]}
    assert items["first_video"]["done"]


def test_publish_now_requires_facebook_then_posts(auth_client):
    vid = _new_free(auth_client)
    auth_client.post(f"/api/videos/{vid}/approve", json={})
    res = auth_client.post(f"/api/videos/{vid}/publish-now")
    assert res.status_code == 409 and "Fanpage" in res.json()["detail"]

    pub = FakePublisher()
    auth_client.app.state.ctx.publisher_factory = lambda page_id, token: pub
    r = auth_client.put(
        "/api/integrations/facebook",
        json={"public_id": "1234567890", "secret": "EAAB-page-token-xyz", "force": True},
    )
    assert r.status_code == 200, r.text
    media = auth_client.app.state.ctx.pipeline.media_root / "videos" / str(vid)
    media.mkdir(parents=True, exist_ok=True)
    (media / "final-v1.mp4").write_bytes(b"mp4")
    res = auth_client.post(f"/api/videos/{vid}/publish-now")
    assert res.status_code == 200, res.text
    assert res.json()["status"] == "published" and res.json()["fb_post_url"].endswith("fb_1")
    assert pub.comments == []  # video tự do: không bình luận link
    assert pub.reels[0][0] == media / "final-v1.mp4"


# ---------- Bộ hẹn giờ đăng ----------


@pytest.fixture
def db(session):
    u = User(email="a@x.vn", name="A", password_hash="x")
    session.add(u)
    session.commit()
    return session, u


def _sched(session, user, *, at, status=VideoStatus.SCHEDULED, product=None):
    v = Video(
        user_id=user.id,
        title="t",
        caption="cap",
        render_path="f.mp4",
        status=status,
        scheduled_at=at,
        product_id=product.id if product else None,
        approved_at=at - timedelta(hours=1),
    )
    session.add(v)
    session.commit()
    return v


def test_scheduler_posts_only_due_and_approved(db):
    session, u = db
    due = _sched(session, u, at=NOW - timedelta(minutes=1))
    later = _sched(session, u, at=NOW + timedelta(hours=2))
    unapproved = _sched(
        session, u, at=NOW - timedelta(minutes=5), status=VideoStatus.PENDING_REVIEW
    )
    pub = FakePublisher()
    assert publish_due(session, NOW, lambda s, user: pub) == [due.id]
    session.refresh(due)
    session.refresh(later)
    session.refresh(unapproved)
    assert due.status == "published" and due.fb_post_url.endswith("fb_1")
    assert later.status == "scheduled" and unapproved.status == "pending_review"
    assert len(pub.reels) == 1


def test_scheduler_waits_when_facebook_not_connected(db):
    session, u = db
    v = _sched(session, u, at=NOW - timedelta(minutes=1))
    assert publish_due(session, NOW, lambda s, user: None) == []
    session.refresh(v)
    assert v.status == "scheduled" and v.publish_error == WAITING_FACEBOOK


def test_scheduler_first_comment_only_with_product(db):
    session, u = db
    p = Product(
        user_id=u.id, shopee_item_id="9", name="Quạt", price=1, aff_link="https://s.shopee.vn/q"
    )
    session.add(p)
    session.commit()
    _sched(session, u, at=NOW - timedelta(hours=4), product=p)
    _sched(session, u, at=NOW - timedelta(minutes=1))
    pub = FakePublisher()
    publish_due(session, NOW, lambda s, user: pub)
    assert len(pub.reels) == 2 and len(pub.comments) == 1
    assert "https://s.shopee.vn/q" in pub.comments[0][1]


def test_scheduler_retries_then_fails_with_vietnamese_reason(db):
    session, u = db
    v = _sched(session, u, at=NOW - timedelta(minutes=1))

    class Broken(FakePublisher):
        def publish_reel(self, path, caption):
            raise FacebookApiError("timeout", kind="timeout")

    now = NOW
    for i in range(1, MAX_ATTEMPTS + 1):
        publish_due(session, now, lambda s, user: Broken())
        session.refresh(v)
        assert v.publish_attempts == i
        if i < MAX_ATTEMPTS:
            assert v.status == "scheduled" and "thử lại" in v.publish_error
            assert publish_due(session, now, lambda s, user: Broken()) == []  # chưa tới giờ thử lại
            now = v.next_attempt_at.replace(tzinfo=UTC) + timedelta(seconds=1)
    assert v.status == "failed" and "Không kết nối được Facebook" in v.publish_error


def test_scheduler_token_error_message(db):
    from reelaff.publishing.scheduler import friendly_error

    assert "hết hạn" in friendly_error(FacebookApiError("bad", code=190))


def test_scheduler_skips_paused_account(db):
    from reelaff.models import BrandKit

    session, u = db
    session.add(BrandKit(user_id=u.id, queue_paused=True))
    session.commit()
    v = _sched(session, u, at=NOW - timedelta(minutes=1))
    assert publish_due(session, NOW, lambda s, user: FakePublisher()) == []
    session.refresh(v)
    assert v.status == "scheduled"


def test_comment_failure_does_not_repost(db):
    session, u = db
    p = Product(
        user_id=u.id, shopee_item_id="9", name="Quạt", price=1, aff_link="https://s.shopee.vn/q"
    )
    session.add(p)
    session.commit()
    v = _sched(session, u, at=NOW - timedelta(minutes=1), product=p)

    class NoComment(FakePublisher):
        def comment(self, object_id, message):
            raise RuntimeError("bị chặn")

    pub = NoComment()
    publish_due(session, NOW, lambda s, user: pub)
    publish_due(session, NOW + timedelta(hours=1), lambda s, user: pub)
    session.refresh(v)
    assert v.status == "published" and len(pub.reels) == 1
    assert "chưa bình luận được link" in v.publish_error
