"""Tạo hàng loạt: lô video, bỏ qua sản phẩm không ảnh, huỷ, duyệt + xếp lịch theo giới hạn/ngày."""

from datetime import timedelta

from sqlmodel import Session, select

from reelaff.models import Product, Video, VideoStatus
from reelaff.publishing.schedule import aware
from tests.test_auto import run_all
from tests.test_storyboard import product_id  # noqa: F401 — fixture


def add_product(client, name, image=True, aff=True):
    uid = client.get("/api/auth/me").json()["id"]
    with Session(client.app.state.engine) as s:
        p = Product(
            user_id=uid,
            shopee_item_id=name,
            name=name,
            price=99000,
            image_url="https://down-vn.img.susercontent.com/file/x" if image else None,
            aff_link="https://s.shopee.vn/abc" if aff else None,
            source="manual",
        )
        s.add(p)
        s.commit()
        return p.id


def test_batch_validation(auth_client):
    assert auth_client.post("/api/auto/batches", json={}).status_code == 422
    many = {"topics": [f"chủ đề {i}" for i in range(21)]}
    assert auth_client.post("/api/auto/batches", json=many).status_code == 422
    none = add_product(auth_client, "Không ảnh", image=False)
    res = auth_client.post("/api/auto/batches", json={"product_ids": [none]})
    assert res.status_code == 422 and "ảnh thật" in res.text


def test_batch_runs_sequentially_and_skips_no_photo(auth_client, renderer):
    a = add_product(auth_client, "Bình A")
    b = add_product(auth_client, "Bình B")
    bad = add_product(auth_client, "Hộp không ảnh", image=False)
    res = auth_client.post(
        "/api/auto/batches",
        json={"product_ids": [a, b, bad, a], "topics": ["Mẹo ngủ trưa", " ", "Mẹo ngủ trưa"]},
    )
    assert res.status_code == 201, res.text
    batch = res.json()
    assert batch["total"] == 3 and batch["active"] == 3
    assert [s["name"] for s in batch["skipped"]] == ["Hộp không ảnh"]
    assert {r["batch_id"] for r in batch["runs"]} == {batch["id"]}
    run_all(auth_client)
    got = auth_client.get(f"/api/auto/batches/{batch['id']}").json()
    assert got["done"] == 3 and got["ready_for_review"] == 3 and got["progress"] >= 85
    listed = auth_client.get("/api/auto/batches").json()
    assert listed[0]["id"] == batch["id"]
    with Session(auth_client.app.state.engine) as s:
        assert all(v.published_at is None for v in s.exec(select(Video)).all())


def test_batch_cancel(auth_client):
    res = auth_client.post("/api/auto/batches", json={"topics": ["A chuyện", "B chuyện"]}).json()
    out = auth_client.post(f"/api/auto/batches/{res['id']}/cancel").json()
    assert out["cancelled"] == 2 and out["active"] == 0
    run_all(auth_client)
    assert auth_client.get(f"/api/auto/batches/{res['id']}").json()["done"] == 0


def test_batch_approve_and_schedule_respects_daily_cap(auth_client):
    ids = [add_product(auth_client, f"Sản phẩm {i}") for i in range(4)]
    noaff = add_product(auth_client, "Chưa có link", aff=False)
    auth_client.put("/api/queue/settings", json={"posts_per_day": 2, "min_gap_hours": 3})
    batch = auth_client.post("/api/auto/batches", json={"product_ids": ids + [noaff]}).json()
    run_all(auth_client)
    out = auth_client.post(f"/api/auto/batches/{batch['id']}/approve", json={"schedule": True})
    assert out.status_code == 200, out.text
    out = out.json()
    runs = auth_client.get(f"/api/auto/batches/{batch['id']}").json()
    assert len(out["approved"]) == 5, [r.get("error") for r in runs.get("runs", [])] and len(
        out["scheduled"]
    ) == 4
    assert out["skipped"][0]["title"] and "link tiếp thị" in out["skipped"][0]["reason"]
    with Session(auth_client.app.state.engine) as s:
        vids = s.exec(select(Video).where(Video.status == VideoStatus.SCHEDULED)).all()
        times = sorted(aware(v.scheduled_at) for v in vids)
    days: dict = {}
    for t in times:
        d = (t + timedelta(hours=7)).date()
        days[d] = days.get(d, 0) + 1
    assert max(days.values()) <= 2  # tối đa 2 Reel/ngày như cài đặt
    assert all(b - a >= timedelta(hours=3) for a, b in zip(times, times[1:], strict=False))
    # bấm lại không tạo lịch trùng
    again = auth_client.post(f"/api/auto/batches/{batch['id']}/approve", json={"schedule": True})
    assert again.json()["approved"] == [] and again.json()["scheduled"] == []
