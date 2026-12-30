"""Kho video + Hàng đợi đăng + tiến trình từng video + danh sách việc cần làm khi mới dùng.

Luật cứng: chỉ đăng video NGƯỜI đã duyệt; tối đa 2–3 Reel/ngày; link tiếp thị chỉ ở bình luận
đầu tiên (caption không được chứa link); chưa kết nối Fanpage thì không đăng gì cả.
"""

import json
import re
import shutil
from datetime import datetime
from pathlib import Path

import httpx
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlalchemy.exc import IntegrityError
from sqlmodel import Session, select

from reelaff.api.brand import get_kit
from reelaff.api.content import _product_names, _video_out, user_videos
from reelaff.api.deps import AppContext, ctx, current_user, get_session, load_credentials
from reelaff.api.ideas import compose_post
from reelaff.api.storyboard import owned_video
from reelaff.freeform import has_affiliate
from reelaff.models import (
    AutoRun,
    BrandKit,
    Integration,
    IntegrationProvider,
    Job,
    JobStatus,
    Reference,
    Scene,
    SceneStatus,
    User,
    Video,
    VideoStatus,
    utcnow,
)
from reelaff.publishing.facebook import FacebookGraphClient
from reelaff.publishing.rules import HARD_DAILY_CAP, PublishPolicy, PublishRefusedError
from reelaff.publishing.schedule import ScheduleError, SchedulePolicy, aware
from reelaff.publishing.scheduler import friendly_error
from reelaff.publishing.service import PublishingService
from reelaff.storyboard.pipeline import ordered_scenes
from reelaff.workflow import summarize, video_steps

router = APIRouter(prefix="/api", tags=["queue"])

LINK = re.compile(r"https?://|www\.|\bshp\.ee\b|\bs\.shopee\.vn\b|\bshopee\.vn/", re.IGNORECASE)
TAKEN = (VideoStatus.SCHEDULED, VideoStatus.PUBLISHED)


def _bad(msg: str, code: int = status.HTTP_409_CONFLICT) -> HTTPException:
    return HTTPException(code, msg)


def default_publisher_factory(c: AppContext):
    def make(page_id: str, token: str):
        http = c.http_factory()
        http.timeout = httpx.Timeout(300)  # tải video lên có thể lâu
        return FacebookGraphClient(page_id, token, c.settings.fb_graph_version, http=http)

    return make


def publisher_for(c: AppContext):
    """(session, user) -> publisher, hoặc None khi chưa kết nối Fanpage."""
    factory = c.publisher_factory or default_publisher_factory(c)

    def get(session: Session, user: User):
        creds = load_credentials(session, c, user, IntegrationProvider.FACEBOOK)
        if not creds or not creds.public_id or not creds.secret:
            return None
        return factory(creds.public_id, creds.secret)

    return get


def _policy(kit: BrandKit) -> SchedulePolicy:
    per_day = min(max(kit.posts_per_day or 2, 1), HARD_DAILY_CAP)
    return SchedulePolicy(posts_per_day=per_day, min_gap_hours=kit.min_gap_hours)


def _taken(session: Session, user: User, exclude: int | None = None) -> list[datetime]:
    out = []
    for v in user_videos(session, user, include_deleted=True):  # bài đã đăng vẫn tính giới hạn/ngày
        if v.id == exclude or v.status not in TAKEN:
            continue
        t = v.published_at if v.status == VideoStatus.PUBLISHED else v.scheduled_at
        if t:
            out.append(aware(t))
    return out


def _facebook(session: Session, c: AppContext, user: User) -> dict:
    creds = load_credentials(session, c, user, IntegrationProvider.FACEBOOK)
    row = session.exec(
        select(Integration).where(
            Integration.user_id == user.id, Integration.provider == IntegrationProvider.FACEBOOK
        )
    ).first()
    return {
        "connected": bool(creds),
        "name": (row.display_name if row else None) or "",
        "status": row.last_status if row else None,
    }


# ---------------- Tiến trình + việc cần làm ----------------


@router.get("/videos/{video_id}/workflow")
def workflow(
    video_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    video, _ = owned_video(session, user, video_id)
    return summarize(video_steps(video, ordered_scenes(session, video.id)))


@router.get("/onboarding")
def onboarding(
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    kit = session.exec(select(BrandKit).where(BrandKit.user_id == user.id)).first()
    rows = {
        r.provider: r
        for r in session.exec(select(Integration).where(Integration.user_id == user.id)).all()
    }

    def connected(p: IntegrationProvider) -> bool:
        r = rows.get(p)
        return bool(r and r.last_status != "error") or (
            r is None and load_credentials(session, c, user, p) is not None
        )

    has_video = bool(user_videos(session, user))
    items = [
        (
            "account",
            "Tạo tài khoản",
            True,
            False,
            "/settings?tab=account#profile",
            "Bạn đã đăng nhập.",
        ),
        (
            "channel",
            "Hồ sơ kênh",
            kit is not None,
            False,
            "/settings?tab=brand#channel",
            "Tên Fanpage, giọng văn, câu mở đầu / kết, chủ đề: AI viết theo các thông tin này.",
        ),
        (
            "brand",
            "Bộ nhận diện",
            kit is not None,
            False,
            "/settings?tab=brand#brand-kit",
            "Màu và linh vật Vẹt dùng trong video.",
        ),
        (
            "facebook",
            "Kết nối Fanpage",
            connected(IntegrationProvider.FACEBOOK),
            False,
            "/settings?tab=connections#facebook",
            "Bắt buộc để tự đăng Reels. Chưa kết nối thì video chỉ nằm trong hàng đợi, không đăng.",
        ),
        (
            "shopee",
            "Kết nối Shopee",
            connected(IntegrationProvider.SHOPEE),
            True,
            "/settings?tab=connections#shopee",
            "Tuỳ chọn: tìm sản phẩm, tạo link tiếp thị, báo cáo hoa hồng.",
        ),
        (
            "anthropic",
            "Khoá AI (Gemini / Claude)",
            connected(IntegrationProvider.GEMINI) or connected(IntegrationProvider.ANTHROPIC),
            True,
            "/settings?tab=connections#gemini",
            "Tuỳ chọn: AI lên ý tưởng, viết kịch bản, tự động tạo video. Gemini có gói miễn phí. "
            "Chưa có thì dùng mẫu có sẵn.",
        ),
        (
            "stock",
            "Khoá Pexels / Pixabay",
            connected(IntegrationProvider.PEXELS) or connected(IntegrationProvider.PIXABAY),
            True,
            "/settings?tab=video#pexels",
            "Tuỳ chọn: video/ảnh nền miễn phí cho từng cảnh.",
        ),
        (
            "first_video",
            "Tạo video đầu tiên",
            has_video,
            False,
            "/videos/free",
            "Video tự do không cần sản phẩm; video sản phẩm cần lưu sản phẩm trước.",
        ),
    ]
    out = [
        {"key": k, "label": label, "done": done, "optional": opt, "href": href, "hint": hint}
        for k, label, done, opt, href, hint in items
    ]
    req = [i for i in out if not i["optional"]]
    return {
        "items": out,
        "done_required": sum(i["done"] for i in req),
        "total_required": len(req),
        "complete": all(i["done"] for i in req),
    }


# ---------------- Kho video: nhân bản, lưu trữ, xoá ----------------


@router.post("/videos/{video_id}/duplicate", status_code=status.HTTP_201_CREATED)
def duplicate(
    video_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    """Tạo bản mới từ video cũ: giữ kịch bản + phân cảnh, xoá kết quả, về bản nháp."""
    src, product = owned_video(session, user, video_id)
    keep = {
        "product_id",
        "user_id",
        "kind",
        "topic",
        "setting",
        "use_friend",
        "friend_voice",
        "idea_id",
        "caption",
        "voice",
        "template",
        "aspect",
        "script_text",
        "split_source",
    }
    copy = Video(**{k: getattr(src, k) for k in keep}, title=f"{src.title} (bản mới)")
    copy.user_id = copy.user_id or user.id
    copy.parent_id = src.id
    session.add(copy)
    session.flush()
    for s in ordered_scenes(session, src.id):
        data = s.model_dump(
            exclude={
                "id",
                "video_id",
                "approved",
                "status",
                "error",
                "attempts",
                "audio_path",
                "audio_duration",
                "timing_json",
                "timing_source",
                "preview_path",
                "started_at",
                "finished_at",
                "updated_at",
            }
        )
        session.add(Scene(**data, video_id=copy.id, status=SceneStatus.DRAFT))
    session.commit()
    session.refresh(copy)
    return _video_out(copy, {product.id: product.name} if product else {}, session)


def _set_archived(session: Session, user: User, video_id: int, value: bool) -> dict:
    video, product = owned_video(session, user, video_id)
    if value and video.status in (VideoStatus.RENDERING, VideoStatus.SCHEDULED):
        raise _bad("Bỏ lịch đăng / đợi dựng xong trước khi lưu trữ video này.")
    video.archived = value
    session.add(video)
    session.commit()
    session.refresh(video)
    return _video_out(video, {product.id: product.name} if product else {}, session)


@router.post("/videos/{video_id}/archive")
def archive(
    video_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    return _set_archived(session, user, video_id, True)


@router.post("/videos/{video_id}/unarchive")
def unarchive(
    video_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    return _set_archived(session, user, video_id, False)


def remove_video(session: Session, video: Video, media_root: Path | None) -> str:
    """Xoá video khỏi ReelAff trong một giao dịch. Trả "deleted" hoặc "hidden".

    - Đang dựng / đang tạo cảnh: từ chối (lỗi rõ ràng) để không cắt ngang tác vụ.
    - Đang chờ đăng theo lịch: huỷ lịch rồi xoá.
    - Đã đăng lên Fanpage: KHÔNG xoá bài trên Facebook; xoá cảnh + file trên máy, giữ bản ghi
      (ẩn khỏi mọi danh sách) để báo cáo và giới hạn bài/ngày vẫn đúng.
    - Còn lại: xoá hẳn bản ghi.
    """
    if video.status == VideoStatus.RENDERING:
        raise _bad("Video đang dựng. Đợi dựng xong (hoặc lỗi) rồi xoá.")
    scenes = ordered_scenes(session, video.id)
    if any(
        s.status not in (SceneStatus.DRAFT, SceneStatus.DONE, SceneStatus.FAILED) for s in scenes
    ):
        raise _bad("Có cảnh đang được tạo giọng / ảnh. Đợi xong rồi xoá.")
    scene_ids = {s.id for s in scenes}
    for j in session.exec(select(Job)).all():
        try:
            payload = json.loads(j.payload_json or "{}")
        except ValueError:
            payload = {}
        if payload.get("video_id") == video.id or payload.get("scene_id") in scene_ids:
            if j.status == JobStatus.RUNNING:
                raise _bad("Video đang có tác vụ chạy. Đợi xong rồi xoá.")
            session.delete(j)
    for s in scenes:
        session.delete(s)
    # Bản ghi khác trỏ tới video: giữ bản ghi, bỏ liên kết
    for run in session.exec(select(AutoRun).where(AutoRun.video_id == video.id)).all():
        run.video_id = None
        session.add(run)
    for ref in session.exec(select(Reference).where(Reference.video_id == video.id)).all():
        ref.video_id = None
        session.add(ref)
    for child in session.exec(select(Video).where(Video.parent_id == video.id)).all():
        child.parent_id = None
        session.add(child)
    published = video.status == VideoStatus.PUBLISHED or bool(
        video.published_at or video.fb_video_id
    )
    if published:
        video.deleted_at = utcnow()
        video.archived = True
        video.render_path = None
        video.scheduled_at = None if video.status != VideoStatus.PUBLISHED else video.scheduled_at
        session.add(video)
        result = "hidden"
    else:
        session.delete(video)
        result = "deleted"
    session.flush()
    if media_root is not None:
        shutil.rmtree(media_root / "videos" / str(video.id), ignore_errors=True)
    return result


@router.delete("/videos/{video_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_video(
    video_id: int,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> None:
    """Xoá video khỏi ReelAff (video đã đăng: bài trên Facebook vẫn còn)."""
    video, _ = owned_video(session, user, video_id)
    try:
        remove_video(session, video, c.pipeline.media_root if c.pipeline else None)
        session.commit()
    except IntegrityError as e:
        session.rollback()
        raise _bad(
            "Không xoá được vì video còn liên kết với dữ liệu khác. Thử lưu trữ thay vì xoá."
        ) from e


class BulkDeleteIn(BaseModel):
    ids: list[int] = Field(min_length=1, max_length=200)


@router.post("/videos/bulk-delete")
def bulk_delete(
    body: BulkDeleteIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    """Xoá nhiều video; video nào không xoá được thì báo lý do riêng, các video khác vẫn xoá."""
    done, failed = [], []
    for vid in dict.fromkeys(body.ids):
        try:
            video, _ = owned_video(session, user, vid)
            with session.begin_nested():
                remove_video(session, video, c.pipeline.media_root if c.pipeline else None)
            done.append(vid)
        except HTTPException as e:
            failed.append({"id": vid, "reason": str(e.detail)})
        except IntegrityError:
            failed.append({"id": vid, "reason": "Còn liên kết với dữ liệu khác"})
    session.commit()
    return {"deleted": done, "failed": failed}


# ---------------- Hàng đợi đăng ----------------


class QueueSettingsIn(BaseModel):
    paused: bool | None = None
    posts_per_day: int | None = Field(default=None, ge=1, le=HARD_DAILY_CAP)
    min_gap_hours: int | None = Field(default=None, ge=0, le=12)


class PostIn(BaseModel):
    caption: str | None = Field(default=None, max_length=2200)


class ScheduleIn(BaseModel):
    scheduled_at: datetime


def _queue_item(session: Session, user: User, v: Video, names: dict) -> dict:
    product = None
    if v.product_id:
        from reelaff.models import Product

        product = session.get(Product, v.product_id)
    draft = compose_post(session, user, v, product)
    item = _video_out(v, names, session)
    item["post"] = {
        "caption": v.post_caption or draft["caption"],
        "edited": bool(v.post_caption),
        "first_comment": draft["first_comment"],
        "affiliate": has_affiliate(v, product),
        "has_link": draft["has_link"],
    }
    return item


@router.get("/queue")
def queue(
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    kit = get_kit(session, user)
    policy = _policy(kit)
    names = _product_names(session, user)
    rows = [v for v in user_videos(session, user) if not v.archived]

    def pick(*sts):
        return [_queue_item(session, user, v, names) for v in rows if v.status in sts]

    now = utcnow()
    scheduled = sorted(pick(VideoStatus.SCHEDULED), key=lambda x: str(x["scheduled_at"]))
    published = sorted(
        pick(VideoStatus.PUBLISHED), key=lambda x: str(x["published_at"]), reverse=True
    )
    today = policy.local_day(now)
    used_today = sum(1 for t in _taken(session, user) if policy.local_day(t) == today)
    return {
        "paused": kit.queue_paused,
        "posts_per_day": policy.posts_per_day,
        "min_gap_hours": policy.min_gap_hours,
        "hard_cap": HARD_DAILY_CAP,
        "today": {"used": used_today, "limit": policy.posts_per_day},
        "facebook": _facebook(session, c, user),
        "timezone": policy.timezone,
        "suggested_slots": [t.isoformat() for t in policy.suggest(_taken(session, user), now)],
        "review": pick(VideoStatus.PENDING_REVIEW),
        "ready": pick(VideoStatus.APPROVED),
        "scheduled": scheduled,
        "published": published[:20],
        "failed": pick(VideoStatus.FAILED),
    }


@router.put("/queue/settings")
def queue_settings(
    body: QueueSettingsIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    kit = get_kit(session, user)
    if body.paused is not None:
        kit.queue_paused = body.paused
    if body.posts_per_day is not None:
        kit.posts_per_day = body.posts_per_day
    if body.min_gap_hours is not None:
        kit.min_gap_hours = body.min_gap_hours
    kit.updated_at = utcnow()
    session.add(kit)
    session.commit()
    return {
        "paused": kit.queue_paused,
        "posts_per_day": kit.posts_per_day,
        "min_gap_hours": kit.min_gap_hours,
    }


@router.patch("/videos/{video_id}/post")
def edit_post(
    video_id: int,
    body: PostIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    """Sửa caption đăng kèm (không được chứa link). Gửi caption rỗng/None = dùng lại nháp."""
    video, _ = owned_video(session, user, video_id)
    if video.status == VideoStatus.PUBLISHED:
        raise _bad("Video đã đăng, không sửa caption ở đây được nữa.")
    text = (body.caption or "").strip()
    if text and LINK.search(text):
        raise _bad(
            "Caption không được chứa link. Link tiếp thị tự đăng ở bình luận đầu tiên.",
            status.HTTP_422_UNPROCESSABLE_CONTENT,
        )
    video.post_caption = text or None
    session.add(video)
    session.commit()
    return _queue_item(session, user, video, _product_names(session, user))


def _check_publishable(session: Session, user: User, video: Video) -> None:
    if video.archived:
        raise _bad("Video đang lưu trữ. Bỏ lưu trữ trước.")
    if not video.render_path:
        raise _bad("Video chưa dựng xong.")
    product = None
    if video.product_id:
        from reelaff.models import Product

        product = session.get(Product, video.product_id)
    if product is not None and not (product.aff_link or "").startswith("http"):
        raise _bad("Sản phẩm chưa có link tiếp thị. Thêm link ở trang Sản phẩm rồi lên lịch.")


@router.post("/videos/{video_id}/schedule")
def schedule(
    video_id: int,
    body: ScheduleIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    video, _ = owned_video(session, user, video_id)
    if video.status not in (VideoStatus.APPROVED, VideoStatus.SCHEDULED, VideoStatus.FAILED):
        raise _bad("Chỉ lên lịch được video đã duyệt.")
    if video.status == VideoStatus.FAILED and not video.approved_at:
        raise _bad("Chỉ lên lịch được video đã duyệt.")
    _check_publishable(session, user, video)
    kit = get_kit(session, user)
    try:
        _policy(kit).check(body.scheduled_at, _taken(session, user, exclude=video.id), utcnow())
    except ScheduleError as e:
        raise _bad(str(e), status.HTTP_422_UNPROCESSABLE_CONTENT) from e
    from reelaff.story import schedule_order_error

    order = schedule_order_error(session, video, body.scheduled_at)
    if order:
        raise _bad(order, status.HTTP_422_UNPROCESSABLE_CONTENT)
    video.scheduled_at = aware(body.scheduled_at)
    video.status = VideoStatus.SCHEDULED
    video.publish_error = None
    video.publish_attempts = 0
    video.next_attempt_at = None
    session.add(video)
    session.commit()
    return _queue_item(session, user, video, _product_names(session, user))


@router.post("/videos/{video_id}/unschedule")
def unschedule(
    video_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    video, _ = owned_video(session, user, video_id)
    if video.status not in (VideoStatus.SCHEDULED, VideoStatus.FAILED):
        raise _bad("Video này không nằm trong hàng đợi đăng.")
    video.status = VideoStatus.APPROVED
    video.scheduled_at = None
    video.publish_error = None
    video.publish_attempts = 0
    video.next_attempt_at = None
    session.add(video)
    session.commit()
    return _queue_item(session, user, video, _product_names(session, user))


@router.post("/videos/{video_id}/publish-now")
def publish_now(
    video_id: int,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    """Đăng ngay (frontend bắt xác nhận trước). Vẫn áp luật: đã duyệt, giới hạn/ngày."""
    video, _ = owned_video(session, user, video_id)
    if video.status not in (VideoStatus.APPROVED, VideoStatus.SCHEDULED):
        raise _bad("Chỉ đăng được video đã duyệt.")
    _check_publishable(session, user, video)
    publisher = publisher_for(c)(session, user)
    if publisher is None:
        raise _bad("Chưa kết nối Fanpage. Vào Cài đặt để kết nối rồi thử lại.")
    kit = get_kit(session, user)
    svc = PublishingService(
        session,
        publisher,
        PublishPolicy(max_per_day=_policy(kit).posts_per_day),
        media_root=c.pipeline.media_root if c.pipeline else None,
    )
    try:
        video = svc.publish(video.id)
    except Exception as e:  # noqa: BLE001
        session.rollback()
        raise _bad(friendly_error(e)) from e
    return _queue_item(session, user, video, _product_names(session, user))


__all__ = ["router", "publisher_for", "PublishRefusedError"]
