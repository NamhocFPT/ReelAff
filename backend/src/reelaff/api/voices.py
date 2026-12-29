"""Chọn giọng: danh sách giọng preset kèm đoạn nghe thử, yêu thích, giọng mặc định."""

import json
import re

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from reelaff.api.deps import AppContext, ctx, current_user, get_session
from reelaff.models import BrandKit, Scene, User
from reelaff.tts.engine import ENGINE_TAG, PRESET_VOICES, SPEED_SUPPORTED, voice_info
from reelaff.tts.previews import MAX_TEXT, PRIO_USER, SAMPLE_TEXT, VoicePreviews

router = APIRouter(prefix="/api/voices", tags=["voices"])


def previews(c: AppContext) -> VoicePreviews:
    vp = getattr(c, "voice_previews", None)
    if vp is None:
        if c.pipeline is None:
            raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Chưa bật bộ đọc giọng")
        vp = VoicePreviews(c.pipeline, background=False)
        c.voice_previews = vp
    return vp


def _kit(session: Session, user: User) -> BrandKit | None:
    return session.exec(select(BrandKit).where(BrandKit.user_id == user.id)).first()


def _favorites(kit: BrandKit | None) -> list[str]:
    try:
        raw = json.loads(kit.favorite_voices) if kit else []
    except (TypeError, ValueError):
        raw = []
    return [v for v in raw if v in PRESET_VOICES]


@router.get("/catalog")
def list_voices(
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    """Mọi giọng preset đã cài, giọng yêu thích lên đầu. Mở danh sách = tạo sẵn đoạn mẫu
    còn thiếu ở chạy nền."""
    vp = previews(c)
    vp.warm_samples()
    kit = _kit(session, user)
    fav = _favorites(kit)
    info = voice_info()
    rows = [
        {"name": v, **info.get(v, {}), "favorite": v in fav, "sample": vp.status(v, "")}
        for v in PRESET_VOICES
    ]
    rows.sort(key=lambda r: (not r["favorite"], PRESET_VOICES.index(r["name"])))
    return {
        "voices": rows,
        "default": (kit.default_voice if kit else "") or c.settings.default_voice,
        "sample_text": SAMPLE_TEXT,
        "max_text": MAX_TEXT,
        "speed_supported": SPEED_SUPPORTED,
        "engine": ENGINE_TAG,
    }


class PreviewIn(BaseModel):
    voice: str
    text: str = Field(default="", max_length=MAX_TEXT * 2)
    # Mở từ một video: đọc câu đầu của video đó (khi không gõ lời riêng)
    video_id: int | None = None


@router.post("/preview")
def preview(
    body: PreviewIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    """Đoạn nghe thử: có sẵn -> trả ngay; chưa có -> xếp hàng (lời của bạn được ưu tiên).
    Gọi lại cùng nội dung để hỏi đã xong chưa."""
    if body.voice not in PRESET_VOICES:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Chỉ dùng giọng preset VieNeu")
    text = body.text.strip()
    if not text and body.video_id:
        from reelaff.api.storyboard import owned_video

        video, _ = owned_video(session, user, body.video_id)
        first = session.exec(
            select(Scene).where(Scene.video_id == video.id).order_by(Scene.position)
        ).first()
        text = first.narration if first else ""
    vp = previews(c)
    st = vp.request(body.voice, text, PRIO_USER)
    took = vp.took(st["key"])
    return {**st, "text": text[:MAX_TEXT] if text else "", **({"seconds": took} if took else {})}


@router.get("/file/{name}")
def file(name: str, c: AppContext = Depends(ctx), user: User = Depends(current_user)):
    if not re.fullmatch(r"[0-9a-f]{20}\.wav", name):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không có")
    p = previews(c).dir / name
    if not p.exists():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không có")
    return FileResponse(p, media_type="audio/wav", headers={"Cache-Control": "max-age=86400"})


class FavoriteIn(BaseModel):
    voice: str
    favorite: bool


@router.put("/favorite")
def favorite(
    body: FavoriteIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    if body.voice not in PRESET_VOICES:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Chỉ dùng giọng preset VieNeu")
    kit = _kit(session, user)
    if kit is None:
        kit = BrandKit(user_id=user.id)
    fav = [v for v in _favorites(kit) if v != body.voice]
    if body.favorite:
        fav.append(body.voice)
    kit.favorite_voices = json.dumps(fav, ensure_ascii=False)
    session.add(kit)
    session.commit()
    return {"favorites": fav}


class DefaultIn(BaseModel):
    voice: str


@router.put("/default")
def set_default(
    body: DefaultIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    """ "Đặt làm giọng mặc định": video mới dùng giọng này (video cũ giữ nguyên)."""
    if body.voice not in PRESET_VOICES:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Chỉ dùng giọng preset VieNeu")
    kit = _kit(session, user)
    if kit is None:
        kit = BrandKit(user_id=user.id)
    kit.default_voice = body.voice
    session.add(kit)
    session.commit()
    return {"default": body.voice}


@router.get("/reread/{video_id}")
def reread_count(
    video_id: int,
    voice: str,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    """Trước khi đổi giọng của video đã có tiếng: bao nhiêu cảnh sẽ phải đọc lại."""
    from reelaff.api.storyboard import owned_video

    video, _ = owned_video(session, user, video_id)
    if voice == video.voice:
        return {"scenes": 0}
    scenes = session.exec(select(Scene).where(Scene.video_id == video.id)).all()
    return {"scenes": sum(1 for s in scenes if s.audio_path), "total": len(scenes)}
