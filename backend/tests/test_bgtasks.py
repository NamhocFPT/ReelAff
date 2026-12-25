"""Tác vụ nền: chạy tiếp khi rời trang, giữ kết quả, chỉ chạy API cho phép."""

import time

from sqlmodel import Session

from reelaff.bgtasks import allowed, recover_tasks
from reelaff.models import BgTask

TRANSCRIPT = (
    "Bạn có biết ngủ trưa quá 30 phút sẽ mệt hơn không? Thứ nhất đặt báo thức 20 phút. "
    "Thứ hai nằm nghiêng. Theo dõi kênh để xem thêm mẹo nhé!"
)


def wait_done(client, task_id, timeout=20.0):
    end = time.time() + timeout
    while time.time() < end:
        t = client.get(f"/api/tasks/{task_id}").json()
        if t["status"] in ("done", "failed"):
            return t
        time.sleep(0.05)
    raise AssertionError("tác vụ chưa xong")


def test_allowed_list_is_narrow():
    assert allowed("POST", "/api/writer/main")
    assert allowed("POST", "/api/references/link")
    assert allowed("POST", "/api/videos/3/resplit")
    assert not allowed("POST", "/api/queue/3/publish")  # không bao giờ đăng bài ở nền
    assert not allowed("DELETE", "/api/references/1")
    assert not allowed("GET", "/api/writer/main")
    assert not allowed("POST", "/api/writer/main/../../auth/logout")


def test_task_runs_in_background_and_keeps_result(auth_client):
    res = auth_client.post(
        "/api/tasks",
        json={
            "path": "/api/references/transcript",
            "body": {"transcript": TRANSCRIPT, "title": "Mẹo ngủ trưa"},
            "key": "refs:add",
            "label": "Phân tích lời thoại mẫu",
            "link": "/references",
        },
    )
    assert res.status_code == 202, res.text
    started = res.json()
    assert started["status"] in ("queued", "running", "done") and started["key"] == "refs:add"
    # Trang "rời đi": không chờ gì cả; máy chủ vẫn chạy xong và giữ kết quả để lấy sau.
    t = wait_done(auth_client, started["id"])
    assert t["status"] == "done", t
    assert t["result"]["title"] == "Mẹo ngủ trưa" and t["result"]["analysis"]["hook_type"]
    assert any(r["id"] == t["result"]["id"] for r in auth_client.get("/api/references").json())
    listed = auth_client.get("/api/tasks").json()
    assert listed[0]["id"] == started["id"] and "result" not in listed[0]
    assert auth_client.delete(f"/api/tasks/{started['id']}").status_code == 204
    assert auth_client.get("/api/tasks").json() == []


def test_task_error_is_kept_with_message(auth_client):
    res = auth_client.post(
        "/api/tasks", json={"path": "/api/references/transcript", "body": {"transcript": "ngắn"}}
    )
    t = wait_done(auth_client, res.json()["id"])
    assert t["status"] == "failed" and t["error_status"] == 422 and t["error"]


def test_rejects_paths_not_allowed(auth_client):
    res = auth_client.post("/api/tasks", json={"path": "/api/auth/logout"})
    assert res.status_code == 400


def test_other_users_cannot_see_tasks(client, auth_client):
    tid = auth_client.post(
        "/api/tasks",
        json={"path": "/api/references/transcript", "body": {"transcript": TRANSCRIPT}},
    ).json()["id"]
    wait_done(auth_client, tid)
    client.post("/api/auth/logout")
    client.post(
        "/api/auth/register",
        json={"email": "khac@example.com", "name": "Khác", "password": "Mat-khau-dai-2026"},
    )
    assert client.get(f"/api/tasks/{tid}").status_code == 404
    assert client.get("/api/tasks").json() == []


def test_restart_marks_running_tasks_failed(client):
    engine = client.app.state.engine
    with Session(engine) as s:
        from reelaff.models import User

        u = User(email="r@example.com", name="R", password_hash="x")
        s.add(u)
        s.commit()
        s.add(BgTask(user_id=u.id, path="/api/writer/main", status="running"))
        s.commit()
        assert recover_tasks(s) == 1
        t = s.exec(__import__("sqlmodel").select(BgTask)).first()
        assert t.status == "failed" and "khởi động lại" in t.error
