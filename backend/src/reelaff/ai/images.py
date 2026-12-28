"""Tạo ảnh bằng Gemini (cảnh nền, nhân vật, ảnh bìa) theo phong cách phẳng của kênh.

- Lời nhắc do máy chủ dựng (khung phong cách cố định + mô tả ngắn của người dùng): ảnh đồng bộ.
- Không bao giờ vẽ sản phẩm, logo, thương hiệu hay người thật: cảnh sản phẩm luôn dùng ảnh thật.
- Ảnh AI không có gói miễn phí: dự án Google của khoá phải bật thanh toán.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass

IMAGE_MODEL = "gemini-3.1-flash-image"
# Giá ước tính ~0,067 USD/ảnh 1K (bảng giá Gemini, 12/2026) × ~26.000đ/USD
IMAGE_VND = 1750.0
IMAGE_TOKENS = 1290  # Google tính mỗi ảnh như một số token đầu ra cố định

KINDS = {
    "background": ("Cảnh nền", "9:16"),
    "cover": ("Ảnh bìa", "9:16"),
    "character": ("Nhân vật", "1:1"),
}

STYLE = (
    "Flat 2D vector illustration for a Vietnamese short-video channel. Bold clean shapes, "
    "soft gradients, thick rounded outlines, friendly and cheerful, simple composition, "
    "brand palette with main color {color} and accent {accent}. "
    "Absolutely no text, letters, numbers, watermarks, logos, brand names, real people, "
    "celebrities, photographs or commercial products."
)
KIND_PROMPT = {
    "background": "A vertical 9:16 background scene with empty space in the lower half for a "
    "cartoon mascot to stand. Scene: {desc}",
    "cover": "A vertical 9:16 cover image with a strong focal point and calm empty space in the "
    "top third for a title added later. Theme: {desc}",
    "character": "A single original cartoon character, full body, front three-quarter view, "
    "centered on a plain light background, consistent flat style. Character: {desc}",
}

# Từ khoá bị chặn (bỏ dấu, chữ thường): sản phẩm, thương hiệu, người thật
BLOCKED = [
    "san pham",
    "bao bi",
    "logo",
    "thuong hieu",
    "nhan hieu",
    "nguoi that",
    "nguoi noi tieng",
    "ca si",
    "dien vien",
    "chan dung",
    "shopee",
    "lazada",
    "tiktok",
    "facebook",
    "apple",
    "samsung",
    "nike",
    "adidas",
    "coca",
    "pepsi",
    "disney",
    "pikachu",
    "pokemon",
    "doraemon",
    "mickey",
    "product",
    "brand",
    "celebrity",
    "photo of",
]


def _plain(s: str) -> str:
    s = unicodedata.normalize("NFD", s.lower()).replace("đ", "d")
    return "".join(ch for ch in s if unicodedata.category(ch) != "Mn")


def blocked_word(desc: str) -> str | None:
    text = " " + re.sub(r"[^a-z0-9]+", " ", _plain(desc)) + " "
    return next((w for w in BLOCKED if f" {w} " in text), None)


def build_prompt(kind: str, desc: str, color: str = "#FAD85D", accent: str = "#7CC6FE") -> str:
    return (
        KIND_PROMPT[kind].format(desc=desc.strip())
        + "\n"
        + STYLE.format(color=color, accent=accent)
    )


class ImageGenError(RuntimeError):
    """`code`: billing | rate_limited | blocked | invalid_key | empty | unavailable | error."""

    def __init__(self, message: str, code: str = "error") -> None:
        super().__init__(message)
        self.code = code


@dataclass
class GeneratedImage:
    data: bytes
    mime: str


def explain(e: Exception) -> ImageGenError:
    code = getattr(e, "code", None)
    msg = str(getattr(e, "message", None) or e)
    low = msg.lower()
    if (
        "billing" in low
        or "free_tier" in low
        or "free tier" in low
        or "limit: 0" in low
        or (code == 400 and "precondition" in low)
    ):
        return ImageGenError(
            "Tạo ảnh Gemini cần bật thanh toán (billing) cho dự án Google của khoá — gói miễn "
            "phí không có tạo ảnh. Bật ở aistudio.google.com → Billing, hoặc dùng khoá của dự án "
            "đã bật.",
            "billing",
        )
    if code == 429:
        return ImageGenError(
            "Gemini đang giới hạn lượt tạo ảnh, thử lại sau ít phút.", "rate_limited"
        )
    if code in (401, 403) or "api key" in low:
        return ImageGenError("Khoá Gemini không có quyền tạo ảnh.", "invalid_key")
    if code == 404:
        return ImageGenError(f"Không tìm thấy model tạo ảnh {IMAGE_MODEL}.", "unavailable")
    if isinstance(code, int) and code >= 500:
        return ImageGenError("Gemini đang quá tải, thử lại sau.", "unavailable")
    return ImageGenError(f"Gemini không tạo được ảnh ({msg[:160]}).", "error")


def generate(client, kind: str, prompt: str, model: str = IMAGE_MODEL) -> GeneratedImage:
    """Gọi Gemini một lần, trả ảnh đầu tiên. `client` là `genai.Client`."""
    from google.genai import types

    try:
        res = client.models.generate_content(
            model=model,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_modalities=["IMAGE"],
                image_config=types.ImageConfig(aspect_ratio=KINDS[kind][1]),
            ),
        )
    except Exception as e:  # noqa: BLE001 — dịch lỗi SDK
        raise explain(e) from None
    for cand in getattr(res, "candidates", None) or []:
        content = getattr(cand, "content", None)
        for part in getattr(content, "parts", None) or []:
            inline = getattr(part, "inline_data", None)
            if inline is not None and getattr(inline, "data", None):
                return GeneratedImage(inline.data, getattr(inline, "mime_type", "") or "image/png")
    reason = ""
    if getattr(res, "candidates", None):
        reason = str(getattr(res.candidates[0], "finish_reason", "") or "")
    if "SAFETY" in reason or "PROHIBITED" in reason or "IMAGE_SAFETY" in reason:
        raise ImageGenError(
            "Gemini từ chối vẽ mô tả này (bộ lọc an toàn). Đổi mô tả khác.", "blocked"
        )
    raise ImageGenError("Gemini không trả về ảnh nào. Thử mô tả cụ thể hơn.", "empty")
