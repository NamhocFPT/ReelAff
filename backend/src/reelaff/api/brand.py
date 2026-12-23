"""Bộ nhận diện: tên + màu linh vật vẹt, lưu theo tài khoản, dùng cho mọi video."""

import re

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field, field_validator
from sqlmodel import Session, select

from reelaff.api.deps import current_user, get_session
from reelaff.models import BrandKit, User, utcnow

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
    session.commit()
    session.refresh(kit)
    return kit_out(kit)
