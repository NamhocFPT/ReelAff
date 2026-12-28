"""Sổ chi phí AI: đã dùng bao nhiêu tháng này (theo nhà cung cấp, tính năng, ngày) và ngân sách."""

from __future__ import annotations

from collections import defaultdict

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from reelaff.api.deps import current_user, get_session
from reelaff.ledger import PRICES_VND_PER_MTOK, budget_state, feature_label, month_key
from reelaff.models import AiBudget, AiUsage, User, utcnow

router = APIRouter(prefix="/api/ai", tags=["ai-usage"])
PROVIDER_NAME = {"gemini": "Gemini", "claude": "Claude"}


def _usage(session: Session, user: User) -> dict:
    st = budget_state(session, user.id)
    month = month_key(utcnow())
    rows = session.exec(
        select(AiUsage)
        .where(AiUsage.user_id == user.id, AiUsage.month == month)
        .order_by(AiUsage.id.desc())  # type: ignore[union-attr]
    ).all()
    by_provider: dict[str, dict] = defaultdict(lambda: {"requests": 0, "tokens": 0, "vnd": 0.0})
    by_feature: dict[str, dict] = defaultdict(lambda: {"requests": 0, "tokens": 0, "vnd": 0.0})
    by_day: dict[str, float] = defaultdict(float)
    failed = 0
    for r in rows:
        tokens = r.input_tokens + r.output_tokens
        for bucket in (by_provider[r.provider], by_feature[feature_label(r.feature)]):
            bucket["requests"] += 1
            bucket["tokens"] += tokens
            bucket["vnd"] += r.vnd
        by_day[r.created_at.strftime("%Y-%m-%d")] += r.vnd
        failed += 0 if r.ok else 1

    def listed(d: dict, name=lambda k: k) -> list[dict]:
        out = [{"key": k, "label": name(k), **v, "vnd": round(v["vnd"], 2)} for k, v in d.items()]
        return sorted(out, key=lambda x: (-x["vnd"], -x["requests"]))

    return {
        **st,
        "failed": failed,
        "tokens": sum(r.input_tokens + r.output_tokens for r in rows),
        "by_provider": listed(by_provider, lambda k: PROVIDER_NAME.get(k, k)),
        "by_feature": listed(by_feature),
        "by_day": [{"day": d, "vnd": round(v, 2)} for d, v in sorted(by_day.items())],
        "recent": [
            {
                "id": r.id,
                "at": r.created_at.isoformat(),
                "provider": PROVIDER_NAME.get(r.provider, r.provider),
                "feature": feature_label(r.feature),
                "input_tokens": r.input_tokens,
                "output_tokens": r.output_tokens,
                "vnd": r.vnd,
                "ok": r.ok,
            }
            for r in rows[:20]
        ],
        "prices": {
            k: {"input_per_mtok": v[0], "output_per_mtok": v[1]}
            for k, v in PRICES_VND_PER_MTOK.items()
            if k != "rules"
        },
    }


@router.get("/usage")
def usage(user: User = Depends(current_user), session: Session = Depends(get_session)) -> dict:
    return _usage(session, user)


class BudgetIn(BaseModel):
    monthly_vnd: float = Field(ge=0, le=100_000_000)
    warn_percent: int = Field(default=80, ge=10, le=100)
    hard_stop: bool = False


@router.put("/budget")
def save_budget(
    body: BudgetIn, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    b = session.exec(select(AiBudget).where(AiBudget.user_id == user.id)).first() or AiBudget(
        user_id=user.id
    )
    b.monthly_vnd = round(body.monthly_vnd)
    b.warn_percent = body.warn_percent
    b.hard_stop = body.hard_stop
    b.updated_at = utcnow()
    session.add(b)
    session.commit()
    return _usage(session, user)
