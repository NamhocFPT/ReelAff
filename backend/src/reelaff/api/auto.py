"""API "Tự động tạo video": bắt đầu, xem tiến trình từng giai đoạn, huỷ, chạy tiếp."""

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, model_validator
from sqlmodel import Session, select

from reelaff.api.deps import current_user, get_session
from reelaff.auto import (
    ACTIVE,
    NO_PHOTO,
    AutoError,
    cancel_run,
    has_real_photo,
    resume_run,
    run_out,
    start_run,
)
from reelaff.characters import owned_character, owned_series
from reelaff.models import AutoRun, Product, User
from reelaff.storyboard.split import strip_links

router = APIRouter(prefix="/api/auto", tags=["auto"])
MAX_ACTIVE = 10


class AutoIn(BaseModel):
    product_id: int | None = None
    topic: str = Field(default="", max_length=120)
    series_id: int | None = None
    host_id: int | None = None
    guest_id: int | None = None
    pillar: str = Field(default="", max_length=40)

    @model_validator(mode="after")
    def _need_subject(self):
        self.topic = strip_links(self.topic.strip())
        if self.product_id is None and not self.topic:
            raise ValueError("Chọn một sản phẩm hoặc nhập chủ đề")
        return self


def _owned_run(session: Session, user: User, run_id: int) -> AutoRun:
    run = session.get(AutoRun, run_id)
    if run is None or run.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy lần tự động tạo này")
    return run


def validate_subject(session: Session, user: User, body: AutoIn) -> None:
    if body.product_id is not None:
        product = session.get(Product, body.product_id)
        if product is None or product.user_id != user.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy sản phẩm đã lưu")
        if not has_real_photo(product):
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT, {"code": "no_photo", "message": NO_PHOTO}
            )
    if body.series_id is not None and owned_series(session, user, body.series_id) is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy chuỗi video")
    for cid in (body.host_id, body.guest_id):
        if cid is not None and owned_character(session, user, cid) is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy nhân vật")


def new_run(session: Session, user: User, body: AutoIn, batch_id: str | None = None) -> AutoRun:
    active = session.exec(
        select(AutoRun.id).where(AutoRun.user_id == user.id, AutoRun.status.in_(ACTIVE))
    ).all()
    if len(active) >= MAX_ACTIVE:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"Đang có {len(active)} video tự động chưa xong. Đợi bớt rồi tạo thêm.",
        )
    run = AutoRun(
        user_id=user.id,
        product_id=body.product_id,
        topic=body.topic if body.product_id is None else "",
        series_id=body.series_id,
        host_id=body.host_id,
        guest_id=body.guest_id,
        pillar=body.pillar.strip(),
        batch_id=batch_id,
    )
    return start_run(session, run)


@router.post("/runs", status_code=status.HTTP_201_CREATED)
def create_run(
    body: AutoIn, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    validate_subject(session, user, body)
    return run_out(session, new_run(session, user, body))


@router.get("/runs")
def list_runs(
    limit: int = 30, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> list[dict]:
    rows = session.exec(
        select(AutoRun)
        .where(AutoRun.user_id == user.id)
        .order_by(AutoRun.id.desc())
        .limit(max(1, min(limit, 100)))
    ).all()
    return [run_out(session, r) for r in rows]


@router.get("/runs/{run_id}")
def get_run(
    run_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    return run_out(session, _owned_run(session, user, run_id))


def _act(session: Session, run: AutoRun, fn) -> dict:
    try:
        return run_out(session, fn(session, run))
    except AutoError as e:
        raise HTTPException(status.HTTP_409_CONFLICT, str(e)) from e


@router.post("/runs/{run_id}/cancel")
def cancel(
    run_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    return _act(session, _owned_run(session, user, run_id), cancel_run)


@router.post("/runs/{run_id}/resume")
def resume(
    run_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    return _act(session, _owned_run(session, user, run_id), resume_run)
