"""Sổ chi phí AI: ước tính trước khi chạy, ghi lại mỗi lần gọi AI, ngân sách tháng.

Giá chỉ là ƯỚC TÍNH để người dùng tự cân nhắc (đổi trong Cài đặt nếu giá nhà cung cấp thay đổi).
Gemini gói miễn phí có thể 0đ; app vẫn đếm số lần gọi và số token.
"""

from __future__ import annotations

import hashlib
import json
import logging
import re
from contextvars import ContextVar
from datetime import datetime, timedelta

from sqlmodel import Session, select

log = logging.getLogger("reelaff.ledger")

USD_VND = 26000  # tỉ giá ước tính
PRICE_SOURCE = "https://ai.google.dev/gemini-api/docs/pricing (gói trả phí, Standard)"
PRICE_CHECKED = "2026-12-29"
# (nhà cung cấp, model, hiệu lực từ ngày, USD / 1 triệu token vào, USD / 1 triệu token ra kể cả
# phần "suy nghĩ"). Model chưa có trong bảng: lấy giá model mặc định của nhà cung cấp.
PRICE_TABLE: list[tuple[str, str, str, float, float]] = [
    ("gemini", "gemini-3.8-flash", "2000-01-01", 0.75, 3.75),
    ("gemini", "gemini-3.8-flash", "2027-01-01", 1.50, 7.50),
    ("gemini", "gemini-3.5-flash-lite", "2000-01-01", 0.30, 2.50),
    ("claude", "claude-opus-5-5", "2000-01-01", 4.0, 20.0),
]
DEFAULT_MODEL = {"gemini": "gemini-3.8-flash", "claude": "claude-opus-5-5"}
CHARS_PER_TOKEN = 3.0  # tiếng Việt có dấu: khoảng 3 ký tự / token


def tokens_of(text: str) -> int:
    return max(1, int(len(text) / CHARS_PER_TOKEN))


def price_usd(provider: str, model: str = "", when: datetime | None = None) -> tuple[float, float]:
    """Giá (vào, ra) USD / 1 triệu token đang hiệu lực vào thời điểm `when`."""
    if provider == "rules":
        return 0.0, 0.0
    day = (when or datetime.now()).strftime("%Y-%m-%d")
    known = {m for p, m, *_ in PRICE_TABLE if p == provider}
    name = model.removeprefix("models/") if model else ""
    if name not in known:
        name = DEFAULT_MODEL.get(provider, "gemini-3.8-flash")
        provider = provider if provider in DEFAULT_MODEL else "gemini"
    rows = sorted(r for r in PRICE_TABLE if r[0] == provider and r[1] == name and r[2] <= day)
    _, _, _, pin, pout = rows[-1]
    return pin, pout


def cost_vnd(
    provider: str,
    input_tokens: int,
    output_tokens: int,
    model: str = "",
    when: datetime | None = None,
) -> float:
    pin, pout = price_usd(provider, model, when)
    return round((input_tokens * pin + output_tokens * pout) * USD_VND / 1_000_000, 2)


def price_list(when: datetime | None = None) -> list[dict]:
    """Bảng giá hiển thị (VND / 1 triệu token) kèm ngày hiệu lực."""
    return [
        {
            "provider": p,
            "model": m,
            "from": d,
            "input_per_mtok": round(i * USD_VND),
            "output_per_mtok": round(o * USD_VND),
        }
        for p, m, d, i, o in PRICE_TABLE
    ]


def reprice(session: Session) -> int:
    """Tính lại chi phí ước tính của các dòng cũ theo bảng giá hiện hành (từ token đã ghi)."""
    from reelaff.models import AiUsage

    n = 0
    for r in session.exec(select(AiUsage).where(AiUsage.ok == True)).all():  # noqa: E712
        v = cost_vnd(r.provider, r.input_tokens, r.output_tokens, r.model, r.created_at)
        if abs(v - r.vnd) > 0.005:
            r.vnd = v
            session.add(r)
            n += 1
    session.commit()
    return n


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
        "hard_stop": bool(budget.hard_stop) if budget else False,
        "warning": bool(cap) and spent >= cap * warn / 100,
        "over": bool(cap) and spent >= cap,
    }


# ---------------------------------------------------------------- ghi sổ tự động mọi lần gọi AI

FEATURE: ContextVar[str] = ContextVar("reelaff_ai_feature", default="background")
# Dấu vân tay của tác vụ nền (cùng API + cùng dữ liệu) -> chạy lại không trả tiền hai lần
SCOPE: ContextVar[str] = ContextVar("reelaff_ai_scope", default="")
CACHE_TTL = timedelta(hours=6)
MEDIA_TOKENS = 3000  # ước tính cho một video YouTube / file khi nhà cung cấp không báo số token

FEATURE_LABELS: list[tuple[str, str]] = [
    ("settings:check", "Kiểm tra khoá AI"),
    ("/api/writer", "Viết nội dung chính"),
    ("/api/products/:id/ideas", "Ý tưởng từ sản phẩm"),
    ("/api/topics/ideas", "Ý tưởng theo chủ đề"),
    ("/api/ideas/:id/scripts", "Kịch bản từ ý tưởng"),
    ("/api/topics/script-suggestions", "Gợi ý kịch bản"),
    ("/api/products/:id/script-suggestions", "Gợi ý kịch bản"),
    ("/api/references", "Học từ video mẫu"),
    ("/api/videos/:id/resplit", "Chia cảnh"),
    ("/api/videos", "Chia cảnh / tạo video"),
    ("/api/videos/:id/auto-backgrounds", "Tìm cảnh nền"),
    ("/api/editor", "Trình chỉnh sửa"),
    ("/api/videos/:id/ai-command", "Trình chỉnh sửa (lệnh AI)"),
    ("/api/scenes", "Trình chỉnh sửa"),
    ("/api/brand/dna", "Brand DNA"),
    ("/api/characters/generate", "Tạo nhân vật"),
    ("/api/images", "Tạo ảnh AI"),
    ("/api/auto", "Tự động tạo video"),
    ("/api/autopilot", "Lái tự động"),
    ("background", "Chạy nền (Lái tự động, lịch)"),
]


def feature_label(feature: str) -> str:
    best = ""
    label = feature
    for prefix, name in FEATURE_LABELS:
        if feature.startswith(prefix) and len(prefix) > len(best):
            best, label = prefix, name
    return label


def feature_of_path(path: str) -> str:
    return re.sub(r"/\d+(?=/|$)", "/:id", path.split("?")[0])


def fingerprint(method: str, path: str, body: dict | None) -> str:
    raw = json.dumps([method.upper(), path, body or {}], sort_keys=True, ensure_ascii=False)
    return hashlib.sha256(raw.encode()).hexdigest()[:32]


def _prompt_text(system: str, prompt) -> tuple[str, int]:
    """Chữ của lời nhắc + số token ước tính cho phần video/ảnh (nếu có)."""
    if isinstance(prompt, str):
        return system + "\n" + prompt, 0
    parts, media = [system], 0
    for p in prompt if isinstance(prompt, list) else [prompt]:
        if isinstance(p, str):
            parts.append(p)
        else:
            media += MEDIA_TOKENS
    return "\n".join(parts), media


class MeteredLLM:
    """Bọc nhà cung cấp AI: mỗi lần `parse` được ghi vào Sổ chi phí AI (token thật nếu nhà cung cấp
    báo, không thì ước tính). Trong một tác vụ nền, kết quả đã trả tiền được dùng lại khi chạy lại
    đúng tác vụ đó (khoá idempotency), nên bấm lại / thử lại không bị tính tiền hai lần."""

    def __init__(self, inner, engine, user_id: int):
        self._inner = inner
        self._engine = engine
        self._user_id = user_id
        self.provider = inner.provider
        self.model = getattr(inner, "model", "")
        self._calls = 0

    def __getattr__(self, name):  # các thuộc tính khác của nhà cung cấp
        return getattr(self._inner, name)

    def _key(self, kind: str, text: str, schema) -> str | None:
        scope = SCOPE.get()
        if not scope:
            return None
        digest = hashlib.sha256(f"{kind}|{schema.__name__}|{text}".encode()).hexdigest()[:24]
        return f"{self._user_id}:{scope}:{digest}"

    def _cached(self, key: str | None, schema):
        from reelaff.models import AiUsage, utcnow

        if key is None:
            return None
        with Session(self._engine) as s:
            row = s.exec(
                select(AiUsage)
                .where(AiUsage.idempotency_key == key, AiUsage.ok == True)  # noqa: E712
                .order_by(AiUsage.id.desc())  # type: ignore[union-attr]
            ).first()
            if row is None or not row.result_json:
                return None
            if _naive(row.created_at) < _naive(utcnow()) - CACHE_TTL:
                return None
            try:
                return schema.model_validate_json(row.result_json)
            except ValueError:
                return None

    def _record(self, text: str, media: int, out, ok: bool, key: str | None) -> None:
        from reelaff.models import AiUsage, utcnow

        usage = getattr(self._inner, "last_usage", None)
        model = getattr(self._inner, "last_model", "") or self.model or ""
        if usage:
            tin, tout = int(usage[0] or 0), int(usage[1] or 0)
        else:
            tin = tokens_of(text) + media
            tout = tokens_of(out.model_dump_json()) if out is not None else 0
        try:
            with Session(self._engine) as s:
                s.add(
                    AiUsage(
                        user_id=self._user_id,
                        month=month_key(utcnow()),
                        provider=self.provider,
                        feature=FEATURE.get(),
                        input_tokens=tin,
                        output_tokens=tout,
                        model=model,
                        vnd=cost_vnd(self.provider, tin, tout, model) if ok else 0,
                        ok=ok,
                        idempotency_key=key,
                        result_json=out.model_dump_json() if (ok and key and out) else None,
                    )
                )
                s.commit()
        except Exception:  # noqa: BLE001 — sổ chi phí không được làm hỏng việc chính
            log.exception("Không ghi được Sổ chi phí AI")

    def _run(self, kind: str, text: str, media: int, schema, call):
        key = self._key(kind, text, schema)
        hit = self._cached(key, schema)
        if hit is not None:
            return hit
        if hasattr(self._inner, "last_usage"):
            self._inner.last_usage = None
        try:
            out = call()
        except Exception:
            self._record(text, media, None, False, key)
            raise
        self._record(text, media, out, True, key)
        return out

    def parse(self, system: str, prompt, schema, effort: str = "medium"):
        text, media = _prompt_text(system, prompt)
        return self._run(
            "parse", text, media, schema, lambda: self._inner.parse(system, prompt, schema, effort)
        )

    def parse_media(self, system: str, prompt: str, schema, **kw):
        text = f"{system}\n{prompt}\n{kw.get('youtube_url') or kw.get('file_path') or ''}"
        return self._run(
            "media",
            text,
            MEDIA_TOKENS,
            schema,
            lambda: self._inner.parse_media(system, prompt, schema, **kw),
        )


def _naive(dt: datetime) -> datetime:
    return dt.replace(tzinfo=None)


def metered(llm, engine, user_id: int | None):
    if llm is None or user_id is None or engine is None or isinstance(llm, MeteredLLM):
        return llm
    return MeteredLLM(llm, engine, user_id)


def blocked_by_budget(session: Session, user_id: int) -> bool:
    """Đã vượt trần VÀ người dùng chọn "dừng AI khi vượt" -> dùng mẫu có sẵn thay vì gọi AI."""
    from reelaff.models import AiBudget

    budget = session.exec(select(AiBudget).where(AiBudget.user_id == user_id)).first()
    return bool(budget and budget.hard_stop and budget_state(session, user_id)["over"])
