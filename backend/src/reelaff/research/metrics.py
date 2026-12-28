"""Tính toán thuần (không gọi mạng) cho bộ nghiên cứu: tương tác, giờ hay đăng, kênh nổi bật,
nhu cầu / cạnh tranh từ khoá. Mọi con số "ước tính" đều suy ra từ dữ liệu công khai."""

from __future__ import annotations

import math
from datetime import UTC, datetime, timedelta
from statistics import median

from reelaff.trends.youtube import SHORT_MAX_SECONDS, ChannelInfo, TrendVideo

VN = timedelta(hours=7)
WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"]


def _dt(iso: str) -> datetime | None:
    try:
        return datetime.fromisoformat(iso.replace("Z", "+00:00"))
    except (ValueError, AttributeError):
        return None


def engagement(v: TrendVideo | dict) -> float:
    d = v if isinstance(v, dict) else v.to_dict()
    views = d.get("views", 0) or 0
    return round((d.get("likes", 0) + d.get("comments", 0)) / views * 100, 2) if views else 0.0


def video_row(v: TrendVideo) -> dict:
    return {**v.to_dict(), "engagement": engagement(v)}


def sort_videos(rows: list[dict], by: str) -> list[dict]:
    key = {"views": "views", "views_per_hour": "views_per_hour", "engagement": "engagement"}.get(
        by, "views_per_hour"
    )
    return sorted(rows, key=lambda r: r.get(key, 0), reverse=True)


def channel_report(ch: ChannelInfo, uploads: list[TrendVideo], now: datetime | None = None) -> dict:
    """Báo cáo một kênh từ tối đa 50 video gần nhất."""
    now = now or datetime.now(UTC)
    hours = [0] * 24
    days = [0] * 7
    dates: list[datetime] = []
    for v in uploads:
        dt = _dt(v.published_at)
        if dt is None:
            continue
        local = dt + VN
        hours[local.hour] += 1
        days[local.weekday()] += 1
        dates.append(dt)
    per_week = 0.0
    if len(dates) >= 2:
        span = max((max(dates) - min(dates)).total_seconds() / 86400, 1)
        per_week = round((len(dates) - 1) / span * 7, 1)
    shorts = [v for v in uploads if 0 < v.duration_s <= SHORT_MAX_SECONDS]
    views = [v.views for v in uploads]
    rows = [video_row(v) for v in uploads]
    best_hours = sorted(range(24), key=lambda h: hours[h], reverse=True)[:3]
    return {
        "channel": ch.to_dict(),
        "sample": len(uploads),
        "avg_views": round(sum(views) / len(views)) if views else 0,
        "median_views": round(median(views)) if views else 0,
        "avg_engagement": round(sum(r["engagement"] for r in rows) / len(rows), 2) if rows else 0,
        "uploads_per_week": per_week,
        "shorts_share": round(len(shorts) / len(uploads) * 100) if uploads else 0,
        "avg_short_seconds": round(sum(v.duration_s for v in shorts) / len(shorts))
        if shorts
        else 0,
        "views_per_sub": round(median(views) / ch.subscribers, 2)
        if views and ch.subscribers
        else None,
        "hours_vn": hours,
        "weekdays_vn": days,
        "weekday_labels": WEEKDAYS,
        "best_hours_vn": [h for h in best_hours if hours[h]],
        "best_weekday": WEEKDAYS[max(range(7), key=lambda d: days[d])] if dates else "",
        "top_videos": sort_videos(rows, "views")[:5],
        "audience_estimate": audience_estimate(ch, uploads),
    }


def audience_estimate(ch: ChannelInfo, uploads: list[TrendVideo]) -> dict:
    """KHÔNG phải số liệu nhân khẩu học: YouTube chỉ cho xem độ tuổi / giới tính / quốc gia của
    kênh CỦA BẠN qua YouTube Analytics API. Đây chỉ là suy đoán từ tín hiệu công khai."""
    vi = sum(1 for v in uploads if any(ch_ in v.title.lower() for ch_ in "ăâđêôơưạảấầẩẫậắằẳẵặ"))
    shorts = sum(1 for v in uploads if 0 < v.duration_s <= SHORT_MAX_SECONDS)
    hints = []
    if ch.country:
        hints.append(f"Kênh đăng ký quốc gia: {ch.country}")
    if uploads:
        hints.append(
            f"{round(vi / len(uploads) * 100)}% tiêu đề tiếng Việt → khán giả chủ yếu người Việt"
        )
        hints.append(
            f"{round(shorts / len(uploads) * 100)}% là video ngắn → người xem lướt Shorts"
            if shorts
            else "Chủ yếu video dài → người xem chủ động tìm kiếm"
        )
    return {
        "label": "Ước tính từ tín hiệu công khai",
        "hints": hints,
        "note": "Độ tuổi / giới tính / quốc gia thật chỉ xem được cho kênh của chính bạn "
        "(YouTube Studio hoặc YouTube Analytics API).",
    }


def outliers(
    videos: list[TrendVideo],
    channel_of: dict[str, str],
    chans: dict[str, ChannelInfo],
    min_subs: int = 0,
    max_subs: int = 100_000,
) -> list[dict]:
    """Video có lượt xem vượt xa số người đăng ký của kênh (kênh nhỏ làm nội dung trúng)."""
    out = []
    for v in videos:
        ch = chans.get(channel_of.get(v.video_id, ""))
        if ch is None or ch.hidden_subs:
            continue
        if not (min_subs <= ch.subscribers <= max_subs):
            continue
        ratio = round(v.views / max(ch.subscribers, 1), 1)
        out.append(
            {
                **video_row(v),
                "channel_id": ch.channel_id,
                "channel_url": ch.url,
                "subscribers": ch.subscribers,
                "ratio": ratio,
            }
        )
    return sorted(out, key=lambda r: r["ratio"], reverse=True)


def keyword_report(
    q: str,
    days: int,
    videos: list[TrendVideo],
    total_results: int,
    chans: dict[str, ChannelInfo],
    channel_of: dict[str, str],
    now: datetime | None = None,
) -> dict:
    """Nhu cầu (lượt xem/ngày của các video đứng đầu) và độ cạnh tranh — đều là ước tính."""
    now = now or datetime.now(UTC)
    per_day: list[float] = []
    ages: list[float] = []
    for v in videos:
        dt = _dt(v.published_at)
        age = max((now - dt).total_seconds() / 86400, 0.5) if dt else float(days)
        ages.append(age)
        per_day.append(v.views / age)
    subs = [
        chans[channel_of[v.video_id]].subscribers
        for v in videos
        if channel_of.get(v.video_id) in chans and not chans[channel_of[v.video_id]].hidden_subs
    ]
    med_day = median(per_day) if per_day else 0
    med_subs = median(subs) if subs else 0
    big = sum(1 for s in subs if s >= 100_000)
    # Điểm cạnh tranh 0–100: nhiều kết quả, kênh lớn chiếm top, video top còn mới (dễ bị đè)
    comp = 0.0
    comp += min(total_results / 1_000_000, 1) * 30
    comp += min(math.log10(med_subs + 1) / 6, 1) * 40
    comp += (big / len(subs) * 30) if subs else 0
    demand = min(math.log10(med_day + 1) / 5, 1) * 100
    score = round(demand * 0.6 + (100 - comp) * 0.4)
    level = "cao" if comp >= 66 else "vừa" if comp >= 33 else "thấp"
    return {
        "keyword": q,
        "days": days,
        "sample": len(videos),
        "label": "Ước tính từ top kết quả tìm kiếm công khai",
        "total_results": total_results,
        "demand_views_per_day_median": round(med_day),
        "demand_views_per_day_sum": round(sum(per_day)),
        "competition": round(comp),
        "competition_level": level,
        "median_subs_top": round(med_subs),
        "big_channels_in_top": big,
        "median_age_days": round(median(ages), 1) if ages else 0,
        "opportunity": max(0, min(100, score)),
    }
