"""Phiếu sản xuất: một chỗ lưu mọi lựa chọn của luồng Tạo video (nguồn, mẫu, chế độ viết,
phong cách, người dẫn / chuỗi, độ dài, cách làm, số lượng). Lối vào nào cũng chỉ điền sẵn phiếu."""

from __future__ import annotations

import json
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from reelaff.api.deps import current_user, get_session
from reelaff.models import Brief, User, utcnow

router = APIRouter(prefix="/api/brief", tags=["brief"])


class BriefIn(BaseModel):
    source: Literal["product", "topic", "idea", "reference", "draft", "story"] | None = None
    mode: Literal["manual", "auto"] = "manual"
    count: Literal["one", "batch"] = "one"
    style: Literal["auto", "default", "stickman"] = "auto"
    ref: int | None = None
    refs: list[int] = Field(default_factory=list, max_length=20)
    rewrite: Literal["close", "balanced", "creative"] = "close"
    product: int | None = None
    topic: str = Field(default="", max_length=160)
    host: int | None = None
    series: int | None = None
    length: Literal["short", "medium", "long"] = "medium"
    idea: int | None = None  # ý tưởng đã lưu (1 video)
    ideas: list[int] = Field(default_factory=list, max_length=20)  # nhiều ý tưởng (hàng loạt)
    voice: str = Field(default="", max_length=40)  # "" = giọng của người dẫn


def get_brief(session: Session, user: User) -> dict:
    row = session.exec(select(Brief).where(Brief.user_id == user.id)).first()
    try:
        data = json.loads(row.data_json) if row else {}
    except ValueError:
        data = {}
    return BriefIn(**{k: v for k, v in data.items() if k in BriefIn.model_fields}).model_dump()


@router.get("")
def read_brief(user: User = Depends(current_user), session: Session = Depends(get_session)) -> dict:
    return get_brief(session, user)


@router.put("")
def save_brief(
    body: BriefIn, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    row = session.exec(select(Brief).where(Brief.user_id == user.id)).first() or Brief(
        user_id=user.id
    )
    row.data_json = json.dumps(body.model_dump(), ensure_ascii=False)
    row.updated_at = utcnow()
    session.add(row)
    session.commit()
    return body.model_dump()


@router.get("/suggestions")
def suggestions(
    user: User = Depends(current_user), session: Session = Depends(get_session)
) -> list[dict]:
    """Khép vòng: video đã đăng có kết quả tốt -> gợi ý "làm thêm kiểu này" ở bước Nguồn.
    Xếp theo hoa hồng thật của Reel (Shopee, Sub ID r<id>), chưa có số liệu thì theo mới nhất."""
    from reelaff.models import ConversionKind, Video, VideoStatus
    from reelaff.reports.service import conversions, is_counted

    commission: dict[str, float] = {}
    orders: dict[str, int] = {}
    for r in conversions(session, user.id, ConversionKind.PROVISIONAL):
        if r.sub_id2 and is_counted(r):
            commission[r.sub_id2] = commission.get(r.sub_id2, 0) + r.commission
            orders[r.sub_id2] = orders.get(r.sub_id2, 0) + 1
    vids = session.exec(
        select(Video).where(Video.user_id == user.id, Video.status == VideoStatus.PUBLISHED)
    ).all()
    vids = sorted(
        vids,
        key=lambda v: (commission.get(f"r{v.id}", 0), v.published_at or v.created_at),
        reverse=True,
    )[:4]
    out = []
    for v in vids:
        key = f"r{v.id}"
        why = (
            f"{orders[key]} đơn · {round(commission[key]):,}đ hoa hồng".replace(",", ".")
            if key in commission
            else "đã đăng gần đây"
        )
        style = "stickman" if v.look in ("whiteboard", "mono") else "default"
        out.append(
            {
                "video_id": v.id,
                "title": v.title,
                "why": why,
                "brief": {
                    "source": "product" if v.product_id else "topic",
                    "product": v.product_id,
                    "topic": "" if v.product_id else (v.title or "")[:160],
                    "style": style,
                    "host": v.host_id,
                    "series": v.series_id,
                },
            }
        )
    return out
