"""Tạo ảnh AI (Gemini): cảnh nền, nhân vật, ảnh bìa theo phong cách phẳng của kênh.

Ảnh lưu vào kho cảnh nền (dùng lại cho cảnh bất kỳ trong Kho tài nguyên / trình chỉnh sửa).
Mỗi ảnh ghi vào Sổ chi phí AI và tôn trọng ngân sách tháng. Không vẽ sản phẩm / thương hiệu /
người thật; cảnh sản phẩm luôn dùng ảnh thật của sản phẩm.
"""

import io
import uuid
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlmodel import Session

from reelaff.ai.images import (
    IMAGE_MODEL,
    IMAGE_TOKENS,
    IMAGE_VND,
    KINDS,
    ImageGenError,
    blocked_word,
    build_prompt,
    generate,
)
from reelaff.api.brand import get_kit
from reelaff.api.deps import AppContext, ctx, current_user, get_session, load_credentials
from reelaff.api.stock import _media_root
from reelaff.ledger import budget_state, month_key, tokens_of
from reelaff.models import AiUsage, IntegrationProvider, StockAsset, User, utcnow
from reelaff.stock.store import stock_dir

router = APIRouter(prefix="/api/images", tags=["images"])

EXT = {"image/png": "png", "image/jpeg": "jpg", "image/webp": "webp"}
STATUS = {
    "billing": status.HTTP_402_PAYMENT_REQUIRED,
    "rate_limited": status.HTTP_429_TOO_MANY_REQUESTS,
    "blocked": status.HTTP_422_UNPROCESSABLE_CONTENT,
    "empty": status.HTTP_502_BAD_GATEWAY,
    "invalid_key": status.HTTP_409_CONFLICT,
}


class GenerateIn(BaseModel):
    kind: Literal["background", "cover", "character"]
    description: str = Field(min_length=5, max_length=300)


def _record(session: Session, user: User, prompt: str, ok: bool) -> None:
    session.add(
        AiUsage(
            user_id=user.id,
            month=month_key(utcnow()),
            provider="gemini",
            feature="/api/images/generate",
            input_tokens=tokens_of(prompt),
            output_tokens=IMAGE_TOKENS if ok else 0,
            vnd=IMAGE_VND if ok else 0,
            ok=ok,
        )
    )
    session.commit()


@router.get("/options")
def options(
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    return {
        "connected": load_credentials(session, c, user, IntegrationProvider.GEMINI) is not None,
        "kinds": [{"id": k, "label": v[0], "aspect": v[1]} for k, v in KINDS.items()],
        "model": IMAGE_MODEL,
        "vnd_per_image": IMAGE_VND,
        "budget": budget_state(session, user.id),
    }


@router.post("/generate")
def generate_image(
    body: GenerateIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    desc = " ".join(body.description.split())
    if word := blocked_word(desc):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"Không vẽ “{word}”: ảnh AI không được có sản phẩm, logo, thương hiệu hay người thật. "
            "Cảnh sản phẩm luôn dùng ảnh thật của sản phẩm.",
        )
    creds = load_credentials(session, c, user, IntegrationProvider.GEMINI)
    llm = c.gemini_factory(creds.secret) if creds and c.gemini_factory else None
    if llm is None:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Cần khoá Gemini (Cài đặt → Kết nối → Gemini) để tạo ảnh."
        )
    b = budget_state(session, user.id)
    if b["hard_stop"] and b["cap_vnd"] and b["spent_vnd"] + IMAGE_VND > b["cap_vnd"]:
        raise HTTPException(
            status.HTTP_402_PAYMENT_REQUIRED,
            "Tạo ảnh này sẽ vượt ngân sách AI tháng (Cài đặt → Chi phí AI).",
        )
    kit = get_kit(session, user)
    prompt = build_prompt(body.kind, desc, kit.color or "#FAD85D", kit.friend_color or "#7CC6FE")
    try:
        img = generate(llm.client, body.kind, prompt)
    except ImageGenError as e:
        _record(session, user, prompt, ok=False)
        raise HTTPException(STATUS.get(e.code, status.HTTP_502_BAD_GATEWAY), str(e)) from None
    ext = EXT.get(img.mime, "png")
    uid = uuid.uuid4().hex[:8]
    name = f"gemini-{body.kind}-{uid}.{ext}"
    path = stock_dir(_media_root(c)) / name
    path.write_bytes(img.data)
    width = height = 0
    try:
        from PIL import Image

        with Image.open(io.BytesIO(img.data)) as im:
            width, height = im.size
    except Exception:  # noqa: BLE001 — kích thước chỉ để hiển thị
        pass
    label = KINDS[body.kind][0]
    asset = StockAsset(
        user_id=user.id,
        provider="gemini",
        external_id=uid,
        kind="image",
        file_name=name,
        width=width,
        height=height,
        author="Gemini (AI)",
        license="Ảnh AI do bạn tạo. Bật nhãn nội dung AI khi đăng TikTok/Facebook.",
        query=f"{label} AI: {desc}"[:160],
    )
    session.add(asset)
    _record(session, user, prompt, ok=True)
    session.refresh(asset)
    return {
        "asset": {
            "id": asset.id,
            "kind": body.kind,
            "title": asset.query,
            "url": f"/api/stock/files/{name}",
            "width": width,
            "height": height,
        },
        "vnd": IMAGE_VND,
        "budget": budget_state(session, user.id),
    }
