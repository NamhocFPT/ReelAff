"""Xưởng sản xuất: bảng cả chu trình + thao tác hàng loạt (vẫn phải người duyệt)."""

from tests.test_queue import _new_free


def col(board, key):
    return next(c for c in board["columns"] if c["key"] == key)


def test_board_columns_and_review_cards(auth_client):
    vid = _new_free(auth_client)
    b = auth_client.get("/api/studio").json()
    assert [c["key"] for c in b["columns"]] == [
        "ideas",
        "writing",
        "rendering",
        "review",
        "scheduled",
        "published",
    ]
    review = col(b, "review")
    assert [i["video_id"] for i in review["items"]] == [vid]
    assert "caption" in review["items"][0]["post"]
    assert review["items"][0]["render_url"]


def test_bulk_approve_schedule_spreads_slots_and_respects_rules(auth_client):
    ids = [_new_free(auth_client) for _ in range(3)]
    r = auth_client.post("/api/studio/bulk", json={"action": "approve_schedule", "ids": ids})
    assert r.status_code == 200, r.text
    body = r.json()
    assert body["done"] == ids and sorted(body["scheduled"]) == sorted(ids)
    sched = [i for i in col(body["board"], "scheduled")["items"] if i["video_id"] in ids]
    times = sorted(i["at"] for i in sched)
    assert len(set(times)) == 3  # mỗi video một giờ khác nhau
    # Duyệt lại video đã duyệt -> báo lỗi riêng, không làm hỏng cả lô
    again = auth_client.post("/api/studio/bulk", json={"action": "approve", "ids": ids[:1]}).json()
    assert again["done"] == [] and "không thể duyệt" in again["failed"][0]["reason"]
    # Bỏ lịch hàng loạt
    un = auth_client.post("/api/studio/bulk", json={"action": "unschedule", "ids": ids}).json()
    assert un["done"] == ids


def test_bulk_reject_needs_reason_and_delete(auth_client):
    a, b = _new_free(auth_client), _new_free(auth_client)
    assert (
        auth_client.post("/api/studio/bulk", json={"action": "reject", "ids": [a]}).status_code
        == 422
    )
    r = auth_client.post(
        "/api/studio/bulk", json={"action": "reject", "ids": [a], "note": "Câu mở yếu"}
    ).json()
    assert r["done"] == [a]
    d = auth_client.post("/api/studio/bulk", json={"action": "delete", "ids": [a, b]}).json()
    assert sorted(d["done"]) == sorted([a, b])
    assert col(d["board"], "review")["count"] == 0
