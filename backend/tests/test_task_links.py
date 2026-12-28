"""Thông báo tác vụ dẫn tới đúng kết quả / bước tiếp theo."""

import json

from sqlmodel import Session

from reelaff.models import BgTask, Idea, Product, Reference, Video
from reelaff.task_links import target


def _task(path, body=None, result=None, status="done", link="/references"):
    return BgTask(
        user_id=1, path=path, link=link, status=status, label="x",
        body_json=json.dumps(body or {}), result_json=json.dumps(result) if result else None,
    )  # fmt: skip


def test_targets_point_at_exact_result(auth_client):
    uid = auth_client.get("/api/auth/me").json()["id"]
    with Session(auth_client.app.state.engine) as s:
        p = Product(user_id=uid, name="Chảo chống dính", shopee_item_id="1", price=100000)
        s.add(p)
        s.commit()
        s.refresh(p)
        ref = Reference(user_id=uid, title="Mẹo gấp áo", transcript="")
        v = Video(user_id=uid, title="Video chảo")
        idea = Idea(
            user_id=uid, product_id=p.id, hook="Đừng rửa chảo kiểu này", angle="", script_json="[]"
        )
        s.add_all([ref, v, idea])
        s.commit()
        for o in (ref, v, idea):
            s.refresh(o)

        t = target(
            s, _task("/api/references/link", {"url": "u"}, {"id": ref.id, "title": "Mẹo gấp áo"})
        )
        assert t == {
            "href": f"/references?ref={ref.id}",
            "action": "Xem phân tích",
            "subject": "Mẹo gấp áo",
        }
        t = target(s, _task("/api/references/link", {"url": "u"}, {"needs_transcript": True}))
        assert t["href"] == "/references" and "lời thoại" in t["action"]
        t = target(s, _task(f"/api/references/{ref.id}/apply", {"mode": "remix"}))
        assert t["href"] == f"/references?ref={ref.id}&mode=remix" and t["subject"] == "Mẹo gấp áo"
        assert "xoay mới" in t["action"]
        t = target(s, _task(f"/api/products/{p.id}/ideas"))
        assert t["href"] == f"/ideas?product={p.id}" and t["subject"] == "Chảo chống dính"
        t = target(s, _task(f"/api/products/{p.id}/script-suggestions"))
        assert (
            t["href"].startswith("/create?")
            and f"product={p.id}" in t["href"]
            and "step=2" in t["href"]
        )
        t = target(s, _task(f"/api/ideas/{idea.id}/scripts"))
        assert t["href"] == f"/ideas?product={p.id}" and t["subject"] == "Đừng rửa chảo kiểu này"
        t = target(s, _task("/api/writer/main", {"product_id": p.id}, link="/create"))
        assert f"product={p.id}" in t["href"] and t["action"].startswith("Tiếp tục")
        t = target(s, _task("/api/writer/main", {"topic": "Mẹo bếp"}, link="/create?source=topic"))
        assert t["href"] == "/create?source=topic" and t["subject"] == "Mẹo bếp"
        t = target(s, _task(f"/api/videos/{v.id}/resplit"))
        assert t["href"] == f"/videos/{v.id}" and t["subject"] == "Video chảo"
        t = target(s, _task(f"/api/videos/{v.id}/resplit", status="failed"))
        assert t["href"] == f"/videos/{v.id}" and t["action"] == "Mở để thử lại"


def test_list_has_target_and_clear_finished(auth_client):
    uid = auth_client.get("/api/auth/me").json()["id"]
    from reelaff.models import utcnow

    with Session(auth_client.app.state.engine) as s:
        for st in ("done", "failed", "running"):
            s.add(
                BgTask(user_id=uid, path="/api/references/link", status=st, label=st,
                       finished_at=None if st == "running" else utcnow())
            )  # fmt: skip
        s.commit()
    rows = auth_client.get("/api/tasks").json()
    assert len(rows) == 3 and all("target" in r for r in rows)
    assert auth_client.post("/api/tasks/clear-finished").json() == {"cleared": 2}
    assert [r["status"] for r in auth_client.get("/api/tasks").json()] == ["running"]
