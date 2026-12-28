"""Tác vụ chạy nền: bắt đầu (trả về ngay), xem tiến độ / kết quả, ẩn khỏi danh sách."""

from __future__ import annotations

import json
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from reelaff.api.deps import SESSION_COOKIE, current_user, get_session
from reelaff.bgtasks import ACTIVE, allowed
from reelaff.ledger import fingerprint
from reelaff.models import BgTask, User, utcnow
from reelaff.task_links import target

router = APIRouter(prefix="/api/tasks", tags=["tasks"])


class TaskIn(BaseModel):
    method: str = "POST"
    path: str = Field(min_length=5, max_length=300)
    body: dict | None = None
    key: str = Field(default="", max_length=200)
    label: str = Field(default="", max_length=200)
    link: str = Field(default="", max_length=300)


def _out(t: BgTask, with_result: bool = True, session: Session | None = None) -> dict:
    d = {
        "id": t.id,
        "key": t.key,
        "label": t.label,
        "link": t.link,
        "status": t.status,
        "error": t.error,
        "error_status": t.error_status,
        "created_at": t.created_at.isoformat(),
        "started_at": t.started_at.isoformat() if t.started_at else None,
        "finished_at": t.finished_at.isoformat() if t.finished_at else None,
    }
    if session is not None:
        d["target"] = target(session, t)
    if with_result:
        d["result"] = json.loads(t.result_json) if t.result_json else None
    return d


def _own(session: Session, user: User, task_id: int) -> BgTask:
    t = session.get(BgTask, task_id)
    if t is None or t.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy tác vụ")
    return t


@router.post("", status_code=status.HTTP_202_ACCEPTED)
def start(
    body: TaskIn,
    request: Request,
    session: Session = Depends(get_session),
    user: User = Depends(current_user),
) -> dict:
    if not body.path.startswith("/api/") or not allowed(body.method, body.path):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Tác vụ này không chạy nền được")
    runner = getattr(request.app.state, "tasks", None)
    if runner is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Bộ chạy nền chưa sẵn sàng")
    # Chống chạy trùng (bấm hai lần, mạng chập chờn gửi lại): cùng khoá đang chạy / vừa xong thì
    # trả lại tác vụ cũ. Tác vụ lỗi thì chạy lại, nhưng các lần gọi AI đã trả tiền được dùng lại.
    header = request.headers.get("idempotency-key", "").strip()[:80]
    base = f"h:{header}" if header else fingerprint(body.method, body.path, body.body)
    prev = session.exec(
        select(BgTask)
        .where(
            BgTask.user_id == user.id,
            (BgTask.idem_key == base) | BgTask.idem_key.startswith(base + ":"),  # type: ignore[union-attr]
        )
        .order_by(BgTask.id.desc())  # type: ignore[union-attr]
    ).first()
    recent = utcnow() - timedelta(minutes=10)
    if prev is not None and prev.status in ACTIVE:
        return _out(prev)
    if prev is not None and prev.status == "done" and header and prev.finished_at:
        if _naive(prev.finished_at) >= _naive(recent):
            return _out(prev)
    if prev is None:
        idem = base
    elif prev.status == "failed":
        idem = prev.idem_key  # chạy lại: các lần gọi AI đã trả tiền được dùng lại
    else:
        idem = f"{base}:r{prev.id}"  # chạy lại có chủ ý: kết quả mới
    t = BgTask(
        idem_key=idem,
        user_id=user.id,
        key=body.key,
        label=body.label or "Tác vụ",
        link=body.link,
        method=body.method.upper(),
        path=body.path,
        body_json=json.dumps(body.body or {}, ensure_ascii=False),
    )
    session.add(t)
    session.commit()
    session.refresh(t)
    runner.submit(t.id, SESSION_COOKIE, request.cookies.get(SESSION_COOKIE, ""))
    return _out(t)


@router.get("")
def list_tasks(
    session: Session = Depends(get_session), user: User = Depends(current_user)
) -> list[dict]:
    """Tác vụ đang chạy + tác vụ xong trong 6 giờ gần đây (chưa ẩn), mới nhất trước."""
    since = utcnow() - timedelta(hours=6)
    rows = session.exec(
        select(BgTask)
        .where(BgTask.user_id == user.id, BgTask.dismissed == False)  # noqa: E712
        .order_by(BgTask.id.desc())  # type: ignore[union-attr]
        .limit(30)
    ).all()
    keep = [
        t
        for t in rows
        if t.status in ACTIVE or (t.finished_at and _naive(t.finished_at) >= _naive(since))
    ]
    return [_out(t, with_result=False, session=session) for t in keep]


def _naive(dt):
    return dt.replace(tzinfo=None)


@router.get("/{task_id}")
def get_task(
    task_id: int, session: Session = Depends(get_session), user: User = Depends(current_user)
) -> dict:
    return _out(_own(session, user, task_id), session=session)


@router.delete("/{task_id}", status_code=status.HTTP_204_NO_CONTENT)
def dismiss(
    task_id: int, session: Session = Depends(get_session), user: User = Depends(current_user)
) -> None:
    t = _own(session, user, task_id)
    t.dismissed = True
    session.add(t)
    session.commit()


@router.post("/clear-finished")
def clear_finished(
    session: Session = Depends(get_session), user: User = Depends(current_user)
) -> dict:
    """Ẩn mọi tác vụ đã xong / lỗi (việc đang chạy giữ nguyên)."""
    rows = session.exec(
        select(BgTask).where(BgTask.user_id == user.id, BgTask.dismissed == False)  # noqa: E712
    ).all()
    n = 0
    for t in rows:
        if t.status not in ACTIVE:
            t.dismissed = True
            session.add(t)
            n += 1
    session.commit()
    return {"cleared": n}
