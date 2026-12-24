"""Gợi ý từ khoá tiếng Anh để tìm cảnh nền (kho Pexels/Pixabay tìm tốt nhất bằng tiếng Anh).

Claude dịch mô tả cảnh thành 1–3 cụm từ khoá; không có khoá API thì dùng bảng từ cố định.
"""

import re
import unicodedata
from typing import Protocol

from pydantic import BaseModel, Field

# Cụm dài đặt trước để khớp trước (vd. "cà phê" trước "phê").
VI_EN = {
    "giữ nhiệt": "thermos bottle",
    "cà phê": "coffee",
    "bàn làm việc": "desk workspace",
    "văn phòng": "office desk",
    "đi làm": "commute city",
    "du lịch": "travel",
    "thể thao": "workout",
    "phòng gym": "gym",
    "nhà bếp": "kitchen",
    "nấu ăn": "cooking",
    "mùa hè": "summer",
    "mùa đông": "winter",
    "trời nóng": "hot summer day",
    "buổi sáng": "morning",
    "ban đêm": "night city",
    "học sinh": "studying desk",
    "sinh viên": "studying desk",
    "làm đẹp": "skincare",
    "trang điểm": "makeup",
    "dọn dẹp": "cleaning home",
    "phòng ngủ": "bedroom",
    "điện thoại": "smartphone",
    "máy tính": "laptop",
    "tai nghe": "headphones",
    "thú cưng": "pets",
    "em bé": "baby toys",
    "đá": "ice cubes",
    "nước": "water",
    "bình": "bottle",
    "bếp": "kitchen",
    "nhà": "cozy home",
    "trà": "tea",
    "biển": "beach",
    "mưa": "rain window",
    "xe": "car road",
    "quạt": "fan summer",
    "áo": "fashion clothes",
    "giày": "sneakers",
    "túi": "bag fashion",
    "cây": "plants",
    "sách": "books",
    "da": "skincare",
    "tóc": "hair care",
    "mèo": "cat",
    "chó": "dog",
    "ngủ trưa": "nap office",
    "giấc ngủ": "sleeping bed",
    "ngủ": "sleeping bed",
    "mua sắm": "shopping",
    "tiết kiệm": "saving money",
    "tiền": "money",
    "giá": "shopping",
    "sức khoẻ": "healthy lifestyle",
    "sức khỏe": "healthy lifestyle",
    "tập luyện": "workout",
    "chạy bộ": "running park",
    "đồ ăn": "food",
    "món ăn": "food",
    "ăn sáng": "breakfast",
    "uống": "drink",
    "học": "studying desk",
    "làm việc": "working laptop",
    "gọn gàng": "tidy home",
    "lưu trữ": "storage organizer",
    "hộp": "storage box",
    "ly": "cup drink",
    "cốc": "cup drink",
    "son": "lipstick",
    "kem": "skincare cream",
    "đèn": "lamp light",
    "đồng hồ": "watch",
    "trẻ em": "kids playing",
    "gia đình": "family home",
    "bạn bè": "friends",
    "thời tiết": "weather sky",
    "nắng": "sunny day",
    "lạnh": "winter cold",
    "nóng": "hot summer day",
}
FALLBACK = "lifestyle"
GENERIC = ("lifestyle", "city life", "cozy home")  # không khớp từ nào: vài cụm chung


def _norm(text: str) -> str:
    return unicodedata.normalize("NFC", text).lower()


def fallback_keywords(*texts: str, limit: int = 3) -> list[str]:
    """Tra bảng từ trong mô tả + lời đọc + tên sản phẩm; trả tối đa `limit` cụm, bỏ trùng."""
    found: list[str] = []
    for text in texts:
        t = _norm(text or "")
        for vi, en in VI_EN.items():
            overlaps = any(en in f or f in en for f in found)  # "bottle" ⊂ "thermos bottle"
            if not overlaps and re.search(rf"(?<!\w){re.escape(vi)}(?!\w)", t):
                found.append(en)
                t = t.replace(vi, " ")
    return found[:limit] or list(GENERIC[:limit])


class KeywordsOut(BaseModel):
    keywords: list[str] = Field(description="1–3 cụm từ khoá tiếng Anh, mỗi cụm 1–3 từ")


class KeywordSuggester(Protocol):
    def suggest(self, visual: str, narration: str, product_name: str) -> list[str]: ...


KEYWORD_PROMPT = """Bạn chọn từ khoá tìm video nền trên Pexels/Pixabay cho một cảnh Reels.
Trả 1–3 cụm từ khoá tiếng Anh ngắn (1–3 từ), mô tả bối cảnh/khung cảnh chung
(không phải tên thương hiệu, không phải người cụ thể, không có chữ "Shopee")."""


class ClaudeKeywordSuggester:
    """Gợi ý từ khoá cảnh nền bằng AI (Claude hoặc Gemini). Client Claude thô vẫn dùng được."""

    def __init__(self, api_key: str | None = None, model: str = "claude-opus-5-5", client=None):
        from reelaff.ai.llm import ClaudeLLM, is_llm

        if client is None:
            import anthropic

            client = anthropic.Anthropic(api_key=api_key) if api_key else anthropic.Anthropic()
        self.llm = client if is_llm(client) else ClaudeLLM(client, model)
        self.provider = self.llm.provider

    def suggest(self, visual: str, narration: str, product_name: str) -> list[str]:
        out = self.llm.parse(
            KEYWORD_PROMPT,
            f"Sản phẩm: {product_name}\nMô tả hình: {visual}\nLời đọc: {narration}",
            KeywordsOut,
            "low",
        )
        words = [k.strip()[:40] for k in out.keywords if k.strip()]
        return [w for w in words if "shopee" not in w.lower()][:3]


def suggest_keywords(
    visual: str, narration: str, product_name: str, suggester: KeywordSuggester | None
) -> tuple[list[str], str]:
    if suggester is not None:
        try:
            words = suggester.suggest(visual, narration, product_name)
            if words:
                return words, "claude"
        except Exception:  # noqa: BLE001 — lỗi Claude thì dùng bảng từ
            pass
    return fallback_keywords(visual, narration, product_name), "rules"
