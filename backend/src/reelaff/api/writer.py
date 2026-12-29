"""Viết nội dung chính (mở đầu, ý chính, ví dụ, mẹo, kêu gọi, lời đọc theo cảnh, caption)."""

import logging
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, model_validator
from sqlmodel import Session

from reelaff.ai.llm import AIError
from reelaff.api.deps import AppContext, ai_client, ctx, current_user, get_session
from reelaff.api.ideas import _persona, owned_idea, owned_product
from reelaff.ideas.main_content import (
    FALLBACK_NOTE,
    LENGTHS,
    SECTIONS,
    ai_main,
    ai_rewrite,
    content_from,
    enforce,
    rules_main,
)
from reelaff.ideas.script_rules import recent_hook_types
from reelaff.models import User

log = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["writer"])

Length = Literal["short", "medium", "long"]


class WriteIn(BaseModel):
    product_id: int | None = None
    topic: str = Field(default="", max_length=160)
    idea_id: int | None = None
    notes: str = Field(default="", max_length=2000)
    length: Length = "medium"
    next_part: Literal["auto", "yes", "no"] = "auto"  # Phần sau (quy chế kịch bản)

    @model_validator(mode="after")
    def _subject(self):
        if not self.product_id and not self.topic.strip() and not self.idea_id:
            raise ValueError("Chọn sản phẩm hoặc nhập chủ đề")
        return self


class RewriteIn(WriteIn):
    content: dict
    section: Literal["hook", "points", "example", "tip", "cta", "narration", "caption"]
    index: int | None = Field(default=None, ge=0, le=9)
    variant: int = Field(default=1, ge=0, le=50)


def _subject(session: Session, user: User, body: WriteIn):
    product, topic, idea_text = None, body.topic.strip(), ""
    if body.idea_id:
        idea, product = owned_idea(session, user, body.idea_id)
        topic = topic or idea.topic
        idea_text = f"{idea.hook} — {idea.angle}".strip(" —")
    if body.product_id:
        product = owned_product(session, user, body.product_id)
    return product, topic, idea_text


def _ai_note(e: Exception) -> str:
    log.warning("AI lỗi khi viết nội dung chính: %s", e)
    detail = str(e) if isinstance(e, AIError) else "không gọi được AI"
    return f"AI lỗi: {detail[:220]} — đang dùng {FALLBACK_NOTE.split(' – ')[0].lower()}."


@router.post("/writer/main")
def write_main(
    body: WriteIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    product, topic, idea = _subject(session, user, body)
    persona = _persona(session, user)
    llm = ai_client(session, c, user)
    note = ""
    recent = recent_hook_types(session, user.id)
    if llm is not None:
        try:
            content = ai_main(
                llm,
                persona,
                product,
                topic,
                body.notes,
                body.length,
                "manual",
                idea,
                next_part=body.next_part,
            )
            content = enforce(
                content,
                llm,
                persona,
                product,
                topic,
                body.notes,
                next_part=body.next_part,
                recent_hook_types=recent,
            )
            return {**content.out(), "ai_error": ""}
        except Exception as e:  # noqa: BLE001 — AI lỗi: dùng mẫu dự phòng, báo rõ lý do
            note = _ai_note(e)
    content = rules_main(persona, product, topic, body.notes, body.length, "manual", idea)
    content = enforce(content, None, persona, product, topic, body.notes, recent_hook_types=recent)
    return {**content.out(), "ai_error": note, "has_key": llm is not None}


@router.post("/writer/rewrite")
def rewrite(
    body: RewriteIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    product, topic, idea = _subject(session, user, body)
    persona = _persona(session, user)
    try:
        current = content_from(body.content)
    except TypeError as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Nội dung không hợp lệ") from e
    if current.length not in LENGTHS:
        current.length = body.length
    llm = ai_client(session, c, user)
    if llm is not None:
        try:
            new = ai_rewrite(
                llm, persona, current, body.section, body.index, product, topic, body.notes
            )
            new = enforce(
                new, None, persona, product, topic, body.notes
            )  # chỉ kiểm, không gọi thêm
            return {**new.out(), "ai_error": ""}
        except Exception as e:  # noqa: BLE001
            note = _ai_note(e)
    else:
        note = ""
    # Không AI: lấy phương án khác của mẫu dự phòng cho đúng phần đó
    alt = rules_main(
        persona, product, topic, body.notes, current.length, "manual", idea, body.variant
    )
    if body.section in ("hook", "tip", "example", "cta", "caption"):
        setattr(current, body.section, getattr(alt, body.section))
    elif body.section == "points":
        current.points = alt.points
    else:
        current.narration = alt.narration
    current.source, current.note = "rules", FALLBACK_NOTE
    assert body.section in SECTIONS
    current = enforce(current, None, persona, product, topic, body.notes)
    return {**current.out(), "ai_error": note}
