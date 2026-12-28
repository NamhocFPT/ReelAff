"""Chạy tác vụ dài ở nền máy chủ.

Trang chỉ gửi yêu cầu "bắt đầu" (trả về ngay mã tác vụ) rồi hỏi lại tiến độ. Phần việc thật chạy
trong một luồng nền: gọi lại đúng API đó bên trong máy chủ (cùng quyền người dùng), nên không phụ
thuộc trang còn mở hay không, và không vướng giới hạn 30 giây của proxy. Kết quả lưu vào ``BgTask``.
"""

from __future__ import annotations

import json
import logging
import re
from concurrent.futures import ThreadPoolExecutor

from sqlmodel import Session, select

from reelaff.models import BgTask, utcnow

log = logging.getLogger("reelaff.bgtasks")

# Chỉ các API dài, an toàn để chạy lại ở nền (không đăng bài, không xoá).
ALLOWED: tuple[tuple[str, re.Pattern[str]], ...] = tuple(
    (m, re.compile(p))
    for m, p in (
        ("POST", r"^/api/writer/(main|rewrite)$"),
        ("POST", r"^/api/products/\d+/ideas(\?.*)?$"),
        ("POST", r"^/api/ideas/\d+/scripts(\?.*)?$"),
        ("POST", r"^/api/topics/ideas$"),
        ("POST", r"^/api/topics/script-suggestions$"),
        ("POST", r"^/api/products/\d+/script-suggestions$"),
        ("POST", r"^/api/references/(link|transcript)$"),
        ("POST", r"^/api/references/own/\d+$"),
        ("POST", r"^/api/references/\d+/apply$"),
        ("POST", r"^/api/videos/\d+/resplit$"),
        ("POST", r"^/api/videos/\d+/auto-backgrounds(\?.*)?$"),
    )
)

ACTIVE = ("queued", "running")


def allowed(method: str, path: str) -> bool:
    return any(m == method.upper() and rx.match(path) for m, rx in ALLOWED)


class TaskRunner:
    """Một bể luồng nhỏ (2 việc cùng lúc) dùng chung cho cả app."""

    def __init__(self, app, engine, workers: int = 2) -> None:
        self.app = app
        self.engine = engine
        self.pool = ThreadPoolExecutor(max_workers=workers, thread_name_prefix="bgtask")

    def submit(self, task_id: int, cookie_name: str, token: str) -> None:
        self.pool.submit(self._run, task_id, cookie_name, token)

    def _run(self, task_id: int, cookie_name: str, token: str) -> None:
        from fastapi.testclient import TestClient

        with Session(self.engine) as s:
            t = s.get(BgTask, task_id)
            if t is None or t.status != "queued":
                return
            t.status, t.started_at = "running", utcnow()
            s.add(t)
            s.commit()
            method, path, body = t.method, t.path, json.loads(t.body_json or "{}")
            scope = t.idem_key
        status_code, payload, error = 500, None, None
        try:
            # Không mở lifespan (không chạy thêm worker); chỉ gọi một API trong cùng tiến trình.
            client = TestClient(
                self.app, base_url="http://reelaff.internal", raise_server_exceptions=False
            )
            client.cookies.set(cookie_name, token)
            r = client.request(method, path, json=body, headers={"X-ReelAff-Task": scope})
            status_code = r.status_code
            try:
                payload = r.json()
            except ValueError:
                payload = None
            if status_code >= 400:
                detail = payload.get("detail") if isinstance(payload, dict) else None
                error = detail if isinstance(detail, str) else f"Lỗi {status_code}"
        except Exception as e:  # noqa: BLE001 — lỗi gì cũng phải ghi vào tác vụ
            log.exception("Tác vụ nền %s lỗi", task_id)
            error = f"Lỗi máy chủ: {e}"
        with Session(self.engine) as s:
            t = s.get(BgTask, task_id)
            if t is None:
                return
            t.finished_at = utcnow()
            if error:
                t.status, t.error, t.error_status = "failed", error, status_code
            else:
                t.status, t.result_json = "done", json.dumps(payload, ensure_ascii=False)
            s.add(t)
            s.commit()

    def shutdown(self) -> None:
        self.pool.shutdown(wait=False, cancel_futures=True)


def recover_tasks(session: Session) -> int:
    """Máy chủ vừa khởi động lại: tác vụ đang dở mất luồng chạy → báo lỗi rõ để chạy lại."""
    active = BgTask.status.in_(ACTIVE)  # type: ignore[attr-defined]
    rows = session.exec(select(BgTask).where(active)).all()
    for t in rows:
        t.status, t.finished_at = "failed", utcnow()
        t.error = "Máy chủ đã khởi động lại khi tác vụ đang chạy. Bấm chạy lại."
        session.add(t)
    session.commit()
    return len(rows)
