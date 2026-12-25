from sqlmodel import Session, select

from reelaff.models import Product, User, Video, VideoStatus
from tests.conftest import register


def test_health(client):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_voices_are_presets_only(client):
    voices = client.get("/api/voices").json()
    assert len(voices) == 10
    assert "Thùy Dung" in voices


def _seed_video(client, status: VideoStatus, email="an@example.com") -> int:
    with Session(client.app.state.engine) as s:
        user = s.exec(select(User).where(User.email == email)).one()
        p = Product(user_id=user.id, shopee_item_id="1", name="X", price=1000)
        s.add(p)
        s.commit()
        v = Video(product_id=p.id, title="t", status=status)
        s.add(v)
        s.commit()
        return v.id


def test_approve_flow(auth_client):
    vid = _seed_video(auth_client, VideoStatus.PENDING_REVIEW)
    res = auth_client.post(f"/api/videos/{vid}/approve", json={"note": "ok"})
    assert res.status_code == 200
    assert res.json()["status"] == "approved"
    assert auth_client.post(f"/api/videos/{vid}/approve", json={}).status_code == 409


def test_cannot_approve_draft(auth_client):
    vid = _seed_video(auth_client, VideoStatus.DRAFT)
    assert auth_client.post(f"/api/videos/{vid}/approve", json={}).status_code == 409


def test_cannot_touch_other_users_video(auth_client):
    vid = _seed_video(auth_client, VideoStatus.PENDING_REVIEW)
    auth_client.post("/api/auth/logout")
    register(auth_client, email="binh@example.com", name="Bình")
    assert auth_client.post(f"/api/videos/{vid}/approve", json={}).status_code == 404
    assert auth_client.get("/api/videos").json() == []


def test_empty_dashboard_for_new_user(auth_client):
    d = auth_client.get("/api/dashboard").json()
    assert d["greeting_name"] == "An"
    assert d["connections"] == {"facebook": False, "shopee": False}
    assert [k["value"] for k in d["kpis"]] == [0, 0, 0, 0]
    assert d["kpis"][0]["trend"] is None  # không có kỳ trước thì không bịa xu hướng
    assert len(d["output"]) == 14 and d["upcoming"] == [] and d["top_products"] == []
    assert len(d["monthly"]) == 6 and len(d["weekly"]) == 7
    assert d["posts"] == [] and d["order_status"] == []


def test_dashboard_counts_pending_and_posts(auth_client):
    _seed_video(auth_client, VideoStatus.PENDING_REVIEW)
    d = auth_client.get("/api/dashboard").json()
    assert d["pending_review"] == 1 and d["kpis"][2]["value"] == 1
    assert d["posts"][0]["title"] == "t"
    assert sum(o["created"] for o in d["output"]) == 1
    assert d["kpis"][3]["value"] == 1 and d["video_status"]["pending_review"] == 1
    top = d["top_products"][0]
    assert top["name"] == "X" and top["videos"] == 1 and top["commission"] == 0


def test_dashboard_upcoming_lists_scheduled_videos(auth_client):
    from datetime import UTC, datetime, timedelta

    vid = _seed_video(auth_client, VideoStatus.SCHEDULED)
    with Session(auth_client.app.state.engine) as s:
        v = s.get(Video, vid)
        v.scheduled_at = datetime.now(UTC) + timedelta(days=1)
        s.add(v)
        s.commit()
    d = auth_client.get("/api/dashboard").json()
    assert [u["id"] for u in d["upcoming"]] == [vid]
