"""Báo cáo: đếm video theo trạng thái, nhập dữ liệu chuyển đổi Shopee, tổng hợp theo Sub ID.

Hai tầng số liệu (docs/SHOPEE_OPEN_API.md):
- provisional: conversionReport — tạm tính, còn đơn chờ / huỷ / gian lận.
- validated: validatedReport — đã đối soát, là hoa hồng thật.
"""

from collections import Counter
from collections.abc import Iterable
from datetime import UTC, datetime

from sqlmodel import Session, delete, select

from reelaff.models import Conversion, ConversionKind, Video, VideoStatus
from reelaff.products.subids import parse_utm_content

CANCELLED = {"CANCELLED", "UNPAID"}


def video_status_counts(session: Session, videos: Iterable[Video] | None = None) -> dict[str, int]:
    rows = videos if videos is not None else session.exec(select(Video)).all()
    counts = Counter(v.status for v in rows)
    return {s.value: counts.get(s, 0) for s in VideoStatus}


def _f(v) -> float:
    try:
        return float(v)
    except (TypeError, ValueError):
        return 0.0


def ingest_report_nodes(
    session: Session, user_id: int, kind: ConversionKind, nodes: Iterable[dict]
) -> int:
    """Ghi node conversionReport/validatedReport vào bảng Conversion (ghi đè theo conversionId)."""
    count = 0
    for node in nodes:
        conv_id = str(node.get("conversionId", ""))
        session.exec(
            delete(Conversion).where(
                Conversion.user_id == user_id,
                Conversion.kind == kind,
                Conversion.conversion_id == conv_id,
            )
        )
        subs = parse_utm_content(node.get("utmContent"))
        ts = node.get("purchaseTime")
        purchase = datetime.fromtimestamp(int(ts), UTC) if ts else None
        for order in node.get("orders") or []:
            for item in order.get("items") or []:
                session.add(
                    Conversion(
                        user_id=user_id,
                        kind=kind,
                        conversion_id=conv_id,
                        order_id=str(order.get("orderId", "")),
                        order_status=order.get("orderStatus"),
                        item_id=str(item.get("itemId", "")),
                        item_name=item.get("itemName", ""),
                        purchase_time=purchase,
                        utm_content=node.get("utmContent"),
                        sub_id1=subs[0],
                        sub_id2=subs[1],
                        sub_id3=subs[2],
                        sub_id4=subs[3],
                        sub_id5=subs[4],
                        actual_amount=_f(item.get("actualAmount")),
                        commission=_f(item.get("itemTotalCommission")),
                    )
                )
                count += 1
    session.commit()
    return count


def aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


def conversions(
    session: Session, user_id: int, kind: ConversionKind, since: datetime | None = None
) -> list[Conversion]:
    rows = session.exec(
        select(Conversion).where(Conversion.user_id == user_id, Conversion.kind == kind)
    ).all()
    if since:
        rows = [r for r in rows if r.purchase_time and aware(r.purchase_time) >= since]
    return list(rows)


def is_counted(r: Conversion) -> bool:
    return (r.order_status or "").upper() not in CANCELLED


def totals(rows: Iterable[Conversion]) -> dict:
    rows = [r for r in rows if is_counted(r)]
    return {
        "orders": len({r.order_id for r in rows}),
        "items": len(rows),
        "commission": round(sum(r.commission for r in rows)),
        "amount": round(sum(r.actual_amount for r in rows)),
    }


def by_sub_id(rows: Iterable[Conversion]) -> list[dict]:
    """Gom theo bộ 5 Sub ID (kênh / Reel / template / hook / giọng)."""
    agg: dict[str, dict] = {}
    for r in rows:
        if not is_counted(r):
            continue
        parts = (r.sub_id1, r.sub_id2, r.sub_id3, r.sub_id4, r.sub_id5)
        key = "-".join(x or "" for x in parts).rstrip("-")
        a = agg.setdefault(
            key,
            {
                "sub_ids": key or "(không có Sub ID)",
                "reel": r.sub_id2,
                "orders": set(),
                "commission": 0.0,
                "amount": 0.0,
            },
        )
        a["orders"].add(r.order_id)
        a["commission"] += r.commission
        a["amount"] += r.actual_amount
    out = [
        {
            **a,
            "orders": len(a["orders"]),
            "commission": round(a["commission"]),
            "amount": round(a["amount"]),
        }
        for a in agg.values()
    ]
    return sorted(out, key=lambda a: a["commission"], reverse=True)


def by_status(rows: Iterable[Conversion]) -> list[dict]:
    c = Counter((r.order_status or "KHÁC").upper() for r in rows)
    return [{"status": k, "count": v} for k, v in c.most_common()]
