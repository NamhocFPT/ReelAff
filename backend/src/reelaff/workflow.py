"""Tiến trình 8 bước của một video (dùng chung cho video sản phẩm và video tự do).

Mỗi bước có:
- `who`: ai làm — "manual" (bạn làm), "auto" (tự động), "auto_check" (tự động, bạn kiểm tra)
- `state`: todo | running | needs_you | done | error | locked
- `detail`: một câu tiếng Việt giải thích tình trạng / vì sao bị khoá
- `href`: chỗ để làm bước đó
"""

from dataclasses import asdict, dataclass

from reelaff.models import Scene, SceneStatus, Video, VideoStatus
from reelaff.publishing.schedule import SchedulePolicy

RUNNING_SCENE = {
    SceneStatus.QUEUED,
    SceneStatus.GENERATING_VOICE,
    SceneStatus.GENERATING_SUBTITLES,
    SceneStatus.RENDERING,
}
AFTER_APPROVE = {VideoStatus.APPROVED, VideoStatus.SCHEDULED, VideoStatus.PUBLISHED}

STEPS = (
    ("idea", "Ý tưởng", "auto_check"),
    ("script", "Kịch bản", "auto_check"),
    ("scenes", "Phân cảnh", "auto_check"),
    ("media", "Tạo giọng & hình", "auto"),
    ("render", "Dựng video", "auto"),
    ("review", "Duyệt", "manual"),
    ("schedule", "Lên lịch đăng", "manual"),
    ("publish", "Đã đăng / Báo cáo", "auto"),
)


@dataclass
class Step:
    key: str
    label: str
    who: str
    state: str
    detail: str
    href: str


def _fmt(video: Video) -> str:
    return SchedulePolicy().fmt(video.scheduled_at) if video.scheduled_at else ""


def video_steps(video: Video, scenes: list[Scene]) -> list[Step]:
    vid = video.id
    page = f"/videos/{vid}"
    queue = f"/queue?video={vid}"
    st = video.status
    total = len(scenes)
    unapproved = sum(1 for s in scenes if not s.approved)
    running = sum(1 for s in scenes if s.status in RUNNING_SCENE)
    failed = sum(1 for s in scenes if s.status == SceneStatus.FAILED)
    done_scenes = sum(1 for s in scenes if s.status == SceneStatus.DONE)
    rendered = bool(video.render_path)

    out: dict[str, tuple[str, str, str]] = {}  # key -> (state, detail, href)
    idea_href = f"/ideas?product={video.product_id}" if video.product_id else "/videos/free"
    out["idea"] = ("done", "Đã chọn ý tưởng / chủ đề.", idea_href)
    out["script"] = ("done", "Kịch bản đã chia thành cảnh.", f"{page}#scenes")

    if total == 0:
        out["scenes"] = ("needs_you", "Chưa có cảnh nào. Thêm cảnh hoặc chia lại kịch bản.", page)
    elif unapproved:
        out["scenes"] = (
            "needs_you",
            f"Còn {unapproved}/{total} cảnh chưa duyệt.",
            f"{page}#scenes",
        )
    else:
        out["scenes"] = ("done", f"Đã duyệt {total} cảnh.", f"{page}#scenes")

    if out["scenes"][0] != "done":
        out["media"] = ("locked", "Duyệt hết các cảnh trước, rồi bấm Tạo video.", f"{page}#scenes")
    elif running:
        out["media"] = (
            "running",
            f"Đang tạo giọng và hình: {done_scenes}/{total} cảnh xong.",
            page,
        )
    elif failed:
        out["media"] = ("error", f"{failed} cảnh lỗi. Bấm Thử lại ở cảnh đó.", f"{page}#scenes")
    elif done_scenes == total:
        out["media"] = ("done", f"Đã có giọng đọc và ảnh xem trước cho {total} cảnh.", page)
    else:
        out["media"] = ("todo", "Bấm “Tạo video” để tự tạo giọng đọc, phụ đề, ảnh xem trước.", page)

    if out["media"][0] != "done" and not rendered:
        out["render"] = ("locked", "Cần tạo xong giọng và hình của mọi cảnh.", page)
    elif st == VideoStatus.RENDERING:
        out["render"] = ("running", "Đang ghép video cuối (khoảng 1 phút).", page)
    elif video.render_error and not rendered:
        out["render"] = ("error", f"Dựng lỗi: {video.render_error}", page)
    elif rendered:
        out["render"] = ("done", "Đã có video cuối, xem và tải xuống được.", page)
    else:
        out["render"] = ("todo", "Bấm “Dựng video cuối”.", page)

    if st == VideoStatus.PENDING_REVIEW:
        out["review"] = ("needs_you", "Xem video, sửa caption rồi Duyệt hoặc Từ chối.", queue)
    elif st == VideoStatus.REJECTED:
        note = f": {video.review_note}" if video.review_note else ""
        out["review"] = ("error", f"Đã từ chối{note}. Sửa cảnh rồi dựng lại.", page)
    elif st in AFTER_APPROVE or st == VideoStatus.FAILED:
        out["review"] = ("done", "Bạn đã duyệt video này.", queue)
    else:
        out["review"] = ("locked", "Cần dựng xong video trước khi duyệt.", page)

    if st == VideoStatus.APPROVED:
        out["schedule"] = ("needs_you", "Chọn ngày giờ đăng (gợi ý 11:30 hoặc 20:00).", queue)
    elif st == VideoStatus.SCHEDULED:
        out["schedule"] = ("done", f"Hẹn đăng lúc {_fmt(video)}.", queue)
    elif st in (VideoStatus.PUBLISHED, VideoStatus.FAILED):
        out["schedule"] = ("done", "Đã xếp giờ.", queue)
    else:
        out["schedule"] = ("locked", "Cần duyệt video trước khi lên lịch.", queue)

    if st == VideoStatus.PUBLISHED:
        warn = f" {video.publish_error}" if video.publish_error else ""
        out["publish"] = ("done", f"Đã đăng lên Fanpage.{warn}", video.fb_post_url or "/reports")
    elif st == VideoStatus.FAILED:
        out["publish"] = ("error", video.publish_error or "Đăng lỗi.", queue)
    elif st == VideoStatus.SCHEDULED:
        if video.publish_error:
            out["publish"] = ("error", video.publish_error, queue)
        else:
            out["publish"] = ("todo", f"Tự đăng lúc {_fmt(video)}, kèm bình luận link.", queue)
    else:
        out["publish"] = ("locked", "Tự đăng khi tới giờ đã hẹn.", queue)

    return [Step(k, label, who, *out[k]) for k, label, who in STEPS]


def summarize(steps: list[Step]) -> dict:
    """Bước hiện tại (bước đầu tiên chưa xong) + phần trăm."""
    current = next((s for s in steps if s.state != "done"), None)
    done = sum(1 for s in steps if s.state == "done")
    return {
        "done": done,
        "total": len(steps),
        "current": asdict(current) if current else None,
        "steps": [asdict(s) for s in steps],
    }
