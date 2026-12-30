"""Lái tự động (Autopilot): tự lập lịch nội dung tuần, tự tạo video tới bước "Chờ duyệt".

Ý tưởng học từ "campaign planner" của OpenCreative (MIT), viết lại cho ReelAff:
- Lập kế hoạch thuần logic (có test): cân bằng video sản phẩm / nội dung tự do, xoay vòng chủ đề,
  ưu tiên sản phẩm có hoa hồng thật, không lặp sản phẩm quá gần nhau.
- Mỗi ngày (giờ chạy trong cài đặt) tự tạo video cho các ô sắp tới hạn bằng "Tự động tạo video".
- LUẬT CỨNG: không bao giờ tự đăng. Video dừng ở "Chờ duyệt"; chỉ khi NGƯỜI duyệt xong thì mới
  được xếp vào giờ đăng đã lên kế hoạch (vẫn theo giới hạn 2–3 Reel/ngày, khoảng cách tối thiểu).
"""

from __future__ import annotations

import json
import logging
from collections import Counter
from collections.abc import Iterable, Sequence
from dataclasses import dataclass, field
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlmodel import Session, select

from reelaff.models import (
    AutopilotConfig,
    AutoRun,
    Conversion,
    PlanItem,
    Product,
    Reference,
    User,
    Video,
    VideoStatus,
    utcnow,
)
from reelaff.publishing.rules import HARD_DAILY_CAP
from reelaff.publishing.schedule import GOLDEN_TIMES, VN_TZ, aware

log = logging.getLogger(__name__)
TZ = ZoneInfo(VN_TZ)
RECENT_DAYS = 5  # không lặp một sản phẩm trong 5 ngày
OPEN = ("planned", "creating", "review", "approved")

# Chủ đề tự do dự phòng (khi chưa có ý tưởng / mẫu tham khảo): ngắn, trung thực, dễ làm
FREE_SEEDS: dict[str, tuple[str, ...]] = {
    "Vẹt mách mẹo": (
        "Mẹo giữ đồ ăn tươi lâu trong tủ lạnh",
        "Mẹo dọn phòng 10 phút mỗi ngày",
        "Mẹo săn sale không bị mua thừa",
    ),
    "Vẹt giải thích": (
        "Vì sao pin điện thoại chai nhanh",
        "Kem chống nắng SPF và PA khác nhau thế nào",
        "Vì sao nên đọc nhãn thành phần",
    ),
    "Sự thật thú vị": (
        "Sự thật thú vị về giấc ngủ trưa",
        "Sự thật về uống nước buổi sáng",
    ),
    "Hỏi Vẹt đáp": (
        "Có nên mua đồ gia dụng giá rẻ không",
        "Mua online sao cho khỏi bị hớ",
    ),
    "Chuyện mua sắm thông minh": (
        "3 câu tự hỏi trước khi bấm mua",
        "Cách đọc đánh giá sản phẩm cho chuẩn",
    ),
    "Vẹt kể chuyện": ("Chuyện lần đầu Vẹt đi chợ online",),
}


def local_day(moment: datetime) -> date:
    return aware(moment).astimezone(TZ).date()


@dataclass(frozen=True)
class ProductPick:
    id: int
    name: str
    commission: float = 0  # hoa hồng thật đã ghi nhận (VND)
    est_commission: float = 0  # hoa hồng ước tính/1 đơn
    rating: float = 0


@dataclass
class Draft:
    day: date
    slot_at: datetime
    kind: str
    product_id: int | None = None
    topic: str = ""
    pillar: str = ""
    reference_id: int | None = None
    reason: str = ""


@dataclass
class PlanInput:
    start: date
    days: int
    per_day: int
    product_ratio: int
    products: Sequence[ProductPick] = ()
    product_pillars: Sequence[str] = ()
    free_pillars: Sequence[str] = ()
    free_topics: Sequence[tuple[str, str, int | None]] = ()  # (topic, pillar, reference_id)
    taken: Sequence[datetime] = ()  # giờ đã có Reel (đã hẹn / đã đăng)
    existing: dict[date, int] = field(default_factory=dict)  # số ô đã lên kế hoạch mỗi ngày
    recent_products: dict[int, date] = field(default_factory=dict)  # lần gần nhất dùng sản phẩm
    used_topics: Iterable[str] = ()
    min_gap_hours: int = 3
    now: datetime | None = None


def _score(p: ProductPick) -> float:
    return p.commission * 3 + p.est_commission + p.rating * 1000


def day_slots(day: date, count: int) -> list[datetime]:
    """Giờ đăng dự kiến trong ngày (khung giờ vàng), theo thứ tự thời gian."""
    times = sorted(GOLDEN_TIMES[: max(count, 2)])[:count]
    if count > len(times):
        times = times + [time(9, 0)] * (count - len(times))
    return [datetime.combine(day, t, tzinfo=TZ).astimezone(UTC) for t in sorted(times)]


def plan_days(inp: PlanInput) -> list[Draft]:
    """Lập kế hoạch cho `days` ngày từ `start`. Thuần logic.

    - Mỗi ngày tối đa `per_day` ô (trần cứng 3), trừ ô đã lên kế hoạch và giờ đã có Reel.
    - Tỉ lệ sản phẩm / tự do theo `product_ratio` tính dồn (không lệch quá 1 video).
    - Sản phẩm xếp theo điểm (hoa hồng thật > ước tính > đánh giá), không lặp trong 5 ngày.
    - Chủ đề kênh xoay vòng; chủ đề tự do không lặp.
    """
    per_day = max(1, min(inp.per_day, HARD_DAILY_CAP))
    ratio = max(0, min(inp.product_ratio, 100)) / 100
    now = aware(inp.now or utcnow())
    gap = timedelta(hours=inp.min_gap_hours)
    taken = [aware(t) for t in inp.taken]
    ranked = sorted(inp.products, key=_score, reverse=True)
    last_used = dict(inp.recent_products)
    used_topics = {t.strip().lower() for t in inp.used_topics}
    free_queue = [t for t in inp.free_topics if t[0].strip().lower() not in used_topics]
    seeds: list[tuple[str, str, int | None]] = []
    for pillar in inp.free_pillars or tuple(FREE_SEEDS):
        for topic in FREE_SEEDS.get(pillar, ()):
            if topic.lower() not in used_topics:
                seeds.append((topic, pillar, None))
    prod_pillars = list(inp.product_pillars) or ["Vẹt soi giá"]
    counts = Counter[str]()
    out: list[Draft] = []
    pillar_i = 0
    for offset in range(inp.days):
        day = inp.start + timedelta(days=offset)
        room = per_day - inp.existing.get(day, 0)
        room -= sum(1 for t in taken if local_day(t) == day)
        if room <= 0:
            continue
        for slot in day_slots(day, per_day):
            if room <= 0:
                break
            if slot < now + timedelta(minutes=30):
                continue
            if any(abs(t - slot) < gap for t in taken):
                continue
            total = counts["product"] + counts["free"]
            want_product = counts["product"] < int((total + 1) * ratio + 0.5) or not (
                free_queue or seeds
            )
            draft: Draft | None = None
            if want_product and ranked:
                pick = next(
                    (
                        p
                        for p in ranked
                        if p.id not in last_used or (day - last_used[p.id]).days >= RECENT_DAYS
                    ),
                    None,
                )
                if pick is not None:
                    pillar = prod_pillars[pillar_i % len(prod_pillars)]
                    pillar_i += 1
                    why = (
                        f"Đã có hoa hồng {int(pick.commission):,}đ".replace(",", ".")
                        if pick.commission
                        else "Hoa hồng ước tính tốt"
                        if pick.est_commission
                        else "Sản phẩm đã lưu, chưa làm video gần đây"
                    )
                    draft = Draft(day, slot, "product", pick.id, "", pillar, None, why)
                    last_used[pick.id] = day
                    ranked.remove(pick)
                    ranked.append(pick)  # xoay vòng
            if draft is None and (free_queue or seeds):
                topic, pillar, ref = (free_queue or seeds).pop(0)
                why = "Theo mẫu tham khảo đã lưu" if ref else "Nội dung tự do giữ kênh đa dạng"
                draft = Draft(day, slot, "free", None, topic, pillar, ref, why)
            if draft is None:
                continue
            out.append(draft)
            taken.append(slot)
            counts[draft.kind] += 1
            room -= 1
    return out


# ----------------------------------------------------------------- dịch vụ (cơ sở dữ liệu)


def get_config(session: Session, user_id: int) -> AutopilotConfig:
    cfg = session.exec(select(AutopilotConfig).where(AutopilotConfig.user_id == user_id)).first()
    return cfg or AutopilotConfig(user_id=user_id)


def _product_picks(session: Session, user_id: int) -> list[ProductPick]:
    from reelaff.auto import has_real_photo

    earned: Counter[str] = Counter()
    for c in session.exec(select(Conversion).where(Conversion.user_id == user_id)).all():
        earned[c.item_id] += c.commission or 0
    out = []
    for p in session.exec(select(Product).where(Product.user_id == user_id)).all():
        # cần ảnh thật + link tiếp thị (link chỉ để ở bình luận đầu)
        if not has_real_photo(p) or not (p.aff_link or "").startswith("http"):
            continue
        out.append(
            ProductPick(
                p.id,
                p.name,
                commission=float(earned.get(p.shopee_item_id, 0)),
                est_commission=float(p.commission or p.price * (p.commission_rate or 0)),
                rating=p.rating or 0,
            )
        )
    return out


def _free_topics(session: Session, user_id: int) -> list[tuple[str, str, int | None]]:
    from reelaff.models import Idea

    out: list[tuple[str, str, int | None]] = []
    for idea in session.exec(
        select(Idea).where(
            Idea.user_id == user_id,
            Idea.product_id.is_(None),
            Idea.status == "new",
        )
    ).all():
        if idea.topic:
            out.append((idea.topic[:120], idea.pillar, None))
    for ref in session.exec(select(Reference).where(Reference.user_id == user_id)).all():
        if ref.source_kind == "own_video" or not ref.title:
            continue
        out.append((ref_topic(ref)[:120], "", ref.id))
    return out


def ensure_plan(session: Session, user: User, now: datetime | None = None) -> list[PlanItem]:
    """Điền các ô còn trống trong `days_ahead` ngày tới. Không đụng ô đã có."""
    from reelaff.api.brand import get_kit
    from reelaff.api.queue import _taken
    from reelaff.freeform import FREE_PILLARS
    from reelaff.ideas.persona import persona_of

    now = aware(now or utcnow())
    cfg = get_config(session, user.id)
    kit = get_kit(session, user)
    per_day = max(1, min(cfg.per_day, kit.posts_per_day or 2, HARD_DAILY_CAP))
    start = local_day(now)
    items = session.exec(
        select(PlanItem).where(PlanItem.user_id == user.id, PlanItem.day >= start.isoformat())
    ).all()
    existing: Counter[date] = Counter()
    for it in items:
        if it.status != "skipped":
            existing[date.fromisoformat(it.day)] += 1
    since = (start - timedelta(days=RECENT_DAYS)).isoformat()
    recent: dict[int, date] = {}
    used_topics: list[str] = []
    for it in session.exec(
        select(PlanItem).where(PlanItem.user_id == user.id, PlanItem.day >= since)
    ).all():
        if it.product_id:
            d = date.fromisoformat(it.day)
            recent[it.product_id] = max(recent.get(it.product_id, d), d)
        if it.topic:
            used_topics.append(it.topic)
    # giờ đã có Reel: video đã hẹn / đã đăng + ô kế hoạch còn mở
    taken = list(_taken(session, user)) + [
        aware(it.slot_at) for it in items if it.status in OPEN and it.video_id is None
    ]
    persona = persona_of(kit)
    drafts = plan_days(
        PlanInput(
            start=start,
            days=max(1, min(cfg.days_ahead, 14)),
            per_day=per_day,
            product_ratio=cfg.product_ratio,
            products=_product_picks(session, user.id),
            product_pillars=list(persona.pillars),
            free_pillars=list(FREE_PILLARS),
            free_topics=_free_topics(session, user.id),
            taken=taken,
            existing=dict(existing),
            recent_products=recent,
            used_topics=used_topics,
            min_gap_hours=kit.min_gap_hours,
            now=now,
        )
    )
    created = []
    for d in drafts:
        it = PlanItem(
            user_id=user.id,
            day=d.day.isoformat(),
            slot_at=d.slot_at,
            kind=d.kind,
            product_id=d.product_id,
            topic=d.topic,
            pillar=d.pillar,
            reference_id=d.reference_id,
            reason=d.reason,
        )
        session.add(it)
        created.append(it)
    session.commit()
    return created


def sync_items(session: Session, user_id: int) -> None:
    """Cập nhật trạng thái ô theo lần tự động tạo / video tương ứng."""
    items = session.exec(
        select(PlanItem).where(
            PlanItem.user_id == user_id,
            PlanItem.status.in_(("creating", "review", "approved", "scheduled")),
        )
    ).all()
    for it in items:
        before = (it.status, it.video_id, it.error)
        run = session.get(AutoRun, it.auto_run_id) if it.auto_run_id else None
        if run is not None and run.video_id and not it.video_id:
            it.video_id = run.video_id
        if run is not None and run.status in ("failed", "cancelled"):
            it.status, it.error = "failed", run.error or "Tự động tạo video không xong"
        video = session.get(Video, it.video_id) if it.video_id else None
        if video is not None:
            if video.deleted_at is not None:
                it.status = "skipped"
            elif video.status == VideoStatus.PUBLISHED:
                it.status = "published"
            elif video.status == VideoStatus.SCHEDULED:
                it.status = "scheduled"
            elif video.status == VideoStatus.APPROVED:
                it.status = "approved"
            elif video.status == VideoStatus.PENDING_REVIEW:
                it.status = "review"
            elif video.status == VideoStatus.REJECTED:
                it.status = "skipped"
        if (it.status, it.video_id, it.error) != before:
            it.updated_at = utcnow()
            session.add(it)
    session.commit()


def _budget_block(session: Session, user_id: int) -> str | None:
    """Trả lý do dừng nếu đã vượt ngân sách AI tháng (Sổ chi phí AI)."""
    try:
        from reelaff.ledger import budget_state
    except ImportError:  # pragma: no cover
        return None
    st = budget_state(session, user_id)
    if st["over"]:
        return "Đã chạm ngân sách AI tháng này — Lái tự động tạm dừng tạo video mới."
    return None


def create_due(session: Session, user: User, cfg: AutopilotConfig, now: datetime) -> int:
    """Tạo video (Tự động tạo video) cho các ô tới hạn: ngày đăng <= hôm nay + lead_days."""
    from fastapi import HTTPException

    from reelaff.api.auto import AutoIn, new_run, validate_subject

    block = _budget_block(session, user.id)
    if block:
        cfg.last_note = block
        return 0
    until = (local_day(now) + timedelta(days=max(0, cfg.lead_days))).isoformat()
    due = session.exec(
        select(PlanItem)
        .where(
            PlanItem.user_id == user.id,
            PlanItem.status == "planned",
            PlanItem.day <= until,
        )
        .order_by(PlanItem.slot_at)
    ).all()
    made = 0
    for it in due:
        if aware(it.slot_at) < now:
            it.status, it.error = "skipped", "Đã qua giờ đăng dự kiến"
            session.add(it)
            continue
        try:
            body = AutoIn(
                product_id=it.product_id,
                topic=it.topic if it.product_id is None else "",
                series_id=cfg.series_id,
                pillar=it.pillar[:40],
                length=cfg.length if cfg.length in ("short", "medium", "long") else "medium",
                preset=cfg.preset if cfg.preset in ("stickman_story", "auto") else "",
                stock_mode=cfg.stock_mode
                if cfg.stock_mode in ("off", "auto", "pixabay", "pexels")
                else None,
            )
            validate_subject(session, user, body)
            run = new_run(
                session,
                user,
                body,
                batch_id=f"autopilot-{it.day}",
                ref_notes=ref_notes(session, it.reference_id) if it.product_id is None else "",
            )
        except HTTPException as e:
            detail = (
                e.detail if isinstance(e.detail, str) else json.dumps(e.detail, ensure_ascii=False)
            )
            if e.status_code == 409:  # đang quá nhiều video chưa xong: để lần sau
                break
            it.status, it.error = "failed", str(detail)[:300]
            session.add(it)
            continue
        except ValueError as e:
            it.status, it.error = "failed", str(e)[:300]
            session.add(it)
            continue
        it.status, it.auto_run_id, it.updated_at = "creating", run.id, utcnow()
        session.add(it)
        made += 1
    session.commit()
    return made


def schedule_approved(session: Session, user: User, now: datetime) -> int:
    """Video NGƯỜI đã duyệt -> xếp vào giờ đăng của ô (hoặc giờ trống gần nhất). Không đăng ngay."""
    from fastapi import HTTPException

    from reelaff.api.brand import get_kit
    from reelaff.api.queue import _check_publishable, _policy, _taken
    from reelaff.publishing.schedule import ScheduleError

    policy = _policy(get_kit(session, user))
    n = 0
    for it in session.exec(
        select(PlanItem).where(PlanItem.user_id == user.id, PlanItem.status == "approved")
    ).all():
        v = session.get(Video, it.video_id) if it.video_id else None
        if v is None or v.status != VideoStatus.APPROVED or v.scheduled_at:
            continue
        try:
            _check_publishable(session, user, v)
        except HTTPException as e:
            it.error = str(e.detail)[:300]
            session.add(it)
            continue
        taken = _taken(session, user, exclude=v.id)
        when = aware(it.slot_at)
        try:
            policy.check(when, taken, now)
        except ScheduleError:
            slots = policy.suggest(taken, now, count=1)
            if not slots:
                continue
            when = aware(slots[0])
        from reelaff.story import schedule_order_error

        if schedule_order_error(session, v, when):
            continue
        v.scheduled_at = when
        v.status = VideoStatus.SCHEDULED
        v.publish_error = None
        session.add(v)
        it.status, it.slot_at, it.error = "scheduled", when, None
        session.add(it)
        session.commit()
        n += 1
    return n


def run_daily(
    session: Session, user: User, now: datetime | None = None, force: bool = False
) -> dict:
    """Việc hằng ngày của Lái tự động. `force` = bấm "Chạy ngay"."""
    now = aware(now or utcnow())
    cfg = get_config(session, user.id)
    if cfg.id is None:
        session.add(cfg)
    sync_items(session, user.id)
    planned = ensure_plan(session, user, now)
    made = create_due(session, user, cfg, now)
    scheduled = schedule_approved(session, user, now) if cfg.auto_schedule else 0
    cfg.last_run_on = local_day(now).isoformat()
    cfg.last_run_at = now
    if not cfg.last_note.startswith("Đã chạm ngân sách") or made:
        cfg.last_note = (
            f"Thêm {len(planned)} ô kế hoạch, bắt đầu tạo {made} video, "
            f"xếp lịch {scheduled} video đã duyệt."
        )
    session.add(cfg)
    session.commit()
    return {"planned": len(planned), "created": made, "scheduled": scheduled, "forced": force}


def autopilot_tick(session: Session, now: datetime | None = None) -> int:
    """Gọi từ bộ hẹn giờ (30 giây/lần): mỗi tài khoản bật Lái tự động chạy 1 lần/ngày sau giờ chạy;
    giữa các lần chỉ đồng bộ trạng thái + xếp lịch video vừa được duyệt."""
    now = aware(now or utcnow())
    today = local_day(now).isoformat()
    hour = now.astimezone(TZ).hour
    n = 0
    for cfg in session.exec(
        select(AutopilotConfig).where(
            AutopilotConfig.enabled.is_(True),
            AutopilotConfig.paused.is_(False),
        )
    ).all():
        user = session.get(User, cfg.user_id)
        if user is None:
            continue
        try:
            if cfg.last_run_on != today and hour >= cfg.run_hour:
                run_daily(session, user, now)
                n += 1
            else:
                sync_items(session, user.id)
                if cfg.auto_schedule:
                    schedule_approved(session, user, now)
        except Exception:  # noqa: BLE001 — một tài khoản lỗi không chặn tài khoản khác
            session.rollback()
            log.exception("Lỗi Lái tự động (user %s)", cfg.user_id)
    return n


def digest(session: Session, user: User, now: datetime | None = None) -> dict:
    """Tóm tắt cho trang chủ: hôm nay cần duyệt bao nhiêu video, đang tạo, đã hẹn."""
    from reelaff.api.content import user_videos

    now = aware(now or utcnow())
    today = local_day(now)
    videos = user_videos(session, user)
    review = [v for v in videos if v.status == VideoStatus.PENDING_REVIEW and not v.archived]
    scheduled_today = [
        v
        for v in videos
        if v.status == VideoStatus.SCHEDULED
        and v.scheduled_at
        and local_day(v.scheduled_at) == today
    ]
    items = session.exec(
        select(PlanItem).where(PlanItem.user_id == user.id, PlanItem.day >= today.isoformat())
    ).all()
    cfg = get_config(session, user.id)
    return {
        "to_review": len(review),
        "review_ids": [v.id for v in review[:10]],
        "creating": sum(1 for i in items if i.status == "creating"),
        "planned": sum(1 for i in items if i.status == "planned"),
        "scheduled_today": len(scheduled_today),
        "enabled": cfg.enabled,
        "paused": cfg.paused,
        "last_note": cfg.last_note,
    }


def _ref_core(ref):
    from reelaff.references.fidelity import Core, rules_core

    try:
        a = json.loads(ref.analysis_json or "{}")
    except ValueError:
        a = {}
    cached = a.get("core")
    if isinstance(cached, dict):
        try:
            return Core(**{k: v for k, v in cached.items() if k != "_by"})
        except ValueError:
            pass
    return rules_core(ref.transcript, a, ref.title)


def ref_topic(ref) -> str:
    """Chủ đề CỤ THỂ của mẫu (lõi đã rút), không phải "Theo cấu trúc mẫu: …" chung chung."""
    core = _ref_core(ref)
    return core.topic or ref.title


def ref_notes(session: Session, reference_id: int | None) -> str:
    if not reference_id:
        return ""
    ref = session.get(Reference, reference_id)
    if ref is None:
        return ""
    from reelaff.references.fidelity import remix_notes

    return remix_notes(_ref_core(ref), "remix")
