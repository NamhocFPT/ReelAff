"""Gói "Xuất cho TikTok": file video 9:16 + caption + hashtag + nhắc gắn nhãn AI / quảng cáo.

ReelAff KHÔNG tự đăng lên TikTok (API TikTok không duyệt công cụ chỉ đăng cho chính mình):
người dùng tải gói về và tự đăng trong app TikTok. Fanpage vẫn đăng tự động sau khi duyệt.
"""

import re
import unicodedata

from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import Session, select

from reelaff.api.deps import current_user, get_session
from reelaff.api.ideas import compose_post
from reelaff.api.storyboard import ascii_slug, download_url, owned_video
from reelaff.freeform import has_affiliate
from reelaff.models import Scene, StockAsset, User

router = APIRouter(prefix="/api", tags=["tiktok"])

URL = re.compile(r"https?://\S+|www\.\S+")
TAG = re.compile(r"#[\wÀ-ỹ]+", re.UNICODE)
CAPTION_MAX = 2200
MAX_TAGS = 5


def page_tag(name: str) -> str:
    plain = unicodedata.normalize("NFD", name.replace("đ", "d").replace("Đ", "D"))
    plain = "".join(ch for ch in plain if unicodedata.category(ch) != "Mn")
    return "#" + re.sub(r"[^A-Za-z0-9]", "", plain.title()) if plain.strip() else ""


def tiktok_caption(caption: str, extra_tags: list[str]) -> tuple[str, list[str]]:
    """Bỏ link (TikTok không cho bấm link trong caption), gom hashtag về cuối, tối đa 5 tag."""
    tags: list[str] = []
    for t in [*TAG.findall(caption), *extra_tags]:
        if t and t.lower() not in [x.lower() for x in tags]:
            tags.append(t)
    tags = tags[:MAX_TAGS]
    body = TAG.sub("", URL.sub("", caption))
    lines = [ln.rstrip() for ln in body.splitlines()]
    body = re.sub(r"\n{3,}", "\n\n", "\n".join(lines)).strip()
    text = f"{body}\n\n{' '.join(tags)}".strip()
    return text[:CAPTION_MAX], tags


@router.get("/videos/{video_id}/tiktok")
def tiktok_pack(
    video_id: int,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    v, product = owned_video(session, user, video_id)
    url = download_url(v)
    if not url:
        raise HTTPException(status.HTTP_409_CONFLICT, "Video chưa dựng xong, chưa xuất được.")
    draft = compose_post(session, user, v, product)
    affiliate = has_affiliate(v, product)
    extra = [page_tag(draft.get("page_name", "")), "#reviewsanpham" if affiliate else "#meohay"]
    caption, tags = tiktok_caption(v.post_caption or draft["caption"], extra)
    bg_ids = [s.background_id for s in session.exec(select(Scene).where(Scene.video_id == v.id))]
    ai_images = bool(
        [i for i in bg_ids if i]
        and session.exec(
            select(StockAsset).where(
                StockAsset.id.in_([i for i in bg_ids if i]),  # type: ignore[union-attr]
                StockAsset.provider == "gemini",
            )
        ).first()
    )
    checklist = [
        "Tải video (9:16) rồi mở app TikTok → + → Tải lên.",
        "Dán caption, kiểm tra hashtag.",
        "Thêm bài đăng → Cài đặt khác → bật “Nội dung do AI tạo” (giọng đọc AI"
        + (", ảnh AI" if ai_images else "")
        + ").",
    ]
    if affiliate:
        checklist.append(
            "Video quảng bá sản phẩm: bật “Tiết lộ nội dung” (quảng cáo/thương hiệu). Link trong "
            "caption TikTok không bấm được: dùng giỏ hàng TikTok Shop hoặc link ở tiểu sử nếu có."
        )
    return {
        "video_id": v.id,
        "title": v.title,
        "download_url": url,
        "file_name": f"{ascii_slug(v.title)}-tiktok.mp4",
        "caption": caption,
        "hashtags": tags,
        "affiliate": affiliate,
        "ai_images": ai_images,
        "ai_label": True,
        "checklist": checklist,
        "note": "ReelAff không tự đăng lên TikTok. Bạn tự đăng trong app TikTok.",
    }
