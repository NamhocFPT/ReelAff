"""Ý tưởng, video, hàng chờ duyệt — chỉ dữ liệu thuộc tài khoản đang đăng nhập."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel
from sqlmodel import Session, or_, select

from reelaff.api.deps import current_user, get_session
from reelaff.models import Idea, Product, Scene, User, Video, VideoStatus, utcnow
from reelaff.tts.engine import PRESET_VOICES
from reelaff.workflow import summarize, video_steps

router = APIRouter(prefix="/api", tags=["content"])


class ReviewDecision(BaseModel):
    note: str | None = None


def _product_names(session: Session, user: User) -> dict[int, str]:
    rows = session.exec(select(Product).where(Product.user_id == user.id)).all()
    return {p.id: p.name for p in rows}


def user_videos(session: Session, user: User, include_deleted: bool = False) -> list[Video]:
    """Video của tài khoản. Video đã xoá (chỉ còn bản ghi cho báo cáo) bị ẩn, trừ khi hỏi rõ."""
    stmt = (
        select(Video)
        .outerjoin(Product, Product.id == Video.product_id)
        .where(or_(Video.user_id == user.id, Product.user_id == user.id))
        .order_by(Video.id.desc())
    )
    if not include_deleted:
        stmt = stmt.where(Video.deleted_at == None)  # noqa: E711
    return list(session.exec(stmt).all())


@router.get("/voices")
def voices() -> list[str]:
    return list(PRESET_VOICES)


def _video_out(v: Video, names: dict[int, str], session: Session | None = None) -> dict:
    has_file = bool(v.render_path)
    out = {
        **v.model_dump(),
        "product_name": names.get(v.product_id, "") if v.product_id else "",
        "render_url": f"/api/videos/{v.id}/media/{v.render_path}" if has_file else None,
        "download_url": f"/api/videos/{v.id}/download" if has_file else None,
    }
    if session is not None:
        scenes = list(
            session.exec(select(Scene).where(Scene.video_id == v.id).order_by(Scene.position)).all()
        )
        idea = session.get(Idea, v.idea_id) if v.idea_id else None
        thumb = next((s.preview_path for s in scenes if s.preview_path), None)
        wf = summarize(video_steps(v, scenes))
        out |= {
            "duration": round(sum(s.audio_duration or s.duration or 0 for s in scenes), 1),
            "scene_count": len(scenes),
            "thumb_url": f"/api/videos/{v.id}/media/{thumb}" if thumb else None,
            "pillar": (idea.pillar if idea else "") or "",
            "progress": {"done": wf["done"], "total": wf["total"], "current": wf["current"]},
        }
    return out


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
    return [_video_out(v, names, session) for v in rows]


def _review(
    video_id: int, session: Session, user: User, new_status: VideoStatus, note: str | None
) -> dict:
    video = session.get(Video, video_id)
    product = session.get(Product, video.product_id) if video and video.product_id else None
    owner = product.user_id if product else (video.user_id if video else None)
    if video is None or owner != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy video")
    if video.status != VideoStatus.PENDING_REVIEW:
        raise HTTPException(
            status.HTTP_409_CONFLICT, f"Video đang ở trạng thái {video.status}, không thể duyệt"
        )
    video.status = new_status
    video.review_note = note
    if new_status == VideoStatus.APPROVED:
        video.approved_at = utcnow()
    session.add(video)
    session.commit()
    session.refresh(video)
    return _video_out(video, {product.id: product.name} if product else {})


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
