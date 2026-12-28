"""Sổ chi phí AI: ước tính trước khi chạy, ghi lại mỗi lần gọi AI, ngân sách tháng.

Giá chỉ là ƯỚC TÍNH để người dùng tự cân nhắc (đổi trong Cài đặt nếu giá nhà cung cấp thay đổi).
Gemini gói miễn phí có thể 0đ; app vẫn đếm số lần gọi và số token.
"""

from __future__ import annotations

from datetime import datetime

from sqlmodel import Session, select

# VND cho 1 triệu token (đầu vào, đầu ra) — ước tính, tỉ giá ~26.000đ/USD
PRICES_VND_PER_MTOK: dict[str, tuple[float, float]] = {
    "claude": (4.0 * 26000, 20.0 * 26000),
    "gemini": (0.3 * 26000, 2.5 * 26000),
    "rules": (0.0, 0.0),
}
CHARS_PER_TOKEN = 3.0  # tiếng Việt có dấu: khoảng 3 ký tự / token


def tokens_of(text: str) -> int:
    return max(1, int(len(text) / CHARS_PER_TOKEN))


def cost_vnd(provider: str, input_tokens: int, output_tokens: int) -> float:
    pin, pout = PRICES_VND_PER_MTOK.get(provider, PRICES_VND_PER_MTOK["gemini"])
    return round((input_tokens * pin + output_tokens * pout) / 1_000_000, 2)


def estimate(provider: str, prompt_chars: int, output_tokens: int = 1500) -> dict:
    """Ước tính chi phí một lần gọi AI (trước khi chạy)."""
    tin = max(1, int(prompt_chars / CHARS_PER_TOKEN)) + 800  # + phần hướng dẫn hệ thống
    return {
        "provider": provider,
        "input_tokens": tin,
        "output_tokens": output_tokens,
        "vnd": cost_vnd(provider, tin, output_tokens),
    }


def month_key(moment: datetime) -> str:
    return moment.strftime("%Y-%m")


def budget_state(session: Session, user_id: int) -> dict:
    """Tình trạng ngân sách AI tháng này: đã dùng / trần / vượt chưa."""
    from reelaff.models import AiBudget, AiUsage, utcnow

    now = utcnow()
    month = month_key(now)
    budget = session.exec(select(AiBudget).where(AiBudget.user_id == user_id)).first()
    rows = session.exec(
        select(AiUsage).where(AiUsage.user_id == user_id, AiUsage.month == month)
    ).all()
    spent = round(sum(r.vnd for r in rows), 2)
    cap = budget.monthly_vnd if budget else 0
    warn = budget.warn_percent if budget else 80
    return {
        "month": month,
        "spent_vnd": spent,
        "requests": len(rows),
        "cap_vnd": cap,
        "warn_percent": warn,
        "warning": bool(cap) and spent >= cap * warn / 100,
        "over": bool(cap) and spent >= cap,
    }
