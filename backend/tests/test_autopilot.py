"""Lái tự động: lập lịch tuần (thuần logic), tạo video tới Chờ duyệt, chỉ xếp lịch sau khi duyệt."""

from datetime import UTC, date, datetime, timedelta

from sqlmodel import Session, select

from reelaff.autopilot import (
    PlanInput,
    ProductPick,
    autopilot_tick,
    day_slots,
    local_day,
    plan_days,
)
from reelaff.models import AutopilotConfig, PlanItem, Video, VideoStatus
from tests.test_auto import run_all
from tests.test_auto_batch import add_product

NOW = datetime(2026, 12, 28, 0, 0, tzinfo=UTC)  # 07:00 giờ VN
START = date(2026, 12, 28)


def picks(n=3):
    return [ProductPick(i, f"SP {i}", commission=1000 * i) for i in range(1, n + 1)]


def test_plan_respects_cap_ratio_and_rotation():
    out = plan_days(
        PlanInput(start=START, days=7, per_day=5, product_ratio=50, products=picks(10), now=NOW)
    )
    by_day: dict[date, int] = {}
    for d in out:
        by_day[d.day] = by_day.get(d.day, 0) + 1
    assert max(by_day.values()) <= 3  # trần cứng 3 Reel/ngày
    kinds = [d.kind for d in out]
    assert abs(kinds.count("product") - kinds.count("free")) <= 1
    # sản phẩm hoa hồng thật cao nhất được chọn trước
    assert next(d for d in out if d.kind == "product").product_id == 10
    # không lặp một sản phẩm trong 5 ngày
    seen: dict[int, date] = {}
    for d in out:
        if d.product_id:
            if d.product_id in seen:
                assert (d.day - seen[d.product_id]).days >= 5
            seen[d.product_id] = d.day
    # chủ đề tự do không lặp
    topics = [d.topic for d in out if d.kind == "free"]
    assert len(topics) == len(set(topics))


def test_plan_skips_taken_and_existing_and_past():
    taken = [day_slots(START, 2)[0]]
    out = plan_days(
        PlanInput(
            start=START,
            days=2,
            per_day=2,
            product_ratio=100,
            products=picks(5),
            taken=taken,
            existing={START + timedelta(days=1): 2},
            now=NOW,
        )
    )
    assert [d.day for d in out] == [START]  # ngày 2 đã đủ ô, ngày 1 còn 1 chỗ
    assert all(abs(d.slot_at - taken[0]) >= timedelta(hours=3) for d in out)
    late = plan_days(
        PlanInput(start=START, days=1, per_day=2, product_ratio=0, now=NOW + timedelta(hours=14))
    )
    assert late == []  # đã qua các khung giờ trong ngày


def test_plan_falls_back_to_free_when_no_products():
    out = plan_days(PlanInput(start=START, days=2, per_day=2, product_ratio=100, now=NOW))
    assert out and all(d.kind == "free" and d.topic for d in out)


def test_autopilot_api_creates_videos_but_never_publishes(auth_client):
    a = add_product(auth_client, "Bình giữ nhiệt")
    add_product(auth_client, "Không link", aff=False)  # thiếu link -> không lên kế hoạch
    assert auth_client.post("/api/autopilot/run").status_code == 409  # chưa bật
    res = auth_client.put(
        "/api/autopilot",
        json={"enabled": True, "per_day": 2, "product_ratio": 50, "days_ahead": 3, "lead_days": 1},
    )
    assert res.status_code == 200, res.text
    out = auth_client.post("/api/autopilot/run")
    assert out.status_code == 200, out.text
    assert out.json()["planned"] >= 2 and out.json()["created"] >= 1
    data = auth_client.get("/api/autopilot").json()
    names = {i["product_name"] for i in data["items"] if i["kind"] == "product"}
    assert names == {"Bình giữ nhiệt"}
    assert any(i["status"] == "creating" for i in data["items"])
    run_all(auth_client)
    data = auth_client.get("/api/autopilot").json()
    review = [i for i in data["items"] if i["status"] == "review"]
    assert review and data["digest"]["to_review"] == len(review)
    with Session(auth_client.app.state.engine) as s:
        vids = s.exec(select(Video)).all()
        assert all(v.status == VideoStatus.PENDING_REVIEW for v in vids)
        assert all(v.published_at is None and v.scheduled_at is None for v in vids)
    # tick không được tự duyệt / tự xếp lịch video chưa duyệt
    with Session(auth_client.app.state.engine) as s:
        autopilot_tick(s)
        assert all(v.scheduled_at is None for v in s.exec(select(Video)).all())
    # NGƯỜI duyệt video sản phẩm -> tick xếp vào giờ đã lên kế hoạch
    item = next(i for i in review if i["product_id"] == a)
    assert auth_client.post(f"/api/videos/{item['video_id']}/approve", json={}).status_code == 200
    with Session(auth_client.app.state.engine) as s:
        autopilot_tick(s)
        v = s.get(Video, item["video_id"])
        assert v.status == VideoStatus.SCHEDULED and v.published_at is None
        it = s.get(PlanItem, item["id"])
        assert it.status == "scheduled"


def test_autopilot_pause_edit_skip(auth_client):
    add_product(auth_client, "Đèn bàn")
    auth_client.put("/api/autopilot", json={"enabled": True, "days_ahead": 2})
    assert auth_client.post("/api/autopilot/plan").json()["planned"] >= 1
    items = auth_client.get("/api/autopilot").json()["items"]
    first = items[0]
    res = auth_client.patch(f"/api/autopilot/items/{first['id']}", json={"topic": "Mẹo ngủ ngon"})
    assert res.status_code == 200 and res.json()["kind"] == "free"
    assert (
        auth_client.post(f"/api/autopilot/items/{first['id']}/skip").json()["status"] == "skipped"
    )
    assert auth_client.post("/api/autopilot/pause", json={"paused": True}).json()["paused"]
    assert auth_client.post("/api/autopilot/run").status_code == 409
    with Session(auth_client.app.state.engine) as s:
        cfg = s.exec(select(AutopilotConfig)).first()
        assert cfg.paused
        assert autopilot_tick(s) == 0  # đang tạm dừng: không chạy


def test_tick_runs_once_per_day_after_run_hour(auth_client):
    add_product(auth_client, "Ly sứ")
    auth_client.put("/api/autopilot", json={"enabled": True, "run_hour": 8, "days_ahead": 2})
    early = datetime.now(UTC).replace(hour=0, minute=0)  # 07:00 VN < 8 giờ
    with Session(auth_client.app.state.engine) as s:
        assert autopilot_tick(s, early) == 0
        later = early + timedelta(hours=2)
        assert autopilot_tick(s, later) == 1
        assert autopilot_tick(s, later + timedelta(minutes=1)) == 0
        cfg = s.exec(select(AutopilotConfig)).first()
        assert cfg.last_run_on == local_day(later).isoformat()
