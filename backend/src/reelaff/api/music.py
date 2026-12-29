"""Thư viện nhạc nền: danh sách, nghe thử, nghe cùng giọng đọc, yêu thích, cấm, danh sách riêng,
tải bài của bạn lên, chọn bài cho một video."""

import json
import secrets
import shutil
import subprocess
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from reelaff.api.deps import AppContext, ctx, current_user, get_session
from reelaff.api.editor import MAX_MUSIC_BYTES, _music_kind
from reelaff.api.storyboard import _back_to_draft, ensure_editable, owned_video, storyboard_out
from reelaff.models import BrandKit, MusicList, MusicTrack, User
from reelaff.music import library as lib

router = APIRouter(prefix="/api", tags=["music"])

ListId = Literal["ke_chuyen", "hoi_hop", "vui_nhon", "nhe_nhang", "nang_dong", "trang_trong"]


def _root(c: AppContext):
    if c.pipeline is None:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Chưa bật thư mục media")
    return c.pipeline.media_root


def _track(session: Session, user: User, track_id: int) -> MusicTrack:
    t = session.get(MusicTrack, track_id)
    if t is None or (t.user_id is not None and t.user_id != user.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không có bài này")
    return t


def track_out(t: MusicTrack, pref, root) -> dict:
    problem = lib.license_problem(t)
    has_file = (lib.music_dir(root) / t.file_name).is_file() if t.file_name else False
    return {
        "id": t.id,
        "title": t.title,
        "artist": t.artist,
        "list_id": t.list_id,
        "source": t.source,
        "source_url": t.source_url,
        "license_name": t.license_name,
        "license_url": t.license_url,
        "credit_text": t.credit_text,
        "needs_credit": lib.needs_credit(t),
        "duration": t.duration,
        "bpm": t.bpm,
        "mine": t.user_id is not None,
        "favorite": bool(pref and pref.favorite),
        "banned": bool(pref and pref.banned),
        "usable": not problem and has_file,
        "problem": problem or ("" if has_file else "Chưa có tệp trên máy"),
        "url": f"/api/music/file/{t.id}" if has_file else None,
    }


@router.get("/music")
def library(
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    root = _root(c)
    pr = lib.prefs(session, user)
    tracks = [track_out(t, pr.get(t.id), root) for t in lib.visible_tracks(session, user)]
    kit = session.exec(select(BrandKit).where(BrandKit.user_id == user.id)).first()
    return {
        "lists": [
            {"id": k, "label": v, "count": sum(1 for t in tracks if t["list_id"] == k)}
            for k, v in lib.LISTS.items()
        ],
        "tracks": tracks,
        "my_lists": [
            {"id": m.id, "name": m.name, "track_ids": lib.list_ids(m)}
            for m in lib.user_lists(session, user)
        ],
        "auto_music": kit.auto_music if kit else True,
    }


@router.get("/music/file/{track_id}")
def music_file(
    track_id: int,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
):
    t = _track(session, user, track_id)
    p = lib.music_dir(_root(c)) / t.file_name
    if not t.file_name or not p.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không có tệp")
    return FileResponse(p, headers={"Cache-Control": "max-age=86400"})


class PrefIn(BaseModel):
    favorite: bool | None = None
    banned: bool | None = None


@router.put("/music/{track_id}/pref")
def set_pref(
    track_id: int,
    body: PrefIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    """Yêu thích / "Không dùng bài này nữa" (chỉ ảnh hưởng lần chọn tự động sau, video cũ giữ)."""
    t = _track(session, user, track_id)
    p = lib.pref_for(session, user, t.id)
    if body.favorite is not None:
        p.favorite = body.favorite
    if body.banned is not None:
        p.banned = body.banned
        if body.banned:
            p.favorite = False
    session.add(p)
    session.commit()
    return track_out(t, p, _root(c))


class SettingsIn(BaseModel):
    auto_music: bool


@router.put("/music/settings")
def music_settings(
    body: SettingsIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    kit = session.exec(select(BrandKit).where(BrandKit.user_id == user.id)).first() or BrandKit(
        user_id=user.id
    )
    kit.auto_music = body.auto_music
    session.add(kit)
    session.commit()
    return {"auto_music": kit.auto_music}


# ---------- Danh sách riêng ----------


class ListIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    track_ids: list[int] = Field(default_factory=list, max_length=200)


def _own_list(session: Session, user: User, list_id: int) -> MusicList:
    m = session.get(MusicList, list_id)
    if m is None or m.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không có danh sách này")
    return m


def _check_ids(session: Session, user: User, ids: list[int]) -> list[int]:
    out = []
    for i in ids:
        _track(session, user, i)
        if i not in out:
            out.append(i)
    return out


@router.post("/music/lists", status_code=201)
def create_list(
    body: ListIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    m = MusicList(
        user_id=user.id,
        name=body.name.strip(),
        track_ids_json=json.dumps(_check_ids(session, user, body.track_ids)),
    )
    session.add(m)
    session.commit()
    return {"id": m.id, "name": m.name, "track_ids": lib.list_ids(m)}


@router.put("/music/lists/{list_id}")
def update_list(
    list_id: int,
    body: ListIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    m = _own_list(session, user, list_id)
    m.name = body.name.strip()
    m.track_ids_json = json.dumps(_check_ids(session, user, body.track_ids))
    session.add(m)
    session.commit()
    return {"id": m.id, "name": m.name, "track_ids": lib.list_ids(m)}


@router.delete("/music/lists/{list_id}", status_code=204)
def delete_list(
    list_id: int,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> None:
    session.delete(_own_list(session, user, list_id))
    session.commit()


# ---------- Tải bài của bạn lên ----------


def _normalize(src, dst) -> bool:
    """Đưa độ to về chuẩn chung (EBU R128, -18 LUFS) để video nào nhạc cũng to ngang nhau."""
    ffmpeg = shutil.which("ffmpeg")
    if not ffmpeg:
        return False
    r = subprocess.run(
        [ffmpeg, "-y", "-loglevel", "error", "-i", str(src), "-vn", "-af",
         "loudnorm=I=-18:TP=-2:LRA=11", "-ar", "44100", str(dst)],
        capture_output=True,
        timeout=300,
    )  # fmt: skip
    return r.returncode == 0 and dst.is_file()


@router.post("/music/upload", status_code=201)
async def upload_track(
    file: Annotated[UploadFile, File(description="MP3 / WAV / M4A / OGG, tối đa 15 MB")],
    title: Annotated[str, Form(min_length=1, max_length=80)],
    list_id: Annotated[ListId, Form()],
    rights: Annotated[bool, Form()],
    artist: Annotated[str, Form(max_length=80)] = "",
    source_url: Annotated[str, Form(max_length=300)] = "",
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    """Bài của bạn: phải đánh dấu có quyền dùng (không nhận bài không rõ quyền)."""
    if not rights:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "Hãy xác nhận bạn có quyền dùng bài này cho video đăng Facebook và TikTok",
        )
    data = await file.read(MAX_MUSIC_BYTES + 1)
    if len(data) > MAX_MUSIC_BYTES:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Nhạc quá lớn (tối đa 15 MB)")
    kind = _music_kind(data, file.filename or "")
    if kind is None:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "Chỉ nhận file nhạc MP3, WAV, M4A hoặc OGG"
        )
    folder = lib.music_dir(_root(c))
    folder.mkdir(parents=True, exist_ok=True)
    stem = f"user{user.id}-{secrets.token_hex(5)}"
    raw = folder / f"{stem}-raw.{kind}"
    raw.write_bytes(data)
    out = folder / f"{stem}.wav"
    if _normalize(raw, out):
        raw.unlink(missing_ok=True)
    else:  # không có ffmpeg: giữ nguyên tệp
        out = raw
    t = MusicTrack(
        user_id=user.id,
        slug=stem,
        list_id=list_id,
        title=title.strip(),
        artist=artist.strip(),
        source="upload",
        source_url=source_url.strip(),
        license_name="Bạn xác nhận có quyền dùng",
        rights_confirmed=True,
        file_name=out.name,
        sha256=lib.file_hash(out),
        duration=round(lib.wav_seconds(out), 2),
    )
    session.add(t)
    session.commit()
    return track_out(t, None, _root(c))


# ---------- Nghe cùng giọng đọc ----------


class MixIn(BaseModel):
    voice: str = ""
    volume: float = Field(default=0.15, ge=0, le=1)


@router.post("/music/{track_id}/mix-preview")
def mix_preview(
    track_id: int,
    body: MixIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    """Đoạn ngắn: 1 giây nhạc rồi giọng đọc mẫu, nhạc nhỏ lại dưới giọng như video thật."""
    from reelaff.api.voices import previews
    from reelaff.tts.engine import PRESET_VOICES

    t = _track(session, user, track_id)
    root = _root(c)
    kit = session.exec(select(BrandKit).where(BrandKit.user_id == user.id)).first()
    voice = body.voice or (kit.default_voice if kit else "") or c.settings.default_voice
    if voice not in PRESET_VOICES:
        voice = PRESET_VOICES[0]
    sample = previews(c).request(voice, "")
    if sample["status"] != "ready":
        return {"status": sample["status"], "error": sample.get("error", "")}
    voice_file = previews(c).path(sample["key"])
    mix_dir = lib.music_dir(root) / "mix"
    mix_dir.mkdir(parents=True, exist_ok=True)
    vol = round(body.volume, 3)
    out = mix_dir / f"{t.id}-{sample['key']}-{int(vol * 1000)}.wav"
    if not out.is_file():
        ffmpeg = shutil.which("ffmpeg")
        if not ffmpeg:
            raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Máy chưa có ffmpeg")
        low = vol * 0.4  # như duckGain của bản dựng: nhạc còn 40% khi có lời
        filt = (
            f"[0:a]aloop=loop=-1:size=2e9,atrim=0:9,volume='if(lt(t,1),{vol},{low})':eval=frame,"
            "afade=t=out:st=8:d=1[m];[1:a]adelay=1000|1000,apad[v];"
            "[m][v]amix=inputs=2:duration=first:normalize=0[o]"
        )
        r = subprocess.run(
            [ffmpeg, "-y", "-loglevel", "error", "-i", str(lib.music_dir(root) / t.file_name),
             "-i", str(voice_file), "-filter_complex", filt, "-map", "[o]", "-ac", "1", str(out)],
            capture_output=True,
            timeout=120,
        )  # fmt: skip
        if r.returncode != 0:
            raise HTTPException(
                status.HTTP_500_INTERNAL_SERVER_ERROR, "Không ghép được đoạn nghe thử"
            )
    return {"status": "ready", "url": f"/api/music/mix/{out.name}", "voice": voice}


@router.get("/music/mix/{name}")
def mix_file(name: str, c: AppContext = Depends(ctx), user: User = Depends(current_user)):
    import re

    if not re.fullmatch(r"\d+-[0-9a-f]{20}-\d+\.wav", name):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không có")
    p = lib.music_dir(_root(c)) / "mix" / name
    if not p.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không có")
    return FileResponse(p, media_type="audio/wav")


# ---------- Chọn bài cho một video (do bạn bấm) ----------


class UseTrackIn(BaseModel):
    track_id: int | None = None  # None = bỏ nhạc


@router.post("/videos/{video_id}/music-track")
def use_track(
    video_id: int,
    body: UseTrackIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    video, product = owned_video(session, user, video_id)
    ensure_editable(session, video)
    folder = c.pipeline.media_dir(video.id)
    if body.track_id is None:
        lib.detach(video, folder)
    else:
        t = _track(session, user, body.track_id)
        try:
            lib.attach(session, user, video, t, _root(c), folder)
        except (ValueError, FileNotFoundError) as e:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(e)) from e
    _back_to_draft(video)
    session.add(video)
    session.commit()
    return storyboard_out(session, video, product)
