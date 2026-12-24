"""Bộ nhận diện (tên + màu vẹt) và Hồ sơ kênh (giọng văn Fanpage), lưu theo tài khoản."""

import json
import re

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, field_validator
from sqlmodel import Session, select

from reelaff.api.deps import current_user, get_session
from reelaff.ideas.persona import DEFAULT_PILLARS
from reelaff.models import BrandKit, User, utcnow
from reelaff.tts.engine import PRESET_VOICES

router = APIRouter(prefix="/api/brand", tags=["brand"])
HEX = re.compile(r"^#[0-9a-fA-F]{6}$")


class BrandIn(BaseModel):
    mascot_name: str = Field(min_length=1, max_length=40)
    color: str
    accent: str
    show_mascot: bool = True

    @field_validator("mascot_name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Vui lòng đặt tên cho linh vật")
        return v

    @field_validator("color", "accent")
    @classmethod
    def _hex(cls, v: str) -> str:
        if not HEX.match(v.strip()):
            raise ValueError("Màu phải ở dạng #RRGGBB, ví dụ #FAD85D")
        return v.strip().upper()


class ChannelIn(BaseModel):
    page_name: str = Field(min_length=1, max_length=60)
    mascot_name: str = Field(min_length=1, max_length=40)
    tone: str = Field(default="", max_length=300)
    audience: str = Field(default="", max_length=200)
    opening: str = Field(default="", max_length=80)
    closing: str = Field(default="", max_length=100)
    avoid_words: str = Field(default="", max_length=300)
    pillars: list[str] = Field(min_length=1, max_length=8)
    default_voice: str = ""
    target_seconds: int = Field(default=18, ge=15, le=45)
    # bạn diễn thứ hai trong cảnh thoại (video nội dung tự do)
    friend_name: str = Field(default="Mây", min_length=1, max_length=20)
    friend_color: str = Field(default="#7CC6FE", pattern=r"^#[0-9a-fA-F]{6}$")

    @field_validator(
        "page_name", "mascot_name", "tone", "audience", "opening", "closing", "friend_name"
    )
    @classmethod
    def _strip(cls, v: str) -> str:
        return v.strip()

    @field_validator("page_name", "mascot_name")
    @classmethod
    def _required(cls, v: str) -> str:
        if not v:
            raise ValueError("Vui lòng nhập tên")
        return v

    @field_validator("closing")
    @classmethod
    def _closing(cls, v: str) -> str:
        if v and "bình luận" not in v.lower():
            raise ValueError("Câu kết phải mời xem link ở bình luận (link chỉ để ở bình luận đầu)")
        if "http" in v.lower() or "www." in v.lower():
            raise ValueError("Không ghi link trong câu kết")
        return v

    @field_validator("pillars")
    @classmethod
    def _pillars(cls, v: list[str]) -> list[str]:
        out: list[str] = []
        for p in v:
            p = p.strip()
            if len(p) > 40:
                raise ValueError("Mỗi chủ đề tối đa 40 ký tự")
            if p and p.lower() not in [x.lower() for x in out]:
                out.append(p)
        if not out:
            raise ValueError("Cần ít nhất một chủ đề nội dung")
        return out

    @field_validator("default_voice")
    @classmethod
    def _voice(cls, v: str) -> str:
        if v and v not in PRESET_VOICES:
            raise ValueError("Chỉ dùng giọng preset VieNeu")
        return v


def get_kit(session: Session, user: User) -> BrandKit:
    kit = session.exec(select(BrandKit).where(BrandKit.user_id == user.id)).first()
    return kit or BrandKit(user_id=user.id)


def kit_out(kit: BrandKit) -> dict:
    return {
        "mascot_name": kit.mascot_name,
        "color": kit.color,
        "accent": kit.accent,
        "show_mascot": kit.show_mascot,
        "saved": kit.id is not None,
    }


def pillars_of(kit: BrandKit) -> list[str]:
    try:
        return [str(p) for p in json.loads(kit.pillars_json or "[]") if str(p).strip()] or list(
            DEFAULT_PILLARS
        )
    except ValueError:
        return list(DEFAULT_PILLARS)


def channel_out(kit: BrandKit) -> dict:
    return {
        "page_name": kit.page_name,
        "mascot_name": kit.mascot_name,
        "tone": kit.tone,
        "audience": kit.audience,
        "opening": kit.opening,
        "closing": kit.closing,
        "avoid_words": kit.avoid_words,
        "pillars": pillars_of(kit),
        "default_voice": kit.default_voice,
        "target_seconds": kit.target_seconds,
        "friend_name": kit.friend_name,
        "friend_color": kit.friend_color,
        "saved": kit.id is not None,
    }


@router.get("")
def read_brand(user: User = Depends(current_user), session: Session = Depends(get_session)):
    return kit_out(get_kit(session, user))


@router.put("")
def save_brand(
    body: BrandIn, user: User = Depends(current_user), session: Session = Depends(get_session)
):
    kit = get_kit(session, user)
    kit.mascot_name, kit.color, kit.accent = body.mascot_name, body.color, body.accent
    kit.show_mascot = body.show_mascot
    kit.updated_at = utcnow()
    session.add(kit)
    # Người dẫn mặc định (thư viện nhân vật) đổi theo Bộ nhận diện để hai nơi luôn khớp
    from reelaff.models import Character

    host = session.exec(
        select(Character).where(Character.user_id == user.id, Character.is_host == True)  # noqa: E712
    ).first()
    if host is not None:
        host.name, host.color, host.accent = body.mascot_name, body.color, body.accent
        host.updated_at = utcnow()
        session.add(host)
    session.commit()
    session.refresh(kit)
    return kit_out(kit)


@router.get("/channel")
def read_channel(user: User = Depends(current_user), session: Session = Depends(get_session)):
    return channel_out(get_kit(session, user))


@router.put("/channel")
def save_channel(
    body: ChannelIn, user: User = Depends(current_user), session: Session = Depends(get_session)
):
    kit = get_kit(session, user)
    for name in (
        "page_name",
        "mascot_name",
        "tone",
        "audience",
        "opening",
        "closing",
        "avoid_words",
        "default_voice",
        "target_seconds",
        "friend_name",
        "friend_color",
    ):
        setattr(kit, name, getattr(body, name))
    kit.pillars_json = json.dumps(body.pillars, ensure_ascii=False)
    kit.updated_at = utcnow()
    session.add(kit)
    session.commit()
    session.refresh(kit)
    return channel_out(kit)
