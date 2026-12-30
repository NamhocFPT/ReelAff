"""Xưởng sản xuất: cả chu trình trên một bảng (Ý tưởng → Đang viết → Đang dựng → Chờ duyệt →
Đã lên lịch → Đã đăng) + thao tác hàng loạt.

Luật giữ nguyên: chỉ NGƯỜI bấm duyệt (từng video hoặc nhóm video đã chọn) thì video mới được xếp
lịch; không có đường nào đăng mà chưa duyệt. Xếp lịch theo giới hạn 2–3 Reel/ngày.
"""

from __future__ import annotations

from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from reelaff.api.brand import get_kit
from reelaff.api.content import _product_names, _review, _video_out, user_videos
from reelaff.api.deps import AppContext, ctx, current_user, get_session
from reelaff.api.queue import (
    _check_publishable,
    _policy,
    _queue_item,
    _set_archived,
    _taken,
    remove_video,
)
from reelaff.api.storyboard import owned_video
from reelaff.auto import ACTIVE, AI_STAGES, STAGES
from reelaff.models import AutoRun, Idea, PlanItem, Product, User, VideoStatus, utcnow
from reelaff.publishing.schedule import aware

router = APIRouter(prefix="/api/studio", tags=["studio"])

STAGE_LABEL = {k: label for k, label, _ in STAGES}
COLUMNS = [
    ("ideas", "Ý tưởng", "Ô Lái tự động sắp tới và ý tưởng chưa làm"),
    ("writing", "Đang viết", "AI lên ý tưởng, viết kịch bản, chia cảnh; bản nháp tự làm"),
    ("rendering", "Đang dựng", "Giọng đọc, phụ đề, dựng video"),
    ("review", "Chờ duyệt", "Bạn xem rồi duyệt. Không duyệt thì không bao giờ đăng"),
    ("scheduled", "Đã lên lịch", "Đã duyệt; chờ tới giờ đăng hoặc chờ xếp giờ"),
    ("published", "Đã đăng", "20 video đăng gần nhất"),
]
MAX_PER_COLUMN = 60


def _iso(dt) -> str | None:
    return aware(dt).isoformat() if dt else None


def _video_card(v, names, session, column: str) -> dict:
    out = _video_out(v, names, session)
    return {
        "key": f"video-{v.id}",
        "kind": "video",
        "id": v.id,
        "video_id": v.id,
        "title": v.title or out.get("product_name") or f"Video {v.id}",
        "status": v.status.value,
        "sub": out.get("product_name") or out.get("pillar") or "",
        "thumb_url": out.get("thumb_url"),
        "render_url": out.get("render_url"),
        "progress": out.get("progress"),
        "at": _iso(v.scheduled_at or v.published_at or v.approved_at or v.created_at),
        "note": v.publish_error or v.review_note or "",
        "column": column,
    }


def _run_card(run: AutoRun, session: Session, column: str) -> dict:
    product = session.get(Product, run.product_id) if run.product_id else None
    return {
        "key": f"run-{run.id}",
        "kind": "run",
        "id": run.id,
        "video_id": run.video_id,
        "title": run.topic or (product.name if product else f"Lần tự động {run.id}"),
        "status": run.status,
        "sub": STAGE_LABEL.get(run.stage, run.stage),
        "thumb_url": None,
        "render_url": None,
        "progress": None,
        "at": run.created_at.isoformat() if run.created_at else None,
        "note": "",
        "column": column,
    }


def board(session: Session, user: User) -> dict:
    names = _product_names(session, user)
    cols: dict[str, list[dict]] = {k: [] for k, _, _ in COLUMNS}
    failed: list[dict] = []

    # Ý tưởng: ô Lái tự động chưa bắt đầu + ý tưởng mới
    for it in session.exec(
        select(PlanItem)
        .where(PlanItem.user_id == user.id, PlanItem.status == "planned")
        .order_by(PlanItem.slot_at)
    ).all():
        product = session.get(Product, it.product_id) if it.product_id else None
        cols["ideas"].append(
            {
                "key": f"plan-{it.id}",
                "kind": "plan",
                "id": it.id,
                "video_id": None,
                "title": (product.name if product else it.topic) or "Ô nội dung",
                "status": "planned",
                "sub": f"Lái tự động · {it.reason}"[:120],
                "thumb_url": None,
                "render_url": None,
                "progress": None,
                "at": aware(it.slot_at).isoformat(),
                "note": "",
                "column": "ideas",
            }
        )
    for idea in session.exec(
        select(Idea)
        .where(Idea.user_id == user.id, Idea.status == "new")
        .order_by(Idea.id.desc())  # type: ignore[union-attr]
        .limit(30)
    ).all():
        cols["ideas"].append(
            {
                "key": f"idea-{idea.id}",
                "kind": "idea",
                "id": idea.id,
                "video_id": None,
                "title": idea.topic or idea.hook,
                "status": "new",
                "sub": idea.pillar or "Ý tưởng",
                "thumb_url": None,
                "render_url": None,
                "progress": None,
                "at": None,
                "note": "",
                "column": "ideas",
            }
        )

    # Lần tự động đang chạy
    run_videos: set[int] = set()
    for run in session.exec(
        select(AutoRun).where(AutoRun.user_id == user.id, AutoRun.status.in_(ACTIVE))
    ).all():
        col = "writing" if run.stage in AI_STAGES else "rendering"
        cols[col].append(_run_card(run, session, col))
        if run.video_id:
            run_videos.add(run.video_id)
    week_ago = utcnow() - timedelta(days=7)
    for run in session.exec(
        select(AutoRun).where(AutoRun.user_id == user.id, AutoRun.status == "failed")
    ).all():
        if run.created_at and aware(run.created_at) >= week_ago and not run.video_id:
            card = _run_card(run, session, "failed")
            card["note"] = run.error or ""
            failed.append(card)

    published = []
    for v in user_videos(session, user):
        if v.archived or v.id in run_videos:
            continue
        s = v.status
        if s == VideoStatus.DRAFT:
            cols["writing"].append(_video_card(v, names, session, "writing"))
        elif s == VideoStatus.RENDERING:
            cols["rendering"].append(_video_card(v, names, session, "rendering"))
        elif s == VideoStatus.PENDING_REVIEW:
            card = _video_card(v, names, session, "review")
            item = _queue_item(session, user, v, names)
            card["post"] = item["post"]
            cols["review"].append(card)
        elif s in (VideoStatus.APPROVED, VideoStatus.SCHEDULED):
            cols["scheduled"].append(_video_card(v, names, session, "scheduled"))
        elif s == VideoStatus.PUBLISHED:
            published.append(_video_card(v, names, session, "published"))
        elif s == VideoStatus.FAILED:
            failed.append(_video_card(v, names, session, "failed"))
    cols["published"] = sorted(published, key=lambda c: c["at"] or "", reverse=True)[:20]
    cols["scheduled"].sort(key=lambda c: (c["status"] != "approved", c["at"] or ""))
    kit = get_kit(session, user)
    policy = _policy(kit)
    return {
        "columns": [
            {
                "key": k,
                "title": t,
                "hint": h,
                "items": cols[k][:MAX_PER_COLUMN],
                "count": len(cols[k]),
            }
            for k, t, h in COLUMNS
        ],
        "failed": failed[:MAX_PER_COLUMN],
        "posts_per_day": policy.posts_per_day,
        "paused": kit.queue_paused,
    }


@router.get("")
def get_board(user: User = Depends(current_user), session: Session = Depends(get_session)) -> dict:
    return board(session, user)


Action = Literal["approve", "approve_schedule", "reject", "archive", "delete", "unschedule"]


class BulkIn(BaseModel):
    action: Action
    ids: list[int] = Field(min_length=1, max_length=100)
    note: str | None = Field(default=None, max_length=500)


def _schedule_next(session: Session, user: User, video) -> str | None:
    """Xếp video đã duyệt vào giờ vàng trống gần nhất. Trả về lý do nếu không xếp được."""
    try:
        _check_publishable(session, user, video)
    except HTTPException as e:
        return str(e.detail)
    policy = _policy(get_kit(session, user))
    slots = policy.suggest(_taken(session, user, exclude=video.id), utcnow(), count=1)
    if not slots:
        return "Không còn giờ trống trong 30 ngày tới"
    from reelaff.story import schedule_order_error

    order = schedule_order_error(session, video, slots[0])
    if order:
        return order
    video.scheduled_at = aware(slots[0])
    video.status = VideoStatus.SCHEDULED
    video.publish_error = None
    video.publish_attempts = 0
    video.next_attempt_at = None
    session.add(video)
    session.commit()
    return None


@router.post("/bulk")
def bulk(
    body: BulkIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    from reelaff.autopilot import schedule_approved, sync_items

    done: list[int] = []
    failed: list[dict] = []
    approved: list[int] = []
    if body.action == "reject" and not (body.note or "").strip():
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Ghi lý do trả lại")
    for vid in dict.fromkeys(body.ids):
        try:
            if body.action in ("approve", "approve_schedule"):
                _review(vid, session, user, VideoStatus.APPROVED, body.note)
                approved.append(vid)
                done.append(vid)
            elif body.action == "reject":
                _review(vid, session, user, VideoStatus.REJECTED, body.note)
                done.append(vid)
            elif body.action == "archive":
                _set_archived(session, user, vid, True)
                done.append(vid)
            elif body.action == "unschedule":
                video, _ = owned_video(session, user, vid)
                if video.status not in (VideoStatus.SCHEDULED, VideoStatus.FAILED):
                    raise HTTPException(status.HTTP_409_CONFLICT, "Video không nằm trong lịch đăng")
                video.status, video.scheduled_at = VideoStatus.APPROVED, None
                session.add(video)
                session.commit()
                done.append(vid)
            elif body.action == "delete":
                video, _ = owned_video(session, user, vid)
                with session.begin_nested():
                    remove_video(session, video, c.pipeline.media_root if c.pipeline else None)
                session.commit()
                done.append(vid)
        except HTTPException as e:
            session.rollback()
            failed.append({"id": vid, "reason": str(e.detail)})
        except IntegrityError:
            session.rollback()
            failed.append({"id": vid, "reason": "Còn liên kết với dữ liệu khác"})

    scheduled: list[int] = []
    if body.action == "approve_schedule" and approved:
        # Video của Lái tự động vào đúng giờ của ô; video khác vào giờ vàng trống gần nhất.
        sync_items(session, user.id)
        schedule_approved(session, user, utcnow())
        for vid in approved:
            video, _ = owned_video(session, user, vid)
            session.refresh(video)
            if video.status == VideoStatus.SCHEDULED:
                scheduled.append(vid)
                continue
            reason = _schedule_next(session, user, video)
            if reason:
                failed.append({"id": vid, "reason": f"Đã duyệt nhưng chưa xếp lịch: {reason}"})
            else:
                scheduled.append(vid)
    return {"done": done, "scheduled": scheduled, "failed": failed, "board": board(session, user)}
