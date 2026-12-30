"""API "Tự động tạo video": một video hoặc hàng loạt; tiến trình, huỷ, chạy tiếp, duyệt cả lô."""

import json
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, model_validator
from sqlmodel import Session, func, select

from reelaff.api.deps import current_user, get_session
from reelaff.auto import (
    ACTIVE,
    NO_PHOTO,
    AutoError,
    accept_script,
    cancel_run,
    edit_script,
    has_real_photo,
    resume_run,
    run_out,
    start_run,
)
from reelaff.characters import owned_character, owned_series
from reelaff.models import AutoRun, Idea, Product, Reference, User
from reelaff.storyboard.split import strip_links
from reelaff.tts.engine import PRESET_VOICES

router = APIRouter(prefix="/api/auto", tags=["auto"])
StockMode = Literal["off", "auto", "pixabay", "pexels"]
Length = Literal["short", "medium", "long"]
MAX_ACTIVE = 30  # tổng số video tự động chưa xong (cả hàng loạt)
MAX_BATCH = 20


class AutoIn(BaseModel):
    product_id: int | None = None
    topic: str = Field(default="", max_length=120)
    series_id: int | None = None
    host_id: int | None = None
    guest_id: int | None = None
    pillar: str = Field(default="", max_length=40)
    stock_mode: StockMode | None = None  # None = theo chuỗi, không có chuỗi thì "auto"
    length: Length = "medium"  # độ dài nội dung chính (~20 / ~40 / ~60 giây)
    preset: Literal["", "stickman_story", "auto"] = ""  # Người que / tự chọn theo nội dung
    # Từ video mẫu: không có sản phẩm = Xoay mới cùng câu chuyện; có sản phẩm = áp cấu trúc mẫu
    reference_id: int | None = None
    rewrite: Literal["close", "balanced", "creative"] = "close"
    idea_id: int | None = None  # từ ý tưởng đã lưu (giữ kịch bản của ý tưởng)
    voice: str = ""  # "" = giọng của người dẫn / mặc định
    next_part: Literal["auto", "yes", "no"] = "auto"  # Phần sau (quy chế kịch bản)

    @model_validator(mode="after")
    def _need_subject(self):
        self.topic = strip_links(self.topic.strip())
        if (
            self.product_id is None
            and not self.topic
            and self.reference_id is None
            and self.idea_id is None
        ):
            raise ValueError("Chọn một sản phẩm, ý tưởng, video mẫu hoặc nhập chủ đề")
        if self.voice and self.voice not in PRESET_VOICES:
            raise ValueError("Giọng đọc không có trong danh sách giọng VieNeu")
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
    if body.reference_id is not None:
        ref = session.get(Reference, body.reference_id)
        if ref is None or ref.user_id != user.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy video mẫu")
        if not body.topic and body.product_id is None:
            body.topic = (ref.title or "Video mẫu")[:120]
    if body.idea_id is not None:
        idea = session.get(Idea, body.idea_id)
        if idea is None or idea.user_id != user.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy ý tưởng")
        if body.product_id is None and idea.product_id is not None:
            body.product_id = idea.product_id  # ý tưởng của sản phẩm: làm cho đúng sản phẩm đó
            validate_subject(session, user, body)
        if not body.topic and body.product_id is None:
            body.topic = strip_links(idea.topic or idea.hook)[:120]


def _stock_mode(session: Session, user: User, body: AutoIn) -> str:
    if body.stock_mode:
        return body.stock_mode
    series = owned_series(session, user, body.series_id) if body.series_id else None
    return (series.stock_mode if series else "") or "auto"


def new_run(
    session: Session, user: User, body: AutoIn, batch_id: str | None = None, ref_notes: str = ""
) -> AutoRun:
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
        stock_mode=_stock_mode(session, user, body),
        length=body.length,
        preset=body.preset,
        reference_id=body.reference_id,
        rewrite=body.rewrite,
        idea_id=body.idea_id,
        voice=body.voice,
        next_part=body.next_part,
    )
    if ref_notes:  # học từ video mẫu: giữ đúng ý chính (xem references/fidelity.py)
        run.state_json = json.dumps({"ref_notes": ref_notes}, ensure_ascii=False)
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


@router.post("/runs/{run_id}/accept-script")
def accept(
    run_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    """ "Vẫn dùng" kịch bản chưa đạt quy chế."""
    return _act(session, _owned_run(session, user, run_id), accept_script)


class ScriptIn(BaseModel):
    lines: list[str] = Field(min_length=2, max_length=20)


@router.put("/runs/{run_id}/script")
def put_script(
    run_id: int,
    body: ScriptIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    """Sửa lời khi ở trạng thái Cần sửa: kiểm lại bằng code (không gọi AI)."""
    run = _owned_run(session, user, run_id)
    return _act(session, run, lambda s, r: edit_script(s, r, [strip_links(x) for x in body.lines]))


# ---------- Hàng loạt ----------


class BatchIn(BaseModel):
    product_ids: list[int] = Field(default_factory=list, max_length=MAX_BATCH)
    topics: list[str] = Field(default_factory=list, max_length=MAX_BATCH)
    series_id: int | None = None
    host_id: int | None = None
    guest_id: int | None = None
    pillar: str = Field(default="", max_length=40)
    stock_mode: StockMode | None = None
    length: Length = "medium"
    preset: Literal["", "stickman_story", "auto"] = ""
    reference_ids: list[int] = Field(default_factory=list, max_length=MAX_BATCH)  # nhiều mẫu
    rewrite: Literal["close", "balanced", "creative"] = "close"
    idea_ids: list[int] = Field(default_factory=list, max_length=MAX_BATCH)  # nhiều ý tưởng
    voice: str = ""
    next_part: Literal["auto", "yes", "no"] = "auto"

    @model_validator(mode="after")
    def _clean(self):
        self.product_ids = list(dict.fromkeys(self.product_ids))
        self.reference_ids = list(dict.fromkeys(self.reference_ids))
        self.idea_ids = list(dict.fromkeys(self.idea_ids))
        topics = [strip_links(t.strip())[:120] for t in self.topics]
        self.topics = list(dict.fromkeys(t for t in topics if t))
        n = len(self.product_ids) + len(self.topics) + len(self.reference_ids) + len(self.idea_ids)
        if n == 0:
            raise ValueError("Chọn ít nhất một sản phẩm, ý tưởng, video mẫu hoặc nhập một chủ đề")
        if self.voice and self.voice not in PRESET_VOICES:
            raise ValueError("Giọng đọc không có trong danh sách giọng VieNeu")
        if n > MAX_BATCH:
            raise ValueError(f"Mỗi lần tối đa {MAX_BATCH} video")
        return self


def _batch_runs(session: Session, user: User, batch_id: str) -> list[AutoRun]:
    rows = session.exec(
        select(AutoRun)
        .where(AutoRun.user_id == user.id, AutoRun.batch_id == batch_id)
        .order_by(AutoRun.id)
    ).all()
    if not rows:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy lô video này")
    return list(rows)


def batch_out(session: Session, batch_id: str, runs: list[AutoRun]) -> dict:
    items = [run_out(session, r) for r in runs]
    count = lambda *st: sum(1 for r in runs if r.status in st)  # noqa: E731
    review = sum(
        1 for i in items if i["status"] == "done" and i["video_status"] == "pending_review"
    )
    return {
        "id": batch_id,
        "created_at": runs[0].created_at.isoformat(),
        "total": len(runs),
        "active": count(*ACTIVE),
        "done": count("done"),
        "failed": count("failed"),
        "needs_fix": count("needs_fix"),
        "cancelled": count("cancelled"),
        "ready_for_review": review,
        "progress": round(sum(i["progress"] for i in items) / len(items)),
        "runs": items,
    }


@router.post("/batches", status_code=status.HTTP_201_CREATED)
def create_batch(
    body: BatchIn, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    """Tạo nhiều video một lần. Sản phẩm chưa có ảnh thật bị bỏ qua (kèm lý do), không chặn cả lô.
    Worker chạy lần lượt từng việc nên máy CPU không bị quá tải."""
    shared = {
        "series_id": body.series_id,
        "host_id": body.host_id,
        "guest_id": body.guest_id,
        "pillar": body.pillar,
        "stock_mode": body.stock_mode,
        "length": body.length,
        "preset": body.preset,
        "voice": body.voice,
        "next_part": body.next_part,
    }
    validate_subject(session, user, AutoIn(topic="x", **shared))
    active = session.exec(
        select(AutoRun.id).where(AutoRun.user_id == user.id, AutoRun.status.in_(ACTIVE))
    ).all()
    n = len(body.product_ids) + len(body.topics) + len(body.reference_ids) + len(body.idea_ids)
    if len(active) + n > MAX_ACTIVE:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"Đang có {len(active)} video tự động chưa xong; lô này thêm {n} sẽ vượt {MAX_ACTIVE}. "
            "Đợi bớt hoặc chọn ít hơn.",
        )
    skipped: list[dict] = []
    subjects: list[AutoIn] = []
    for pid in body.product_ids:
        product = session.get(Product, pid)
        if product is None or product.user_id != user.id:
            skipped.append({"product_id": pid, "name": None, "reason": "Không tìm thấy sản phẩm"})
        elif not has_real_photo(product):
            skipped.append({"product_id": pid, "name": product.name, "reason": NO_PHOTO})
        else:
            subjects.append(AutoIn(product_id=pid, **shared))
    subjects += [AutoIn(topic=t, **shared) for t in body.topics]
    for rid in body.reference_ids:
        ref = session.get(Reference, rid)
        if ref is None or ref.user_id != user.id:
            skipped.append(
                {"reference_id": rid, "name": None, "reason": "Không tìm thấy video mẫu"}
            )
        else:
            item = AutoIn(reference_id=rid, rewrite=body.rewrite, **shared)
            item.topic = (ref.title or "Video mẫu")[:120]
            subjects.append(item)
    for iid in body.idea_ids:
        idea = session.get(Idea, iid)
        if idea is None or idea.user_id != user.id:
            skipped.append({"idea_id": iid, "name": None, "reason": "Không tìm thấy ý tưởng"})
            continue
        product = session.get(Product, idea.product_id) if idea.product_id else None
        if product is not None and not has_real_photo(product):
            skipped.append({"idea_id": iid, "name": idea.hook[:60], "reason": NO_PHOTO})
            continue
        item = AutoIn(idea_id=iid, product_id=idea.product_id, **shared)
        if product is None:
            item.topic = strip_links(idea.topic or idea.hook)[:120]
        subjects.append(item)
    if not subjects:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            {"code": "no_photo", "message": "Không có mục nào chạy được. " + NO_PHOTO},
        )
    batch_id = uuid.uuid4().hex[:12]
    runs = [new_run(session, user, s, batch_id=batch_id) for s in subjects]
    return {**batch_out(session, batch_id, runs), "skipped": skipped}


@router.get("/batches")
def list_batches(
    limit: int = 10, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> list[dict]:
    ids = session.exec(
        select(AutoRun.batch_id)
        .where(AutoRun.user_id == user.id, AutoRun.batch_id.is_not(None))
        .group_by(AutoRun.batch_id)
        .order_by(func.max(AutoRun.id).desc())
        .limit(max(1, min(limit, 50)))
    ).all()
    return [batch_out(session, b, _batch_runs(session, user, b)) for b in ids]


@router.get("/batches/{batch_id}")
def get_batch(
    batch_id: str, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    return batch_out(session, batch_id, _batch_runs(session, user, batch_id))


@router.post("/batches/{batch_id}/cancel")
def cancel_batch(
    batch_id: str, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    """Huỷ các video chưa xong (video đang dựng dở thì để dựng nốt)."""
    runs = _batch_runs(session, user, batch_id)
    kept = 0
    for r in runs:
        if r.status in ACTIVE:
            try:
                cancel_run(session, r)
            except AutoError:
                kept += 1
    out = batch_out(session, batch_id, _batch_runs(session, user, batch_id))
    return {**out, "kept_rendering": kept}


class BatchApproveIn(BaseModel):
    schedule: bool = False


@router.post("/batches/{batch_id}/approve")
def approve_batch(
    batch_id: str,
    body: BatchApproveIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    """Bạn bấm duyệt cả lô (đây là bước duyệt của người dùng). Tuỳ chọn xếp lịch vào khung giờ vàng
    còn trống — vẫn theo giới hạn Reel/ngày và khoảng cách tối thiểu; không đăng ngay."""
    from reelaff.api.brand import get_kit
    from reelaff.api.queue import _check_publishable, _policy, _taken
    from reelaff.models import Video, VideoStatus, utcnow
    from reelaff.publishing.schedule import aware

    runs = _batch_runs(session, user, batch_id)
    approved: list[int] = []
    scheduled: list[dict] = []
    skipped: list[dict] = []
    videos = [session.get(Video, r.video_id) for r in runs if r.status == "done" and r.video_id]
    for v in videos:
        if v is None or v.archived:
            continue
        if v.status == VideoStatus.PENDING_REVIEW:
            v.status = VideoStatus.APPROVED
            v.approved_at = utcnow()
            session.add(v)
            approved.append(v.id)
    session.commit()
    if body.schedule:
        policy = _policy(get_kit(session, user))
        for v in videos:
            if v is None or v.status != VideoStatus.APPROVED:
                continue
            try:
                _check_publishable(session, user, v)
            except HTTPException as e:
                skipped.append({"video_id": v.id, "title": v.title, "reason": str(e.detail)})
                continue
            slots = policy.suggest(_taken(session, user), utcnow(), count=1)
            if not slots:
                skipped.append(
                    {
                        "video_id": v.id,
                        "title": v.title,
                        "reason": "Hết khung giờ trống 30 ngày tới",
                    }
                )
                continue
            from reelaff.story import schedule_order_error

            order = schedule_order_error(session, v, slots[0])
            if order:
                skipped.append({"video_id": v.id, "title": v.title, "reason": order})
                continue
            v.scheduled_at = aware(slots[0])
            v.status = VideoStatus.SCHEDULED
            v.publish_error = None
            v.publish_attempts = 0
            v.next_attempt_at = None
            session.add(v)
            session.commit()
            scheduled.append({"video_id": v.id, "title": v.title, "at": v.scheduled_at.isoformat()})
    out = batch_out(session, batch_id, _batch_runs(session, user, batch_id))
    return {**out, "approved": approved, "scheduled": scheduled, "skipped": skipped}
