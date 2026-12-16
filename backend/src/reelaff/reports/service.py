"""Báo cáo: đếm video theo trạng thái + tổng hợp chuyển đổi theo Sub ID.

Dữ liệu chuyển đổi sẽ lấy từ Shopee Affiliate Open API (conversionReport) ở phase 4.
"""

from collections import Counter
from dataclasses import dataclass

from sqlmodel import Session, select

from reelaff.models import Video, VideoStatus


@dataclass
class Conversion:
    sub_id: str
    clicks: int
    orders: int
    commission: int  # VND


def video_status_counts(session: Session) -> dict[str, int]:
    counts = Counter(v.status for v in session.exec(select(Video)).all())
    return {s.value: counts.get(s, 0) for s in VideoStatus}


def summarize_by_sub_id(rows: list[Conversion]) -> list[dict]:
    agg: dict[str, dict] = {}
    for r in rows:
        a = agg.setdefault(
            r.sub_id, {"sub_id": r.sub_id, "clicks": 0, "orders": 0, "commission": 0}
        )
        a["clicks"] += r.clicks
        a["orders"] += r.orders
        a["commission"] += r.commission
    out = list(agg.values())
    for a in out:
        a["conversion_rate"] = round(a["orders"] / a["clicks"], 4) if a["clicks"] else 0.0
    return sorted(out, key=lambda a: a["commission"], reverse=True)
