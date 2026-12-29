"""Thư viện nhân vật, chuỗi video (series) và lựa chọn nhà cung cấp AI."""

import json
import re
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator
from sqlmodel import Session, select

from reelaff.ai.llm import PROVIDER_LABEL
from reelaff.api.brand import get_kit
from reelaff.api.deps import AppContext, ai_client, ctx, current_user, get_session, load_credentials
from reelaff.characters import (
    ACCESSORIES,
    EXPRESSIONS,
    HAIRS,
    OUTFITS,
    SPECIES,
    character_out,
    characters_of,
    draft_from_text,
    owned_character,
    owned_series,
    series_out,
    set_host,
)
from reelaff.freeform import SETTINGS
from reelaff.models import Character, IntegrationProvider, Series, User, utcnow
from reelaff.storyboard.split import strip_links
from reelaff.tts.engine import PRESET_VOICES

router = APIRouter(prefix="/api", tags=["characters"])
HEX = re.compile(r"^#[0-9a-fA-F]{6}$")


def _clean(v: str) -> str:
    return strip_links(v.strip()) if isinstance(v, str) else v


class CharacterIn(BaseModel):
    name: str = Field(min_length=1, max_length=40)
    species: str = "parrot"
    color: str = "#FAD85D"
    accent: str = "#2BB673"
    accessory: str = "none"
    expression: str = "happy"
    personality: str = Field(default="", max_length=300)
    catchphrase: str = Field(default="", max_length=80)
    voice: str = ""
    outfit: str = "none"
    outfit_color: str = "#3A86FF"
    hair: str = "none"

    @field_validator("hair")
    @classmethod
    def _hair(cls, v: str) -> str:
        if v not in HAIRS:
            raise ValueError("Kiểu tóc không có trong danh sách")
        return v

    @field_validator("outfit")
    @classmethod
    def _outfit(cls, v: str) -> str:
        if v not in OUTFITS:
            raise ValueError("Trang phục không có trong danh sách")
        return v

    @field_validator("name", "personality", "catchphrase")
    @classmethod
    def _text(cls, v: str) -> str:
        return _clean(v)

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        if not v:
            raise ValueError("Vui lòng đặt tên nhân vật")
        return v

    @field_validator("species")
    @classmethod
    def _species(cls, v: str) -> str:
        if v not in SPECIES:
            raise ValueError("Loài không có trong danh sách")
        return v

    @field_validator("accessory")
    @classmethod
    def _acc(cls, v: str) -> str:
        if v not in ACCESSORIES:
            raise ValueError("Phụ kiện không có trong danh sách")
        return v

    @field_validator("expression")
    @classmethod
    def _expr(cls, v: str) -> str:
        if v not in EXPRESSIONS:
            raise ValueError("Biểu cảm không có trong danh sách")
        return v

    @field_validator("color", "accent", "outfit_color")
    @classmethod
    def _hex(cls, v: str) -> str:
        if not HEX.match(v.strip()):
            raise ValueError("Màu phải ở dạng #RRGGBB")
        return v.strip().upper()

    @field_validator("voice")
    @classmethod
    def _voice(cls, v: str) -> str:
        if v and v not in PRESET_VOICES:
            raise ValueError("Chỉ dùng giọng preset VieNeu (không nhân bản giọng người thật)")
        return v


def _options() -> dict:
    return {
        "species": [{"id": k, "label": v[0]} for k, v in SPECIES.items()],
        "accessories": [{"id": k, "label": v} for k, v in ACCESSORIES.items()],
        "outfits": [{"id": k, "label": v} for k, v in OUTFITS.items()],
        "hairs": [{"id": k, "label": v} for k, v in HAIRS.items()],
        "expressions": [{"id": k, "label": v} for k, v in EXPRESSIONS.items()],
        "voices": list(PRESET_VOICES),
        "settings": [{"id": k, "label": v} for k, v in SETTINGS.items()],
    }


def _owned(session: Session, user: User, cid: int) -> Character:
    ch = owned_character(session, user, cid)
    if ch is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy nhân vật")
    return ch


@router.get("/characters")
def list_characters(
    user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    return {"characters": [character_out(c) for c in characters_of(session, user)], **_options()}


@router.post("/characters", status_code=status.HTTP_201_CREATED)
def create_character(
    body: CharacterIn, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    if len(characters_of(session, user)) >= 30:
        raise HTTPException(status.HTTP_409_CONFLICT, "Tối đa 30 nhân vật")
    ch = Character(user_id=user.id, **body.model_dump())
    session.add(ch)
    session.commit()
    session.refresh(ch)
    return character_out(ch)


class GenerateIn(BaseModel):
    description: str = Field(min_length=4, max_length=400)


class CharacterDraft(BaseModel):
    name: str = Field(max_length=40)
    species: str
    color: str
    accent: str
    accessory: str = "none"
    expression: str = "happy"
    outfit: str = "none"
    outfit_color: str = "#3A86FF"
    personality: str = Field(default="", max_length=300)
    catchphrase: str = Field(default="", max_length=80)
    voice: str = ""


def _safe_draft(raw: dict, fallback: dict) -> dict:
    """Giữ những gì hợp lệ trong bản AI, phần sai lấy theo bản đọc từ khoá."""
    out = dict(fallback)
    for k, v in raw.items():
        try:
            CharacterIn.model_validate({**out, k: v})
        except ValueError:
            continue
        out[k] = v
    return CharacterIn.model_validate(out).model_dump()


@router.post("/characters/generate")
def generate_character(
    body: GenerateIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    """“Tạo nhân vật mới” từ mô tả ngắn -> bản nháp (chưa lưu). Chỉ dùng rig có sẵn."""
    from reelaff.ai.llm import AIError

    fallback = draft_from_text(body.description)
    llm = ai_client(session, c, user)
    if llm is None:
        return {"draft": CharacterIn.model_validate(fallback).model_dump(), "source": "rules"}
    system = (
        "Bạn thiết kế nhân vật hoạt hình cho video ngắn tiếng Việt, CHỈ chọn từ các lựa chọn sau. "
        f"species: {', '.join(SPECIES)}. accessory: {', '.join(ACCESSORIES)}. "
        f"expression: {', '.join(EXPRESSIONS)}. outfit: {', '.join(OUTFITS)}. "
        f"voice: một trong [{', '.join(PRESET_VOICES)}] hoặc để trống. "
        "Màu dạng #RRGGBB, phối màu dễ nhìn. name ngắn (≤ 20 ký tự), tiếng Việt, không dùng tên "
        "nhân vật/thương hiệu có sẵn hay người thật. "
        "personality ≤ 200 ký tự: tính cách + cách nói. "
        "catchphrase ≤ 60 ký tự, không link, không hứa hẹn."
    )
    try:
        out = llm.parse(system, f"Mô tả: {body.description}", CharacterDraft, effort="low")
    except AIError:
        return {"draft": CharacterIn.model_validate(fallback).model_dump(), "source": "rules"}
    return {"draft": _safe_draft(out.model_dump(), fallback), "source": llm.provider}


@router.put("/characters/{cid}")
def update_character(
    cid: int,
    body: CharacterIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    ch = _owned(session, user, cid)
    for k, v in body.model_dump().items():
        setattr(ch, k, v)
    ch.updated_at = utcnow()
    session.add(ch)
    if ch.is_host:  # giữ Bộ nhận diện cũ khớp với người dẫn mặc định
        kit = get_kit(session, user)
        if kit.id is not None:
            kit.mascot_name, kit.color, kit.accent = ch.name, ch.color, ch.accent
            session.add(kit)
    session.commit()
    session.refresh(ch)
    return character_out(ch)


@router.post("/characters/{cid}/host")
def make_host(
    cid: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    ch = _owned(session, user, cid)
    if ch.archived:
        raise HTTPException(status.HTTP_409_CONFLICT, "Nhân vật đã lưu trữ")
    set_host(session, user, ch)
    return {"characters": [character_out(c) for c in characters_of(session, user)]}


@router.delete("/characters/{cid}")
def archive_character(
    cid: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    """Lưu trữ (không xoá): video cũ vẫn giữ đúng hình nhân vật đã dùng."""
    ch = _owned(session, user, cid)
    if ch.is_host:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Đây là người dẫn mặc định. Chọn người dẫn khác trước."
        )
    ch.archived = True
    session.add(ch)
    session.commit()
    return {"characters": [character_out(c) for c in characters_of(session, user)]}


# ---------- Chuỗi ----------


class SeriesIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    description: str = Field(default="", max_length=300)
    host_id: int
    guest_id: int | None = None
    guest_rotation: list[int] = Field(default_factory=list, max_length=6)
    setting: str = "studio"
    intro: str = Field(default="", max_length=80)
    outro: str = Field(default="", max_length=100)
    pillar: str = Field(default="", max_length=40)
    stock_mode: Literal["off", "auto", "pixabay", "pexels"] = "auto"

    @field_validator("name", "description", "intro", "outro", "pillar")
    @classmethod
    def _text(cls, v: str) -> str:
        return _clean(v)

    @field_validator("setting")
    @classmethod
    def _setting(cls, v: str) -> str:
        if v not in SETTINGS:
            raise ValueError("Bối cảnh không có trong danh sách")
        return v


def _check_cast(session: Session, user: User, body: SeriesIn) -> None:
    if owned_character(session, user, body.host_id) is None:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Chọn người dẫn")
    if body.guest_id is not None:
        if owned_character(session, user, body.guest_id) is None:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Bạn diễn không hợp lệ")
        if body.guest_id == body.host_id:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT, "Bạn diễn phải khác người dẫn"
            )
    for cid in body.guest_rotation:
        if owned_character(session, user, cid) is None or cid == body.host_id:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT,
                "Danh sách luân phiên chỉ gồm nhân vật của bạn và khác người dẫn",
            )


def _series_fields(body: SeriesIn) -> dict:
    data = body.model_dump(exclude={"guest_rotation"})
    data["guest_rotation_json"] = json.dumps(list(dict.fromkeys(body.guest_rotation)))
    return data


@router.get("/series")
def list_series(user: User = Depends(current_user), session: Session = Depends(get_session)):
    rows = session.exec(
        select(Series).where(Series.user_id == user.id, Series.archived == False)  # noqa: E712
    ).all()
    return [series_out(session, s) for s in rows]


@router.post("/series", status_code=status.HTTP_201_CREATED)
def create_series(
    body: SeriesIn, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    _check_cast(session, user, body)
    s = Series(user_id=user.id, **_series_fields(body))
    session.add(s)
    session.commit()
    session.refresh(s)
    return series_out(session, s)


@router.put("/series/{sid}")
def update_series(
    sid: int,
    body: SeriesIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    s = owned_series(session, user, sid)
    if s is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy chuỗi")
    _check_cast(session, user, body)
    for k, v in _series_fields(body).items():
        setattr(s, k, v)
    session.add(s)
    session.commit()
    session.refresh(s)
    return series_out(session, s)


@router.delete("/series/{sid}", status_code=status.HTTP_204_NO_CONTENT)
def archive_series(
    sid: int, user: User = Depends(current_user), session: Session = Depends(get_session)
):
    s = owned_series(session, user, sid)
    if s is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy chuỗi")
    s.archived = True
    session.add(s)
    session.commit()


# ---------- Nhà cung cấp AI ----------


class AiSettingsIn(BaseModel):
    provider: str

    @field_validator("provider")
    @classmethod
    def _p(cls, v: str) -> str:
        if v not in ("auto", "gemini", "claude"):
            raise ValueError("Chọn Tự động, Gemini hoặc Claude")
        return v


def _ai_state(session: Session, c: AppContext, user: User) -> dict:
    kit = get_kit(session, user)
    connected = {
        "gemini": load_credentials(session, c, user, IntegrationProvider.GEMINI) is not None,
        "claude": load_credentials(session, c, user, IntegrationProvider.ANTHROPIC) is not None,
    }
    llm = ai_client(session, c, user)
    active = llm.provider if llm is not None else None
    return {
        "provider": kit.ai_provider or "auto",
        "active": active,
        "active_label": PROVIDER_LABEL.get(active, "Mẫu có sẵn (chưa dùng AI)")
        if active
        else ("Mẫu có sẵn (chưa dùng AI)"),
        "connected": connected,
    }


@router.get("/ai/settings")
def ai_settings(
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    return _ai_state(session, c, user)


@router.put("/ai/settings")
def save_ai_settings(
    body: AiSettingsIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    kit = get_kit(session, user)
    kit.ai_provider = body.provider
    kit.updated_at = utcnow()
    session.add(kit)
    session.commit()
    return _ai_state(session, c, user)
