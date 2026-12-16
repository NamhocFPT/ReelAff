from sqlmodel import Session

from reelaff.models import Product, Video, VideoStatus


def test_health(client):
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_voices_are_presets_only(client):
    voices = client.get("/api/voices").json()
    assert len(voices) == 10
    assert "Thùy Dung" in voices


def test_product_search_uses_mock(client):
    res = client.get("/api/products/search", params={"q": "bình"})
    assert res.status_code == 200
    assert [p["item_id"] for p in res.json()] == ["1002"]


def _seed_video(client, status: VideoStatus) -> int:
    engine = client.app.state.engine
    with Session(engine) as s:
        p = Product(shopee_item_id="1", name="X", price=1000, aff_link="https://s.shopee.vn/x")
        s.add(p)
        s.commit()
        v = Video(product_id=p.id, title="t", status=status)
        s.add(v)
        s.commit()
        return v.id


def test_approve_flow(client):
    vid = _seed_video(client, VideoStatus.PENDING_REVIEW)
    res = client.post(f"/api/videos/{vid}/approve", json={"note": "ok"})
    assert res.status_code == 200
    assert res.json()["status"] == "approved"
    # Không duyệt lại được lần 2
    assert client.post(f"/api/videos/{vid}/approve", json={}).status_code == 409
    counts = client.get("/api/reports/status").json()
    assert counts["approved"] == 1


def test_cannot_approve_draft(client):
    vid = _seed_video(client, VideoStatus.DRAFT)
    assert client.post(f"/api/videos/{vid}/approve", json={}).status_code == 409
