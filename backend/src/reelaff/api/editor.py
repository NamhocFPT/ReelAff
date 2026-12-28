"""Trình chỉnh sửa video trong trình duyệt: props xem trước, nhân bản cảnh, nhạc nền, dựng lại.

Chỉ dựng lại phần đã đổi: cảnh chỉ đổi phần hình giữ giọng đọc + phụ đề cũ; cảnh không đổi giữ
nguyên. Video dựng xong vẫn về "Chờ duyệt", không tự đăng.
"""

import secrets
from pathlib import Path
from typing import Annotated

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from pydantic import BaseModel, Field
from sqlmodel import Session

from reelaff.api.deps import AppContext, ctx, current_user, get_session
from reelaff.api.storyboard import (
    MAX_SCENES,
    _back_to_draft,
    _conflict,
    _renumber,
    background_out,
    ensure_editable,
    media_url,
    owned_scene,
    owned_video,
    storyboard_out,
)
from reelaff.models import Product, Scene, SceneStatus, User, Video, VideoStatus
from reelaff.products.images import image_url
from reelaff.storyboard.pipeline import queue_scene, video_props

router = APIRouter(prefix="/api", tags=["editor"])

MAX_MUSIC_BYTES = 15 * 1024 * 1024
MUSIC_TYPES = {
    b"ID3": "mp3",
    b"\xff\xfb": "mp3",
    b"\xff\xf3": "mp3",
    b"\xff\xf2": "mp3",
    b"RIFF": "wav",
    b"OggS": "ogg",
}


def _image_ref(product: Product | None, ref: str | None) -> str | None:
    """Ảnh cho trình xem trước: URL nội bộ (có cookie) thay vì data URL."""
    if not ref or product is None:
        return None
    if ref.startswith(("http://", "https://", "/api/")):
        return ref
    return image_url(product.id, ref)


def editor_props(session: Session, video: Video, product: Product | None, scenes) -> dict:
    props = video_props(video, product, scenes, None, session)
    main = _image_ref(product, product.image_url) if product else None
    props["productImage"] = main or props["productImage"]
    for s, p in zip(scenes, props["scenes"], strict=True):
        p["audio"] = media_url(video.id, s.audio_path)
        if p.get("image") is None and s.image and product:
            p["image"] = _image_ref(product, s.image)
        bg = background_out(session, s)
        p["background"] = {"src": bg["url"], "kind": bg["kind"], "duration": None} if bg else None
    props["music"] = media_url(video.id, video.music_path)
    return props


@router.get("/videos/{video_id}/editor-props")
def get_editor_props(
    video_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    from reelaff.storyboard.pipeline import ordered_scenes

    video, product = owned_video(session, user, video_id)
    scenes = ordered_scenes(session, video.id)
    return editor_props(session, video, product, scenes)


@router.post("/scenes/{scene_id}/duplicate", status_code=status.HTTP_201_CREATED)
def duplicate_scene(
    scene_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    scene, video = owned_scene(session, user, scene_id)
    scenes = ensure_editable(session, video)
    if len(scenes) >= MAX_SCENES:
        raise _conflict(f"Tối đa {MAX_SCENES} cảnh")
    copy = Scene(
        video_id=video.id,
        role=scene.role,
        narration=scene.narration,
        caption=scene.caption,
        visual=scene.visual,
        asset=scene.asset,
        icon=scene.icon,
        image=scene.image,
        duration=scene.duration,
        template=scene.template,
        pose=scene.pose,
        speaker=scene.speaker,
        bullets_json=scene.bullets_json,
        acting_json=scene.acting_json,
        stickers_json=scene.stickers_json,
        background_id=scene.background_id,
        footage_offset=scene.footage_offset,
        transition=scene.transition,
        text_style_json=scene.text_style_json,
    )
    i = next(i for i, s in enumerate(scenes) if s.id == scene.id)
    scenes.insert(i + 1, copy)
    session.add(copy)
    _renumber(session, scenes)
    _back_to_draft(video)
    session.add(video)
    session.commit()
    return storyboard_out(session, video, owned_video(session, user, video.id)[1])


# ---------- Nhạc nền ----------


def _music_kind(data: bytes, filename: str) -> str | None:
    for magic, kind in MUSIC_TYPES.items():
        if data.startswith(magic):
            return kind
    if data[4:8] == b"ftyp" and filename.lower().endswith((".m4a", ".mp4", ".aac")):
        return "m4a"
    return None


def _drop_music(folder: Path, video: Video) -> None:
    if video.music_path:
        (folder / video.music_path).unlink(missing_ok=True)
    video.music_path, video.music_name = None, ""


@router.post("/videos/{video_id}/music")
async def upload_music(
    video_id: int,
    file: Annotated[UploadFile, File(description="MP3 / WAV / M4A / OGG, tối đa 15 MB")],
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    video, product = owned_video(session, user, video_id)
    ensure_editable(session, video)
    data = await file.read(MAX_MUSIC_BYTES + 1)
    if len(data) > MAX_MUSIC_BYTES:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Nhạc quá lớn (tối đa 15 MB)")
    kind = _music_kind(data, file.filename or "")
    if kind is None:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "Chỉ nhận file nhạc MP3, WAV, M4A hoặc OGG"
        )
    folder = c.pipeline.media_dir(video.id)
    _drop_music(folder, video)
    name = f"music-{secrets.token_hex(4)}.{kind}"
    (folder / name).write_bytes(data)
    video.music_path, video.music_name = name, (file.filename or name)[:80]
    _back_to_draft(video)
    session.add(video)
    session.commit()
    return storyboard_out(session, video, product)


class MusicIn(BaseModel):
    volume: float = Field(ge=0, le=1)


@router.patch("/videos/{video_id}/music")
def set_music_volume(
    video_id: int,
    body: MusicIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    video, product = owned_video(session, user, video_id)
    ensure_editable(session, video)
    if abs(video.music_volume - body.volume) > 1e-6:
        video.music_volume = round(body.volume, 3)
        _back_to_draft(video)
        session.add(video)
        session.commit()
    return storyboard_out(session, video, product)


@router.delete("/videos/{video_id}/music")
def delete_music(
    video_id: int,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    video, product = owned_video(session, user, video_id)
    ensure_editable(session, video)
    _drop_music(c.pipeline.media_dir(video.id), video)
    _back_to_draft(video)
    session.add(video)
    session.commit()
    return storyboard_out(session, video, product)


# ---------- Lưu & dựng lại ----------


@router.post("/videos/{video_id}/rebuild")
def rebuild(
    video_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    """Bấm "Dựng lại" = người dùng duyệt nội dung đã sửa. Tạo lại cảnh đã đổi rồi dựng video."""
    from reelaff.jobs.queue import JobQueue
    from reelaff.storyboard.pipeline import ASSEMBLE_JOB

    video, product = owned_video(session, user, video_id)
    scenes = ensure_editable(session, video)
    if not scenes:
        raise _conflict("Video chưa có cảnh nào")
    if video.status == VideoStatus.PENDING_REVIEW and video.render_path:
        raise _conflict("Video không có thay đổi nào cần dựng lại")
    for s in scenes:
        s.approved = True
        session.add(s)
    todo = [s for s in scenes if s.status in (SceneStatus.DRAFT, SceneStatus.FAILED)]
    session.commit()
    if todo:
        for s in todo:
            queue_scene(session, s)
        video.rebuild_pending = True
    else:
        video.status, video.render_error, video.rebuild_pending = (
            VideoStatus.RENDERING,
            None,
            False,
        )
        JobQueue(session).enqueue(ASSEMBLE_JOB, {"video_id": video.id}, max_attempts=1)
    session.add(video)
    session.commit()
    return storyboard_out(session, video, product)
