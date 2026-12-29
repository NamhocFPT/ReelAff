"""Vẹt lên ý tưởng: ý tưởng + kịch bản theo hồ sơ kênh, và nháp bài đăng cho từng video.

Có khoá AI (Gemini hoặc Claude) -> AI viết; chưa có (hoặc AI lỗi) -> "Mẫu có sẵn (chưa dùng AI)".
Mỗi sản phẩm không lặp lại cùng một chủ đề trong 14 ngày.
"""

import json
import logging
from datetime import timedelta
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from reelaff.ai.llm import PROVIDER_LABEL, AIError
from reelaff.api.brand import get_kit
from reelaff.api.deps import AppContext, claude_client, ctx, current_user, get_session
from reelaff.api.stock import _CREDIT_BLOCK, CREDIT_PREFIX
from reelaff.api.storyboard import owned_video
from reelaff.freeform import FREE_PILLARS, SETTINGS, has_affiliate, soft_cta
from reelaff.ideas.content import SLOT as SLOT_RE
from reelaff.ideas.content import find_slots
from reelaff.ideas.persona import Persona, persona_of
from reelaff.ideas.templates import (
    IdeaDraft,
    ScriptVariant,
    fallback_ideas,
    fallback_scripts,
    idea_for,
)
from reelaff.ideas.topics import (
    claude_topic_ideas,
    claude_topic_scripts,
    fallback_topic_ideas,
    fallback_topic_scripts,
    topic_idea_for,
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


class TopicIdeasIn(BaseModel):
    topic: str = Field(default="", max_length=120)
    count: int = Field(default=5, ge=3, le=5)
    use_friend: bool = False


class TopicSuggestIn(BaseModel):
    topic: str = Field(default="", max_length=120)
    title: str = Field(default="", max_length=120)
    pillar: str = Field(min_length=1, max_length=40)
    use_friend: bool = False


class ScriptsIn(BaseModel):
    use_friend: bool = False


def owned_product(session: Session, user: User, product_id: int) -> Product:
    product = session.get(Product, product_id)
    if product is None or product.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy sản phẩm đã lưu")
    return product


def owned_idea(session: Session, user: User, idea_id: int) -> tuple[Idea, Product | None]:
    """Ý tưởng sản phẩm (qua chủ sản phẩm) hoặc ý tưởng tự do (qua user_id)."""
    idea = session.get(Idea, idea_id)
    product = session.get(Product, idea.product_id) if idea and idea.product_id else None
    owner = product.user_id if product else (idea.user_id if idea else None)
    if idea is None or owner != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy ý tưởng")
    return idea, product


def idea_out(i: Idea, product_name: str = "") -> dict:
    return {
        "id": i.id,
        "product_id": i.product_id,
        "product_name": product_name,
        "topic": i.topic,
        "kind": "product" if i.product_id else "free",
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


def rated(out: dict, persona: Persona, product=None, topic: str = "") -> dict:
    """Gắn kết quả kiểm quy chế kịch bản (bằng code, không gọi AI) vào một phương án."""
    from reelaff.ideas.ideator import product_facts
    from reelaff.ideas.script_rules import check
    from reelaff.storyboard.acting import is_serious

    lines = [x for x in out["lines"] if x and not SLOT_RE.search(x)]
    v = check(
        lines,
        topic=topic or (product.name if product is not None else ""),
        source=product_facts(product) if product is not None else "",
        names=(persona.mascot_name,),
        greetings=(persona.opening,) if persona.opening else (),
        serious=is_serious(f"{topic} {' '.join(lines)}"),
    )
    return {**out, "rules": v.out()}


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


def label_of(source: str) -> str:
    return RULES_LABEL if source == "rules" else PROVIDER_LABEL.get(source, source.title())


def _ideator(session: Session, c: AppContext, user: User):
    return c.ideator_factory(claude_client(session, c, user)) if c.ideator_factory else None


def _ai_failed(e: Exception) -> str:
    log.warning("AI lỗi, dùng mẫu có sẵn: %s", e)
    detail = str(e) if isinstance(e, AIError) else "không gọi được AI"
    return f"{detail[:200]}. Đang dùng {RULES_LABEL.lower()}."


def _persona(session: Session, user: User) -> Persona:
    return persona_of(get_kit(session, user))


@router.get("/ideas")
def list_ideas(
    product_id: int | None = None,
    status_: IdeaStatus | None = Query(default=None, alias="status"),
    kind: Literal["product", "free"] | None = None,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> list[dict]:
    rows = session.exec(select(Product).where(Product.user_id == user.id)).all()
    names = {p.id: p.name for p in rows}
    mine_free = (Idea.product_id.is_(None)) & (Idea.user_id == user.id)
    if kind == "free":
        stmt = select(Idea).where(mine_free)
    elif kind == "product":
        stmt = select(Idea).where(Idea.product_id.in_(list(names) or [-1]))
    else:
        stmt = select(Idea).where(Idea.product_id.in_(list(names) or [-1]) | mine_free)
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
            drafts, source = ideator.ideas(product, persona, pillars), ideator.provider
        except Exception as e:  # noqa: BLE001 — Claude lỗi thì vẫn có mẫu để dùng
            ai_error = _ai_failed(e)
    if not drafts:
        drafts = fallback_ideas(product, persona, pillars)
    saved = []
    for d in drafts:
        idea = Idea(
            product_id=product.id,
            user_id=user.id,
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
        "source_label": label_of(source),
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
    return idea_out(idea, product.name if product else "")


def _scripts(session, c, user, product, persona: Persona, claude_idea, rules_idea) -> dict:
    ideator, source, ai_error = _ideator(session, c, user), "rules", None
    variants: list[ScriptVariant] = []
    if ideator is not None:
        try:
            variants, source = ideator.scripts(product, persona, claude_idea), ideator.provider
        except Exception as e:  # noqa: BLE001
            ai_error = _ai_failed(e)
    if not variants:
        variants = fallback_scripts(rules_idea, product, persona)
    return {
        "variants": [rated(variant_out(v), persona, product=product) for v in variants],
        "source": source,
        "source_label": label_of(source),
        "ai_error": ai_error,
    }


@router.post("/ideas/{idea_id}/scripts")
def write_scripts(
    idea_id: int,
    body: ScriptsIn | None = None,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    idea, product = owned_idea(session, user, idea_id)
    draft = draft_of(idea)
    if product is None:  # ý tưởng nội dung tự do
        out = _topic_scripts(session, c, user, idea.topic, draft, (body or ScriptsIn()).use_friend)
    else:
        out = _scripts(session, c, user, product, _persona(session, user), draft, draft)
    out["idea_id"] = idea.id
    return out


# ---------- Nội dung tự do (không cần sản phẩm) ----------


def _friend(session: Session, user: User, use_friend: bool) -> str:
    return (get_kit(session, user).friend_name or "Mây") if use_friend else ""


def _topic_scripts(
    session,
    c,
    user,
    topic: str,
    idea: IdeaDraft,
    use_friend: bool,
    fallback_idea: IdeaDraft | None = None,
) -> dict:
    persona = _persona(session, user)
    friend = _friend(session, user, use_friend)
    ideator, source, ai_error = _ideator(session, c, user), "rules", None
    variants: list[ScriptVariant] = []
    if ideator is not None:
        try:
            variants = claude_topic_scripts(ideator, topic, persona, idea, friend)
            source = ideator.provider
        except Exception as e:  # noqa: BLE001
            ai_error = _ai_failed(e)
    if not variants:
        variants = fallback_topic_scripts(fallback_idea or idea, topic, persona, friend)
    return {
        "variants": [rated(variant_out(v), persona, topic=topic) for v in variants],
        "source": source,
        "source_label": label_of(source),
        "ai_error": ai_error,
    }


@router.get("/freeform/options")
def freeform_options(
    user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    kit = get_kit(session, user)
    return {
        "settings": [{"id": k, "label": v} for k, v in SETTINGS.items()],
        "pillars": list(FREE_PILLARS),
        "friend": {"name": kit.friend_name, "color": kit.friend_color},
        "mascot": {"name": kit.mascot_name, "color": kit.color, "accent": kit.accent},
        "soft_cta": soft_cta(kit.page_name),
    }


@router.post("/topics/ideas", status_code=status.HTTP_201_CREATED)
def generate_topic_ideas(
    body: TopicIdeasIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    persona = _persona(session, user)
    pillars = list(FREE_PILLARS)[: body.count]
    friend = _friend(session, user, body.use_friend)
    ideator, source, ai_error = _ideator(session, c, user), "rules", None
    drafts: list[IdeaDraft] = []
    if ideator is not None:
        try:
            drafts = claude_topic_ideas(ideator, body.topic, persona, pillars, friend)
            source = ideator.provider
        except Exception as e:  # noqa: BLE001
            ai_error = _ai_failed(e)
    if not drafts:
        drafts = fallback_topic_ideas(body.topic, pillars)
    saved = []
    for d in drafts:
        idea = Idea(
            product_id=None,
            user_id=user.id,
            topic=body.topic.strip(),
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
        "ideas": [idea_out(i) for i in saved],
        "source": source,
        "source_label": label_of(source),
        "ai_error": ai_error,
        "skipped_pillars": [],
    }


@router.post("/topics/script-suggestions")
def suggest_topic_scripts(
    body: TopicSuggestIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    subject = (body.topic or body.title).strip()
    pillar = body.pillar.strip()
    return _topic_scripts(
        session,
        c,
        user,
        subject,
        IdeaDraft(pillar, "", "", ""),
        body.use_friend,
        fallback_idea=topic_idea_for(pillar, subject),
    )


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
    """Nháp bài đăng theo giọng kênh: caption (không link) + bình luận đầu tiên (có link).
    Nếu bạn đã sửa caption ở Hàng đợi đăng thì trả caption đã sửa (`edited`)."""
    video, product = owned_video(session, user, video_id)
    draft = compose_post(session, user, video, product)
    draft["draft_caption"] = draft["caption"]
    draft["edited"] = bool(video.post_caption)
    if video.post_caption:
        draft["caption"] = video.post_caption
    return draft


def compose_post(session: Session, user: User, video, product) -> dict:
    """Caption + bình luận đầu tiên tự soạn từ hồ sơ kênh."""
    persona = _persona(session, user)
    raw = video.caption or ""
    credit = _CREDIT_BLOCK.search(raw)
    body = _CREDIT_BLOCK.sub("", raw).strip()
    if not has_affiliate(video, product):
        # Nội dung tự do: không công khai tiếp thị, không bình luận chứa link
        if not body:
            body = f"{persona.opening} {video.topic or video.title} 👇".strip()
        parts = [body, soft_cta(persona.page_name)]
        if credit:
            parts.append(credit.group(0).strip())
        return {
            "caption": "\n\n".join(parts),
            "first_comment": "",
            "has_link": False,
            "affiliate": False,
            "credits": credit.group(0).strip().removeprefix(CREDIT_PREFIX) if credit else "",
            "disclosure": "",
            "page_name": persona.page_name,
        }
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
        "affiliate": True,
        "credits": credit.group(0).strip().removeprefix(CREDIT_PREFIX) if credit else "",
        "disclosure": DISCLOSURE,
        "page_name": persona.page_name,
    }
