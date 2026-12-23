"""Vẹt lên ý tưởng: ý tưởng + kịch bản theo hồ sơ kênh, và nháp bài đăng cho từng video.

Có khoá Claude -> Claude viết; chưa có (hoặc Claude lỗi) -> "Mẫu có sẵn (chưa dùng AI)".
Mỗi sản phẩm không lặp lại cùng một chủ đề trong 14 ngày.
"""

import json
import logging
from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from reelaff.api.brand import get_kit
from reelaff.api.deps import AppContext, claude_client, ctx, current_user, get_session
from reelaff.api.stock import _CREDIT_BLOCK, CREDIT_PREFIX
from reelaff.api.storyboard import owned_video
from reelaff.ideas.content import find_slots
from reelaff.ideas.ideator import IdeationError
from reelaff.ideas.persona import Persona, persona_of
from reelaff.ideas.templates import (
    IdeaDraft,
    ScriptVariant,
    fallback_ideas,
    fallback_scripts,
    idea_for,
)
from reelaff.models import Idea, Product, User, utcnow
from reelaff.storyboard.split import DISCLOSURE

router = APIRouter(prefix="/api", tags=["ideas"])
log = logging.getLogger("reelaff.ideas")
REPEAT_DAYS = 14
RULES_LABEL = "Mẫu có sẵn (chưa dùng AI)"
IdeaStatus = Literal["new", "used", "skipped"]


class IdeasIn(BaseModel):
    count: int = Field(default=5, ge=3, le=5)


class StatusIn(BaseModel):
    status: IdeaStatus


class SuggestIn(BaseModel):
    pillar: str = Field(min_length=1, max_length=40)


def owned_product(session: Session, user: User, product_id: int) -> Product:
    product = session.get(Product, product_id)
    if product is None or product.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy sản phẩm đã lưu")
    return product


def owned_idea(session: Session, user: User, idea_id: int) -> tuple[Idea, Product]:
    idea = session.get(Idea, idea_id)
    product = session.get(Product, idea.product_id) if idea else None
    if idea is None or product is None or product.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy ý tưởng")
    return idea, product


def idea_out(i: Idea, product_name: str = "") -> dict:
    return {
        "id": i.id,
        "product_id": i.product_id,
        "product_name": product_name,
        "pillar": i.pillar,
        "hook": i.hook,
        "angle": i.angle,
        "why": i.why,
        "templates": json.loads(i.templates_json or "[]"),
        "slots": json.loads(i.slots_json or "[]"),
        "lines": json.loads(i.script_json or "[]"),
        "caption": i.caption,
        "status": i.status,
        "source": i.source,
        "created_at": i.created_at,
    }


def draft_of(i: Idea) -> IdeaDraft:
    return IdeaDraft(
        i.pillar,
        i.hook,
        i.angle,
        i.why,
        json.loads(i.templates_json or "[]"),
        json.loads(i.slots_json or "[]"),
    )


def variant_out(v: ScriptVariant) -> dict:
    return {
        "title": v.title,
        "lines": v.lines,
        "script": v.script,
        "caption": v.caption,
        "hashtags": v.hashtags,
        "slots": find_slots(v.script),
    }


def recent_pillars(session: Session, product_id: int) -> list[str]:
    since = utcnow() - timedelta(days=REPEAT_DAYS)
    rows = session.exec(
        select(Idea).where(
            Idea.product_id == product_id, Idea.status != "skipped", Idea.pillar != ""
        )
    ).all()
    out: list[str] = []
    for r in rows:
        created = r.created_at if r.created_at.tzinfo else r.created_at.replace(tzinfo=since.tzinfo)
        if created >= since and r.pillar not in out:
            out.append(r.pillar)
    return out


def _ideator(session: Session, c: AppContext, user: User):
    return c.ideator_factory(claude_client(session, c, user)) if c.ideator_factory else None


def _ai_failed(e: Exception) -> str:
    log.warning("Claude lỗi, dùng mẫu có sẵn: %s", e)
    detail = str(e) if isinstance(e, IdeationError) else "không gọi được Claude"
    return f"{detail[:200]}. Đang dùng {RULES_LABEL.lower()}."


def _persona(session: Session, user: User) -> Persona:
    return persona_of(get_kit(session, user))


@router.get("/ideas")
def list_ideas(
    product_id: int | None = None,
    status_: IdeaStatus | None = Query(default=None, alias="status"),
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> list[dict]:
    rows = session.exec(select(Product).where(Product.user_id == user.id)).all()
    names = {p.id: p.name for p in rows}
    stmt = select(Idea).where(Idea.product_id.in_(list(names) or [-1]))
    if product_id is not None:
        stmt = stmt.where(Idea.product_id == product_id)
    if status_ is not None:
        stmt = stmt.where(Idea.status == status_)
    return [
        idea_out(i, names.get(i.product_id, ""))
        for i in session.exec(stmt.order_by(Idea.id.desc()))
    ]


@router.post("/products/{product_id}/ideas", status_code=status.HTTP_201_CREATED)
def generate_ideas(
    product_id: int,
    body: IdeasIn | None = None,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    body = body or IdeasIn()
    product = owned_product(session, user, product_id)
    persona = _persona(session, user)
    recent = recent_pillars(session, product.id)
    pillars = [p for p in persona.pillars if p not in recent][: body.count]
    if not pillars:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"Sản phẩm này đã có ý tưởng cho mọi chủ đề trong {REPEAT_DAYS} ngày qua. "
            "Dùng lại ý tưởng cũ, bấm “Bỏ qua” ý tưởng không hợp, hoặc thêm chủ đề mới "
            "trong Cài đặt → Hồ sơ kênh.",
        )
    ideator, source, ai_error = _ideator(session, c, user), "rules", None
    drafts: list[IdeaDraft] = []
    if ideator is not None:
        try:
            drafts, source = ideator.ideas(product, persona, pillars), "claude"
        except Exception as e:  # noqa: BLE001 — Claude lỗi thì vẫn có mẫu để dùng
            ai_error = _ai_failed(e)
    if not drafts:
        drafts = fallback_ideas(product, persona, pillars)
    saved = []
    for d in drafts:
        idea = Idea(
            product_id=product.id,
            pillar=d.pillar,
            hook=d.hook,
            angle=d.angle,
            why=d.why,
            templates_json=json.dumps(d.templates),
            slots_json=json.dumps(d.slots, ensure_ascii=False),
            script_json="[]",
            source=source,
        )
        session.add(idea)
        saved.append(idea)
    session.commit()
    for i in saved:
        session.refresh(i)
    return {
        "ideas": [idea_out(i, product.name) for i in saved],
        "source": source,
        "source_label": RULES_LABEL if source == "rules" else "Claude",
        "ai_error": ai_error,
        "skipped_pillars": recent,
    }


@router.patch("/ideas/{idea_id}")
def set_status(
    idea_id: int,
    body: StatusIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    idea, product = owned_idea(session, user, idea_id)
    idea.status = body.status
    session.add(idea)
    session.commit()
    session.refresh(idea)
    return idea_out(idea, product.name)


def _scripts(session, c, user, product, persona: Persona, claude_idea, rules_idea) -> dict:
    ideator, source, ai_error = _ideator(session, c, user), "rules", None
    variants: list[ScriptVariant] = []
    if ideator is not None:
        try:
            variants, source = ideator.scripts(product, persona, claude_idea), "claude"
        except Exception as e:  # noqa: BLE001
            ai_error = _ai_failed(e)
    if not variants:
        variants = fallback_scripts(rules_idea, product, persona)
    return {
        "variants": [variant_out(v) for v in variants],
        "source": source,
        "source_label": RULES_LABEL if source == "rules" else "Claude",
        "ai_error": ai_error,
    }


@router.post("/ideas/{idea_id}/scripts")
def write_scripts(
    idea_id: int,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    idea, product = owned_idea(session, user, idea_id)
    draft = draft_of(idea)
    out = _scripts(session, c, user, product, _persona(session, user), draft, draft)
    out["idea_id"] = idea.id
    return out


@router.post("/products/{product_id}/script-suggestions")
def suggest_scripts(
    product_id: int,
    body: SuggestIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    product = owned_product(session, user, product_id)
    persona = _persona(session, user)
    pillar = body.pillar.strip()
    return _scripts(
        session,
        c,
        user,
        product,
        persona,
        IdeaDraft(pillar, "", "", ""),
        idea_for(pillar, product, persona),
    )


@router.get("/videos/{video_id}/post-draft")
def post_draft(
    video_id: int,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    """Nháp bài đăng theo giọng kênh: caption (không link) + bình luận đầu tiên (có link)."""
    video, product = owned_video(session, user, video_id)
    persona = _persona(session, user)
    raw = video.caption or ""
    credit = _CREDIT_BLOCK.search(raw)
    body = _CREDIT_BLOCK.sub("", raw).strip()
    if not body:
        body = f"{persona.opening} {persona.mascot_name} review nhanh {product.name} 👇".strip()
    link = product.aff_link
    first_comment = (
        f"👉 Link sản phẩm: {link}" if link else "👉 Link sản phẩm: [DÁN LINK TIẾP THỊ LIÊN KẾT]"
    )
    parts = [body]
    if credit:
        parts.append(credit.group(0).strip())
    parts.append(DISCLOSURE)
    return {
        "caption": "\n\n".join(parts),
        "first_comment": f"{first_comment}\n{DISCLOSURE}",
        "has_link": bool(link),
        "credits": credit.group(0).strip().removeprefix(CREDIT_PREFIX) if credit else "",
        "disclosure": DISCLOSURE,
        "page_name": persona.page_name,
    }
