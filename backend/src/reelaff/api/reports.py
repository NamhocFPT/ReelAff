"""Báo cáo hoa hồng (tạm tính / đã đối soát) và số liệu tổng quan cho dashboard."""

import time
from datetime import UTC, date, datetime, timedelta
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from reelaff.api.content import user_videos
from reelaff.api.deps import (
    AppContext,
    ctx,
    current_user,
    get_session,
    load_credentials,
    shopee_error,
)
from reelaff.api.shopee import shopee_client
from reelaff.models import ConversionKind, IntegrationProvider, Product, User, VideoStatus
from reelaff.products.images import image_url, images_of
from reelaff.products.shopee import ShopeeApiError
from reelaff.reports.service import (
    aware,
    by_status,
    by_sub_id,
    conversions,
    ingest_report_nodes,
    is_counted,
    totals,
    video_status_counts,
)

router = APIRouter(prefix="/api", tags=["reports"])

WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"]


class SyncIn(BaseModel):
    days: int = Field(default=7, ge=1, le=90)


class SyncValidatedIn(BaseModel):
    validation_id: int = Field(ge=1)


@router.post("/reports/sync")
def sync_conversions(
    body: SyncIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    """Lấy conversionReport N ngày gần nhất. Các trang scrollId được lấy liền nhau (<30 giây)."""
    client = shopee_client(session, c, user)
    end = int(time.time())
    start = end - body.days * 86400
    try:
        nodes = list(client.iter_conversion_report(start, end))
    except ShopeeApiError as e:
        raise shopee_error(e) from e
    n = ingest_report_nodes(session, user.id, ConversionKind.PROVISIONAL, nodes)
    return {"conversions": len(nodes), "items": n}


@router.post("/reports/sync-validated")
def sync_validated(
    body: SyncValidatedIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    client = shopee_client(session, c, user)
    try:
        nodes = list(client.iter_validated_report(body.validation_id))
    except ShopeeApiError as e:
        raise shopee_error(e) from e
    n = ingest_report_nodes(session, user.id, ConversionKind.VALIDATED, nodes)
    return {"conversions": len(nodes), "items": n}


def _tz(c: AppContext) -> ZoneInfo:
    return ZoneInfo(c.settings.timezone)


def _daily(rows, tz: ZoneInfo, days: int) -> list[dict]:
    today = datetime.now(tz).date()
    buckets = {today - timedelta(days=i): {"orders": set(), "commission": 0.0} for i in range(days)}
    for r in rows:
        if not r.purchase_time or not is_counted(r):
            continue
        d = aware(r.purchase_time).astimezone(tz).date()
        if d in buckets:
            buckets[d]["orders"].add(r.order_id)
            buckets[d]["commission"] += r.commission
    return [
        {
            "day": d.strftime("%d/%m"),
            "orders": len(b["orders"]),
            "commission": round(b["commission"]),
        }
        for d, b in sorted(buckets.items())
    ]


@router.get("/reports/summary")
def summary(
    days: int = 30,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    since = datetime.now(UTC) - timedelta(days=days)
    prov = conversions(session, user.id, ConversionKind.PROVISIONAL, since)
    valid = conversions(session, user.id, ConversionKind.VALIDATED)
    return {
        "connected": load_credentials(session, c, user, IntegrationProvider.SHOPEE) is not None,
        "days": days,
        "provisional": totals(prov),
        "validated": totals(valid),
        "daily": _daily(prov, _tz(c), min(days, 31)),
        "by_sub_id": by_sub_id(prov),
        "by_status": by_status(prov),
        "video_status": video_status_counts(
            session, user_videos(session, user, include_deleted=True)
        ),
    }


def _trend(now: float, before: float) -> float | None:
    """% thay đổi so với kỳ trước; None khi kỳ trước bằng 0 (không bịa xu hướng)."""
    if not before:
        return None
    return round((now - before) / before * 100, 1)


def _month_key(d: date) -> tuple[int, int]:
    return d.year, d.month


@router.get("/dashboard")
def dashboard(
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    tz = _tz(c)
    now = datetime.now(tz)
    today = now.date()
    prov_all = conversions(session, user.id, ConversionKind.PROVISIONAL)
    since30 = datetime.now(UTC) - timedelta(days=30)
    prov30 = [r for r in prov_all if r.purchase_time and aware(r.purchase_time) >= since30]
    valid = conversions(session, user.id, ConversionKind.VALIDATED)
    videos = user_videos(session, user, include_deleted=True)
    t30 = totals(prov30)
    since60 = since30 - timedelta(days=30)
    prev30 = [
        r for r in prov_all if r.purchase_time and since60 <= aware(r.purchase_time) < since30
    ]
    made30 = sum(1 for v in videos if aware(v.created_at) >= since30)
    made_prev = sum(1 for v in videos if since60 <= aware(v.created_at) < since30)
    pending = sum(1 for v in videos if v.status == VideoStatus.PENDING_REVIEW)

    # 6 tháng gần nhất
    months: list[tuple[int, int]] = []
    y, m = today.year, today.month
    for _ in range(6):
        months.insert(0, (y, m))
        y, m = (y, m - 1) if m > 1 else (y - 1, 12)
    monthly = {k: {"orders": set(), "commission": 0.0} for k in months}
    for r in prov_all:
        if r.purchase_time and is_counted(r):
            k = _month_key(aware(r.purchase_time).astimezone(tz).date())
            if k in monthly:
                monthly[k]["orders"].add(r.order_id)
                monthly[k]["commission"] += r.commission

    # Tuần hiện tại (T2..CN): số Reels đã đăng
    monday = today - timedelta(days=today.weekday())
    weekly = [0] * 7
    published_today = 0
    scheduled_days: set[str] = set()
    for v in videos:
        if v.published_at:
            d = aware(v.published_at).astimezone(tz).date()
            if monday <= d < monday + timedelta(days=7):
                weekly[d.weekday()] += 1
            published_today += d == today
        for t in (v.scheduled_at, v.published_at):
            if t:
                d = aware(t).astimezone(tz).date()
                if (d.year, d.month) == (today.year, today.month):
                    scheduled_days.add(d.isoformat())

    reel_commission: dict[str, float] = {}
    for r in prov_all:
        if r.sub_id2 and is_counted(r):
            reel_commission[r.sub_id2] = reel_commission.get(r.sub_id2, 0) + r.commission

    products = session.exec(select(Product).where(Product.user_id == user.id)).all()
    names = {p.id: p.name for p in products}
    published = [v for v in videos if v.status == VideoStatus.PUBLISHED]
    reviewed = [
        v
        for v in videos
        if v.status
        in (
            VideoStatus.APPROVED,
            VideoStatus.REJECTED,
            VideoStatus.SCHEDULED,
            VideoStatus.PUBLISHED,
        )
    ]
    approved = [v for v in reviewed if v.status != VideoStatus.REJECTED]

    # 14 ngày gần nhất: video tạo ra và video đã đăng mỗi ngày
    start = today - timedelta(days=13)
    output = {start + timedelta(days=i): [0, 0] for i in range(14)}
    for v in videos:
        d = aware(v.created_at).astimezone(tz).date()
        if d in output:
            output[d][0] += 1
        if v.published_at:
            d = aware(v.published_at).astimezone(tz).date()
            if d in output:
                output[d][1] += 1

    # Sắp đăng: video đã lên lịch, gần nhất trước
    upcoming = sorted(
        (v for v in videos if v.status == VideoStatus.SCHEDULED and v.scheduled_at),
        key=lambda v: aware(v.scheduled_at),
    )[:5]

    # Sản phẩm nổi bật: hoa hồng theo Reel, rồi số video
    per_product: dict[int, dict] = {}
    for v in videos:
        if v.product_id in names:
            b = per_product.setdefault(v.product_id, {"videos": 0, "commission": 0.0})
            b["videos"] += 1
            b["commission"] += reel_commission.get(f"r{v.id}", 0)
    by_id = {p.id: p for p in products}

    def thumb(p: Product) -> str | None:
        imgs = images_of(p)
        return image_url(p.id, imgs[0]) if imgs else p.image_url

    top_products = [
        {
            "id": pid,
            "name": by_id[pid].name,
            "price": by_id[pid].price,
            "image": thumb(by_id[pid]),
            "videos": b["videos"],
            "commission": round(b["commission"]),
        }
        for pid, b in sorted(
            per_product.items(), key=lambda kv: (-kv[1]["commission"], -kv[1]["videos"])
        )[:5]
    ]
    validated_total = totals(valid)["commission"]

    return {
        "greeting_name": user.name,
        "connections": {
            p.value: load_credentials(session, c, user, p) is not None
            for p in (IntegrationProvider.SHOPEE, IntegrationProvider.FACEBOOK)
        },
        "kpis": [
            {
                "label": "Hoa hồng tạm tính (30 ngày)",
                "value": t30["commission"],
                "format": "vnd",
                "hint": f"{t30['orders']} đơn hợp lệ",
                "tone": "mint",
                "href": "/reports",
                "trend": _trend(t30["commission"], totals(prev30)["commission"]),
            },
            {
                "label": "Hoa hồng đã đối soát",
                "value": validated_total,
                "format": "vnd",
                "hint": "Theo validatedReport",
                "tone": "yellow",
                "href": "/reports",
            },
            {
                "label": "Video chờ duyệt",
                "value": pending,
                "format": "number",
                "hint": "Không duyệt = không đăng",
                "tone": "lilac",
                "href": "/queue#review",
            },
            {
                "label": "Video đã tạo (30 ngày)",
                "value": made30,
                "format": "number",
                "hint": f"{len(published)} Reels đã đăng",
                "tone": "sky",
                "href": "/videos",
                "trend": _trend(made30, made_prev),
            },
        ],
        "monthly": [
            {
                "month": f"T{mo}/{str(yr)[2:]}",
                "commission": round(b["commission"]),
                "orders": len(b["orders"]),
            }
            for (yr, mo), b in monthly.items()
        ],
        "weekly": [{"day": WEEKDAYS[i], "reels": n} for i, n in enumerate(weekly)],
        "posts": [
            {
                "id": v.id,
                "title": v.title,
                "product": names.get(v.product_id, ""),
                "date": (
                    aware(v.published_at or v.scheduled_at or v.created_at)
                    .astimezone(tz)
                    .strftime("%d/%m/%Y")
                ),
                "commission": round(reel_commission.get(f"r{v.id}", 0)),
                "status": v.status,
            }
            for v in videos[:6]
        ],
        "scheduled_days": sorted(scheduled_days),
        "order_status": by_status(prov30),
        "stats": [
            {"label": "Sản phẩm đã lưu", "value": len(products)},
            {"label": "Reels đã đăng", "value": len(published)},
            {"label": "Đơn hàng (30 ngày)", "value": t30["orders"]},
            {"label": "Doanh số qua link (30 ngày)", "value": t30["amount"], "format": "vnd"},
        ],
        "progress": [
            {
                "label": "Reels đăng hôm nay",
                "value": published_today,
                "target": c.settings.max_reels_per_day,
            },
            {"label": "Video được duyệt", "value": len(approved), "target": max(len(reviewed), 1)},
        ],
        "pending_review": pending,
        "output": [
            {"day": d.strftime("%d/%m"), "created": n[0], "published": n[1]}
            for d, n in output.items()
        ],
        "upcoming": [
            {
                "id": v.id,
                "title": v.title,
                "product": names.get(v.product_id, ""),
                "at": aware(v.scheduled_at).astimezone(tz).strftime("%H:%M · %d/%m"),
            }
            for v in upcoming
        ],
        "top_products": top_products,
        "video_status": video_status_counts(session, videos),
    }
