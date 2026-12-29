"""API Lái tự động: cài đặt, lịch nội dung, chạy ngay, bỏ/đổi ô, tóm tắt cho trang chủ."""

from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from reelaff.api.deps import current_user, get_session
from reelaff.autopilot import TZ, digest, get_config, local_day, run_daily, sync_items
from reelaff.characters import owned_series
from reelaff.models import PlanItem, Product, User, utcnow

router = APIRouter(prefix="/api/autopilot", tags=["autopilot"])


class ConfigIn(BaseModel):
    enabled: bool
    per_day: int = Field(default=2, ge=1, le=3)
    product_ratio: int = Field(default=70, ge=0, le=100)
    days_ahead: int = Field(default=7, ge=1, le=14)
    lead_days: int = Field(default=1, ge=0, le=3)
    run_hour: int = Field(default=7, ge=0, le=23)
    length: Literal["short", "medium", "long"] = "medium"
    stock_mode: Literal["off", "auto", "pixabay", "pexels"] = "auto"
    series_id: int | None = None
    auto_schedule: bool = True
    min_hook_score: int = Field(default=0, ge=0, le=10)
    preset: Literal["", "stickman_story", "auto"] = "auto"


def config_out(cfg) -> dict:
    return {
        "enabled": cfg.enabled,
        "paused": cfg.paused,
        "per_day": cfg.per_day,
        "product_ratio": cfg.product_ratio,
        "days_ahead": cfg.days_ahead,
        "lead_days": cfg.lead_days,
        "run_hour": cfg.run_hour,
        "length": cfg.length,
        "stock_mode": cfg.stock_mode,
        "series_id": cfg.series_id,
        "auto_schedule": cfg.auto_schedule,
        "min_hook_score": cfg.min_hook_score,
        "preset": cfg.preset,
        "last_run_at": cfg.last_run_at.isoformat() if cfg.last_run_at else None,
        "last_note": cfg.last_note,
    }


def item_out(session: Session, it: PlanItem) -> dict:
    product = session.get(Product, it.product_id) if it.product_id else None
    return {
        "id": it.id,
        "day": it.day,
        "slot_at": it.slot_at.isoformat(),
        "time": local_time(it),
        "kind": it.kind,
        "product_id": it.product_id,
        "product_name": product.name if product else None,
        "topic": it.topic,
        "pillar": it.pillar,
        "reference_id": it.reference_id,
        "reason": it.reason,
        "status": it.status,
        "auto_run_id": it.auto_run_id,
        "video_id": it.video_id,
        "error": it.error,
    }


def local_time(it: PlanItem) -> str:
    from reelaff.publishing.schedule import aware

    return aware(it.slot_at).astimezone(TZ).strftime("%H:%M")


@router.get("")
def get_autopilot(user: User = Depends(current_user), session: Session = Depends(get_session)):
    sync_items(session, user.id)
    cfg = get_config(session, user.id)
    today = local_day(utcnow())
    items = session.exec(
        select(PlanItem)
        .where(
            PlanItem.user_id == user.id,
            PlanItem.day >= (today - timedelta(days=1)).isoformat(),
            PlanItem.day <= (today + timedelta(days=14)).isoformat(),
        )
        .order_by(PlanItem.slot_at)
    ).all()
    return {
        "config": config_out(cfg),
        "today": today.isoformat(),
        "items": [item_out(session, i) for i in items],
        "digest": digest(session, user),
    }


@router.put("")
def save_config(
    body: ConfigIn, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    if body.series_id is not None and owned_series(session, user, body.series_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy chuỗi video")
    cfg = get_config(session, user.id)
    for k, v in body.model_dump().items():
        setattr(cfg, k, v)
    if body.enabled:
        cfg.paused = False
    cfg.updated_at = utcnow()
    session.add(cfg)
    session.commit()
    return config_out(cfg)


class PauseIn(BaseModel):
    paused: bool


@router.post("/pause")
def pause(
    body: PauseIn, user: User = Depends(current_user), session: Session = Depends(get_session)
):
    cfg = get_config(session, user.id)
    cfg.paused = body.paused
    cfg.updated_at = utcnow()
    session.add(cfg)
    session.commit()
    return config_out(cfg)


@router.post("/run")
def run_now(user: User = Depends(current_user), session: Session = Depends(get_session)) -> dict:
    """Bấm "Chạy ngay": lập kế hoạch + tạo video cho ô tới hạn. Vẫn dừng ở Chờ duyệt."""
    cfg = get_config(session, user.id)
    if not cfg.enabled:
        raise HTTPException(status.HTTP_409_CONFLICT, "Bật Lái tự động trước khi chạy")
    if cfg.paused:
        raise HTTPException(status.HTTP_409_CONFLICT, "Lái tự động đang tạm dừng. Bấm Tiếp tục.")
    return run_daily(session, user, force=True)


@router.post("/plan")
def plan_only(user: User = Depends(current_user), session: Session = Depends(get_session)) -> dict:
    """Chỉ lập / điền lịch nội dung (không tạo video)."""
    from reelaff.autopilot import ensure_plan

    made = ensure_plan(session, user)
    return {"planned": len(made)}


def _own_item(session: Session, user: User, item_id: int) -> PlanItem:
    it = session.get(PlanItem, item_id)
    if it is None or it.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy ô kế hoạch")
    return it


class ItemIn(BaseModel):
    product_id: int | None = None
    topic: str = Field(default="", max_length=120)


@router.patch("/items/{item_id}")
def edit_item(
    item_id: int,
    body: ItemIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    it = _own_item(session, user, item_id)
    if it.status != "planned":
        raise HTTPException(status.HTTP_409_CONFLICT, "Chỉ sửa được ô chưa bắt đầu tạo video")
    if body.product_id is not None:
        p = session.get(Product, body.product_id)
        if p is None or p.user_id != user.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy sản phẩm")
        it.kind, it.product_id, it.topic = "product", p.id, ""
    elif body.topic.strip():
        it.kind, it.product_id, it.topic = "free", None, body.topic.strip()
    else:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Chọn sản phẩm hoặc nhập chủ đề")
    it.reason, it.updated_at = "Bạn tự chọn", utcnow()
    session.add(it)
    session.commit()
    return item_out(session, it)


@router.post("/items/{item_id}/skip")
def skip_item(
    item_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
):
    it = _own_item(session, user, item_id)
    if it.status not in ("planned", "failed"):
        raise HTTPException(status.HTTP_409_CONFLICT, "Ô này đã tạo video, hãy xử lý ở Kho video")
    it.status, it.updated_at = "skipped", utcnow()
    session.add(it)
    session.commit()
    return item_out(session, it)


@router.get("/digest")
def get_digest(user: User = Depends(current_user), session: Session = Depends(get_session)):
    return digest(session, user)
