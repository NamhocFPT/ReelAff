"""Bộ "Nghiên cứu" YouTube: video nhiều view theo từ khoá, quét ngách (kênh nhỏ view cao), phân tích
kênh + so sánh 4 kênh, nghiên cứu từ khoá, phân tích video (bình luận, tag, ảnh thu nhỏ), chấm điểm
kịch bản. Chỉ YouTube Data API v3 (dữ liệu công khai) + AI; không cào, không tải video.

Mỗi thao tác báo trước số đơn vị hạn mức, kết quả YouTube giữ 6–12 giờ, mọi kết quả lưu vào lịch sử.
"""

import json
import re
from collections.abc import Callable
from datetime import timedelta
from statistics import median

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlmodel import Session, col, select

from reelaff.api.deps import AppContext, ai_client, ctx, current_user, get_session, load_credentials
from reelaff.api.trends import _status_of, units_today
from reelaff.models import (
    Idea,
    IntegrationProvider,
    Reference,
    ResearchItem,
    TrendCache,
    User,
    utcnow,
)
from reelaff.publishing.schedule import aware
from reelaff.research import metrics
from reelaff.research.ai import (
    analyze_thumbnail,
    overall,
    score_script,
    summarize_comments,
)
from reelaff.trends.youtube import DAILY_QUOTA, ChannelInfo, ResearchClient, YouTubeError

router = APIRouter(prefix="/api/research", tags=["research"])

# đơn vị hạn mức mỗi thao tác (để báo trước trên nút)
COST = {
    "videos": 101,  # search + videos
    "niche": 102,  # search + videos + channels
    "keyword": 102,
    "channel": 3,  # channels + playlistItems + videos
    "compare_each": 3,
    "video": 2,  # videos + commentThreads
}
VIDEO_ID = re.compile(r"^[\w-]{11}$")


def _yt(session: Session, c: AppContext, user: User) -> ResearchClient:
    creds = load_credentials(session, c, user, IntegrationProvider.YOUTUBE)
    if creds is None:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Chưa có khoá YouTube Data API. Vào Cài đặt → Kết nối → YouTube để thêm.",
        )
    return ResearchClient(creds.secret, c.http_factory())


def _cached(
    session: Session,
    c: AppContext,
    user: User,
    key: str,
    hours: int,
    refresh: bool,
    fetch: Callable[[ResearchClient], dict],
) -> tuple[dict, bool, int]:
    """(kết quả, lấy từ bộ nhớ đệm?, đơn vị đã tiêu). Đơn vị được ghi kể cả khi lỗi giữa chừng."""
    key = f"r:{key}"
    now = utcnow()
    row = session.exec(
        select(TrendCache)
        .where(TrendCache.user_id == user.id, TrendCache.key == key)
        .order_by(col(TrendCache.fetched_at).desc())
    ).first()
    if row and not refresh and aware(row.fetched_at) > aware(now) - timedelta(hours=hours):
        return json.loads(row.payload_json), True, 0
    yt = _yt(session, c, user)
    try:
        data = fetch(yt)
    except YouTubeError as e:
        if yt.units:
            session.add(TrendCache(user_id=user.id, key=f"error:{key}", units=yt.units))
            session.commit()
        raise HTTPException(_status_of(e), str(e)) from None
    session.add(
        TrendCache(
            user_id=user.id,
            key=key,
            payload_json=json.dumps(data, ensure_ascii=False),
            units=yt.units,
            fetched_at=now,
        )
    )
    session.commit()
    return data, False, yt.units


def _save(
    session: Session, user: User, kind: str, title: str, query: str, summary: str, data, units: int
) -> int:
    item = ResearchItem(
        user_id=user.id,
        kind=kind,
        title=title[:200],
        query=query[:200],
        summary=summary[:300],
        payload_json=json.dumps(data, ensure_ascii=False),
        units=units,
    )
    session.add(item)
    session.commit()
    session.refresh(item)
    return item.id  # type: ignore[return-value]


def _out(session, user, data, cached: bool, units: int, history_id: int | None) -> dict:
    return {
        **data,
        "cached": cached,
        "units_used": units,
        "units_today": units_today(session, user),
        "daily_quota": DAILY_QUOTA,
        "history_id": history_id,
    }


def _chan(d: dict) -> ChannelInfo:
    return ChannelInfo(**d)


@router.get("/options")
def options(
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    return {
        "connected": load_credentials(session, c, user, IntegrationProvider.YOUTUBE) is not None,
        "ai": ai_client(session, c, user) is not None,
        "gemini": load_credentials(session, c, user, IntegrationProvider.GEMINI) is not None,
        "cost": COST,
        "units_today": units_today(session, user),
        "daily_quota": DAILY_QUOTA,
    }


# ---------------------------------------------------------------- 1. video nhiều view theo từ khoá


@router.get("/videos")
def top_videos(
    q: str = Query(min_length=1, max_length=100),
    days: int = Query(7, ge=1, le=90),
    shorts: bool = True,
    sort: str = Query("views", pattern="^(views|views_per_hour|engagement)$"),
    refresh: bool = False,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    q = " ".join(q.split())

    def fetch(yt: ResearchClient) -> dict:
        ids, total = yt.search_ids(q, days=days, shorts=shorts, limit=50)
        vids, _ = yt.videos_by_ids(ids)
        if shorts:
            vids = [v for v in vids if v.is_short]
        return {"items": [metrics.video_row(v) for v in vids], "total_results": total}

    data, cached, units = _cached(
        session, c, user, f"videos:{days}:{int(shorts)}:{q.lower()}", 6, refresh, fetch
    )
    data = {**data, "items": metrics.sort_videos(data["items"], sort)}
    hid = _save(
        session,
        user,
        "videos",
        f"Video nhiều view: {q}",
        q,
        f"{len(data['items'])} video",
        data,
        units,
    )
    return _out(session, user, data, cached, units, hid)


# ---------------------------------------------------------------- 2. quét ngách


@router.get("/niche")
def niche(
    q: str = Query(min_length=1, max_length=100),
    days: int = Query(30, ge=1, le=90),
    shorts: bool = True,
    min_subs: int = Query(0, ge=0),
    max_subs: int = Query(100_000, ge=0),
    refresh: bool = False,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    q = " ".join(q.split())

    def fetch(yt: ResearchClient) -> dict:
        ids, _ = yt.search_ids(q, days=days, shorts=shorts, limit=50, order="viewCount")
        vids, channel_of = yt.videos_by_ids(ids)
        if shorts:
            vids = [v for v in vids if v.is_short]
        chans = yt.channels(sorted({ch for ch in channel_of.values() if ch}))
        return {
            "videos": [v.to_dict() for v in vids],
            "channel_of": channel_of,
            "channels": [ch.to_dict() for ch in chans],
        }

    raw, cached, units = _cached(
        session, c, user, f"niche:{days}:{int(shorts)}:{q.lower()}", 12, refresh, fetch
    )
    from reelaff.trends.youtube import TrendVideo

    vids = [TrendVideo(**v) for v in raw["videos"]]
    chans = {d["channel_id"]: _chan(d) for d in raw["channels"]}
    rows = metrics.outliers(vids, raw["channel_of"], chans, min_subs, max_subs)
    # gom theo kênh: kênh nhỏ có nhiều video trúng
    by_ch: dict[str, dict] = {}
    for r in rows:
        ch = chans[r["channel_id"]]
        e = by_ch.setdefault(
            ch.channel_id,
            {**ch.to_dict(), "hits": 0, "best_ratio": 0.0, "best_views": 0, "ratios": []},
        )
        e["hits"] += 1
        e["ratios"].append(r["ratio"])
        e["best_ratio"] = max(e["best_ratio"], r["ratio"])
        e["best_views"] = max(e["best_views"], r["views"])
    channels = sorted(
        ({**e, "median_ratio": round(median(e.pop("ratios")), 1)} for e in by_ch.values()),
        key=lambda e: e["best_ratio"],
        reverse=True,
    )
    data = {"keyword": q, "videos": rows[:30], "channels": channels[:20]}
    hid = _save(
        session, user, "niche", f"Quét ngách: {q}", q,
        f"{len(channels)} kênh nhỏ, {len(rows)} video vượt sub", data, units,
    )  # fmt: skip
    return _out(session, user, data, cached, units, hid)


# ---------------------------------------------------------------- 3–4. kênh + so sánh


def _channel_data(session, c, user, ref: str, refresh: bool) -> tuple[dict, bool, int]:
    ref = ref.strip()

    def fetch(yt: ResearchClient) -> dict:
        ch = yt.channel_by_ref(ref)
        ups = yt.recent_uploads(ch.uploads, 50) if ch.uploads else []
        return {"channel": ch.to_dict(), "uploads": [v.to_dict() for v in ups]}

    from reelaff.trends.youtube import parse_channel_ref

    parsed = parse_channel_ref(ref)
    key = f"{parsed[0]}:{parsed[1]}" if parsed else ref
    return _cached(session, c, user, f"channel:{key.lower()}", 12, refresh, fetch)


def _report(raw: dict) -> dict:
    from reelaff.trends.youtube import TrendVideo

    return metrics.channel_report(_chan(raw["channel"]), [TrendVideo(**v) for v in raw["uploads"]])


@router.get("/channel")
def channel(
    ref: str = Query(min_length=3, max_length=200),
    refresh: bool = False,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    raw, cached, units = _channel_data(session, c, user, ref, refresh)
    rep = _report(raw)
    ch = rep["channel"]
    hid = _save(
        session, user, "channel", f"Kênh: {ch['title']}", ref,
        f"{ch['subscribers']:,} sub · {rep['uploads_per_week']} video/tuần".replace(",", "."),
        rep, units,
    )  # fmt: skip
    return _out(session, user, rep, cached, units, hid)


@router.get("/compare")
def compare(
    refs: str = Query(min_length=3, max_length=900),
    refresh: bool = False,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    items = [r.strip() for r in re.split(r"[\n,]+", refs) if r.strip()]
    if not 2 <= len(items) <= 4:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "So sánh từ 2 tới 4 kênh")
    reports, used, all_cached = [], 0, True
    for r in items:
        raw, cached, units = _channel_data(session, c, user, r, refresh)
        reports.append(_report(raw))
        used += units
        all_cached = all_cached and cached
    data = {"channels": reports}
    names = ", ".join(rep["channel"]["title"] for rep in reports)
    hid = _save(
        session, user, "compare", f"So sánh: {names}", refs, f"{len(reports)} kênh", data, used
    )
    return _out(session, user, data, all_cached, used, hid)


# ---------------------------------------------------------------- 5. từ khoá


@router.get("/keyword")
def keyword(
    q: str = Query(min_length=1, max_length=100),
    days: int = Query(30, ge=7, le=90),
    shorts: bool = True,
    refresh: bool = False,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    q = " ".join(q.split())

    def fetch(yt: ResearchClient) -> dict:
        ids, total = yt.search_ids(q, days=days, shorts=shorts, limit=50, order="viewCount")
        vids, channel_of = yt.videos_by_ids(ids)
        chans = yt.channels(sorted({ch for ch in channel_of.values() if ch}))
        return {
            "videos": [v.to_dict() for v in vids],
            "channel_of": channel_of,
            "channels": [ch.to_dict() for ch in chans],
            "total": total,
        }

    raw, cached, units = _cached(
        session, c, user, f"keyword:{days}:{int(shorts)}:{q.lower()}", 12, refresh, fetch
    )
    from reelaff.trends.youtube import TrendVideo

    vids = [TrendVideo(**v) for v in raw["videos"]]
    chans = {d["channel_id"]: _chan(d) for d in raw["channels"]}
    rep = metrics.keyword_report(q, days, vids, raw["total"], chans, raw["channel_of"])
    rep["top_videos"] = metrics.sort_videos([metrics.video_row(v) for v in vids], "views")[:10]
    hid = _save(
        session, user, "keyword", f"Từ khoá: {q}", q,
        f"cơ hội {rep['opportunity']}/100 · cạnh tranh {rep['competition_level']}", rep, units,
    )  # fmt: skip
    return _out(session, user, rep, cached, units, hid)


# ---------------------------------------------------------------- 7. video: bình luận, tag, ảnh


def video_id_of(ref: str) -> str | None:
    ref = ref.strip()
    if VIDEO_ID.match(ref):
        return ref
    from reelaff.references.analysis import youtube_url

    url = youtube_url(ref)
    return url.rsplit("v=", 1)[-1][:11] if url else None


THUMB_HOSTS = {"i.ytimg.com", "i9.ytimg.com", "img.youtube.com"}


@router.get("/video")
def video(
    ref: str = Query(min_length=11, max_length=300),
    ai: bool = True,
    refresh: bool = False,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    vid = video_id_of(ref)
    if not vid:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "Không nhận ra link video YouTube"
        )

    def fetch(yt: ResearchClient) -> dict:
        v, raw = yt.video_details(vid)
        return {"video": metrics.video_row(v), "raw": raw, "comments": yt.comments(vid, 50)}

    data, cached, units = _cached(session, c, user, f"video:{vid}", 12, refresh, fetch)
    out = {
        "video": data["video"],
        "tags": data["raw"]["tags"],
        "description": data["raw"]["description"],
        "comments": sorted(data["comments"], key=lambda x: -x["likes"])[:20],
        "comment_insight": None,
        "thumbnail": None,
        "ai_note": "",
    }
    llm = ai_client(session, c, user) if ai else None
    if ai and llm is None:
        out["ai_note"] = "Thêm khoá Gemini hoặc Claude để AI tóm tắt bình luận và đọc ảnh thu nhỏ."
    if llm is not None:
        title = data["video"]["title"]
        if data["comments"]:
            try:
                out["comment_insight"] = summarize_comments(
                    llm, title, data["comments"]
                ).model_dump()
            except Exception as e:  # noqa: BLE001
                out["ai_note"] = f"AI chưa tóm tắt được bình luận ({str(e)[:120]})."
        thumb = data["raw"].get("thumb_hd", "")
        from urllib.parse import urlparse

        if thumb and urlparse(thumb).hostname in THUMB_HOSTS and llm.provider == "gemini":
            try:
                r = c.http_factory().get(thumb, timeout=15)
                if r.status_code == 200 and len(r.content) < 3_000_000:
                    mime = r.headers.get("content-type", "image/jpeg").split(";")[0]
                    out["thumbnail"] = analyze_thumbnail(llm, r.content, mime, title).model_dump()
            except Exception as e:  # noqa: BLE001
                out["ai_note"] = (
                    out["ai_note"] + f" Chưa đọc được ảnh thu nhỏ ({str(e)[:80]})."
                ).strip()
        elif thumb and llm.provider != "gemini":
            out["ai_note"] = (out["ai_note"] + " Đọc ảnh thu nhỏ cần Gemini.").strip()
    hid = _save(
        session, user, "video", f"Video: {data['video']['title']}", ref,
        f"{data['video']['views']:,} view · {len(out['tags'])} tag".replace(",", "."), out, units,
    )  # fmt: skip
    return _out(session, user, out, cached, units, hid)


# ---------------------------------------------------------------- 6. chấm điểm kịch bản


class ScoreIn(BaseModel):
    script: str = Field(default="", max_length=8000)
    title: str = Field(default="", max_length=200)
    reference_id: int | None = None


@router.post("/score")
def score(
    body: ScoreIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    script, title = body.script.strip(), body.title.strip()
    if body.reference_id is not None:
        ref = session.get(Reference, body.reference_id)
        if ref is None or ref.user_id != user.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy mẫu tham khảo")
        title = title or ref.title
        script = script or ref.transcript or _ref_outline(ref)
    if len(script) < 20:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Kịch bản quá ngắn để chấm")
    llm = ai_client(session, c, user)
    if llm is None:
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Chấm điểm cần khoá Gemini hoặc Claude (Cài đặt → Kết nối)."
        )
    try:
        sc = score_script(llm, script, title)
    except Exception as e:  # noqa: BLE001
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY, f"AI chưa chấm được: {str(e)[:160]}"
        ) from None
    data = {**sc.model_dump(), "overall": overall(sc), "provider": llm.provider}
    hid = _save(
        session, user, "score", f"Chấm điểm: {title or script[:40]}", title,
        f"{data['overall']}/10 · mở đầu {sc.hook.score}/10", data, 0,
    )  # fmt: skip
    return {**data, "history_id": hid}


def _ref_outline(ref: Reference) -> str:
    try:
        a = json.loads(ref.analysis_json or "{}")
    except ValueError:
        return ""
    parts = [a.get("hook", ""), *[s.get("summary", "") for s in a.get("structure", []) or []]]
    return "\n".join(p for p in parts if isinstance(p, str) and p)


# ---------------------------------------------------------------- ý tưởng → Lái tự động


class IdeasIn(BaseModel):
    topics: list[str] = Field(min_length=1, max_length=10)
    source: str = Field(default="", max_length=200)


@router.post("/ideas")
def add_ideas(
    body: IdeasIn, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    """Lưu chủ đề thành Ý tưởng nội dung tự do — Lái tự động lấy ý tưởng "mới" làm chủ đề."""
    have = {
        i.topic.strip().lower()
        for i in session.exec(select(Idea).where(Idea.user_id == user.id, Idea.status == "new"))
    }
    added = []
    for t in body.topics:
        t = " ".join(t.split())[:120]
        if len(t) < 4 or t.lower() in have:
            continue
        have.add(t.lower())
        idea = Idea(
            user_id=user.id,
            topic=t,
            hook=t,
            angle="",
            script_json="[]",
            why=f"Từ Nghiên cứu YouTube{': ' + body.source if body.source else ''}"[:300],
            source="research",
        )
        session.add(idea)
        added.append(t)
    session.commit()
    return {"added": added, "skipped": len(body.topics) - len(added)}


# ---------------------------------------------------------------- lịch sử


def _item_out(it: ResearchItem, full: bool = False) -> dict:
    out = {
        "id": it.id,
        "kind": it.kind,
        "title": it.title,
        "query": it.query,
        "summary": it.summary,
        "units": it.units,
        "created_at": aware(it.created_at).isoformat(),
    }
    if full:
        out["data"] = json.loads(it.payload_json or "{}")
    return out


@router.get("/history")
def history(
    kind: str = Query("", max_length=20),
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> list[dict]:
    stmt = select(ResearchItem).where(ResearchItem.user_id == user.id)
    if kind:
        stmt = stmt.where(ResearchItem.kind == kind)
    rows = session.exec(stmt.order_by(col(ResearchItem.created_at).desc()).limit(100)).all()
    return [_item_out(r) for r in rows]


def _owned(session: Session, user: User, item_id: int) -> ResearchItem:
    it = session.get(ResearchItem, item_id)
    if it is None or it.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy mục nghiên cứu")
    return it


@router.get("/history/{item_id}")
def history_item(
    item_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    return _item_out(_owned(session, user, item_id), full=True)


@router.delete("/history/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_item(
    item_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> None:
    session.delete(_owned(session, user, item_id))
    session.commit()
