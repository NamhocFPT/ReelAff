"""Ý tưởng, video, hàng chờ duyệt — chỉ dữ liệu thuộc tài khoản đang đăng nhập."""

import json

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlmodel import Session, select

from reelaff.api.deps import current_user, get_session
from reelaff.models import Idea, Product, User, Video, VideoStatus
from reelaff.tts.engine import PRESET_VOICES

router = APIRouter(prefix="/api", tags=["content"])


class ReviewDecision(BaseModel):
    note: str | None = None


def _product_names(session: Session, user: User) -> dict[int, str]:
    rows = session.exec(select(Product).where(Product.user_id == user.id)).all()
    return {p.id: p.name for p in rows}


def user_videos(session: Session, user: User) -> list[Video]:
    stmt = (
        select(Video)
        .join(Product, Product.id == Video.product_id)
        .where(Product.user_id == user.id)
        .order_by(Video.id.desc())
    )
    return list(session.exec(stmt).all())


@router.get("/voices")
def voices() -> list[str]:
    return list(PRESET_VOICES)


@router.get("/ideas")
def list_ideas(
    user: User = Depends(current_user), session: Session = Depends(get_session)
) -> list[dict]:
    names = _product_names(session, user)
    stmt = select(Idea).where(Idea.product_id.in_(list(names) or [-1])).order_by(Idea.id.desc())
    return [
        {
            "id": i.id,
            "product_id": i.product_id,
            "product_name": names.get(i.product_id, ""),
            "hook": i.hook,
            "angle": i.angle,
            "lines": json.loads(i.script_json or "[]"),
            "caption": i.caption,
            "created_at": i.created_at,
        }
        for i in session.exec(stmt).all()
    ]


def _video_out(v: Video, names: dict[int, str]) -> dict:
    has_file = bool(v.render_path)
    return {
        **v.model_dump(),
        "product_name": names.get(v.product_id, ""),
        "render_url": f"/api/videos/{v.id}/media/{v.render_path}" if has_file else None,
        "download_url": f"/api/videos/{v.id}/download" if has_file else None,
    }


@router.get("/videos")
def list_videos(
    status_: VideoStatus | None = Query(None, alias="status"),
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> list[dict]:
    names = _product_names(session, user)
    rows = user_videos(session, user)
    if status_:
        rows = [v for v in rows if v.status == status_]
    return [_video_out(v, names) for v in rows]


def _review(
    video_id: int, session: Session, user: User, new_status: VideoStatus, note: str | None
) -> dict:
    video = session.get(Video, video_id)
    product = session.get(Product, video.product_id) if video else None
    if video is None or product is None or product.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy video")
    if video.status != VideoStatus.PENDING_REVIEW:
        raise HTTPException(
            status.HTTP_409_CONFLICT, f"Video đang ở trạng thái {video.status}, không thể duyệt"
        )
    video.status = new_status
    video.review_note = note
    session.add(video)
    session.commit()
    session.refresh(video)
    return _video_out(video, {product.id: product.name})


@router.post("/videos/{video_id}/approve")
def approve(
    video_id: int,
    body: ReviewDecision,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    return _review(video_id, session, user, VideoStatus.APPROVED, body.note)


@router.post("/videos/{video_id}/reject")
def reject(
    video_id: int,
    body: ReviewDecision,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    return _review(video_id, session, user, VideoStatus.REJECTED, body.note)
