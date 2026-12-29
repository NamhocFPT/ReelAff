"""Thư viện nhạc nền: 6 danh sách theo tâm trạng, chọn tự động, ghi công, kiểm tra giấy phép."""

from __future__ import annotations

import hashlib
import json
import re
import shutil
import subprocess
import wave
from pathlib import Path

from sqlmodel import Session, select

from reelaff.models import MusicList, MusicPref, MusicTrack, User, Video, utcnow

LISTS: dict[str, str] = {
    "ke_chuyen": "Kể chuyện / lịch sử",
    "hoi_hop": "Hồi hộp",
    "vui_nhon": "Vui nhộn",
    "nhe_nhang": "Nhẹ nhàng",
    "nang_dong": "Năng động (review, mẹo nhanh)",
    "trang_trong": "Trang trọng",
}

# Loại nội dung (style_pick.classify) -> danh sách, theo thứ tự ưu tiên
KIND_LISTS: dict[str, tuple[str, ...]] = {
    "story": ("ke_chuyen", "nhe_nhang"),
    "facts": ("hoi_hop", "ke_chuyen"),
    "tips": ("nang_dong", "nhe_nhang"),
    "review": ("nang_dong", "vui_nhon"),
    "comedy": ("vui_nhon", "nang_dong"),
    "news": ("nhe_nhang", "trang_trong"),
}
# Chuyện nghiêm túc (chiến tranh, cái chết, thiên tai, lịch sử dân tộc): không bao giờ vui nhộn
SERIOUS_LISTS: tuple[str, ...] = ("trang_trong", "ke_chuyen", "nhe_nhang")
NEVER_SERIOUS = {"vui_nhon", "nang_dong"}

GENERATED_LICENSE = "Tự tạo bằng mã của ReelAff (không thuộc bản quyền của ai khác)"
CC_BY = "CC BY 4.0"
CC_BY_URL = "https://creativecommons.org/licenses/by/4.0/"
FOLDER = "music"
CREDIT_PREFIX = "Nhạc: "
_CREDIT_LINE = re.compile(r"(?m)\n*^Nhạc: [^\n]*$")


def lists_for(kind: str, serious: bool) -> tuple[str, ...]:
    if serious:
        return SERIOUS_LISTS
    return KIND_LISTS.get(kind, ("nhe_nhang",))


def license_problem(t: MusicTrack) -> str:
    """Lý do KHÔNG được dùng bài (trống = dùng được). Không đủ dữ liệu giấy phép = không dùng."""
    if not t.license_name.strip():
        return "Thiếu thông tin giấy phép"
    if t.source == "generated":
        return ""
    if t.source == "upload":
        return "" if t.rights_confirmed else "Bạn chưa xác nhận có quyền dùng bài này"
    if not t.source_url or not t.license_url:
        return "Thiếu nguồn hoặc đường dẫn giấy phép"
    if t.license_name.startswith("CC BY") and not t.credit_text.strip():
        return "Giấy phép CC BY bắt buộc ghi công nhưng chưa có dòng ghi công"
    if not t.instrumental:
        return "Chỉ dùng nhạc không lời"
    return ""


def needs_credit(t: MusicTrack) -> bool:
    return t.license_name.startswith("CC BY")


def kevin_credit(title: str) -> str:
    """Mẫu ghi công đúng như incompetech yêu cầu cho CC BY 4.0."""
    return (
        f"“{title}” by Kevin MacLeod (incompetech.com), licensed under Creative Commons: "
        f"By Attribution 4.0 License {CC_BY_URL}"
    )


def with_music_credit(text: str, credit: str) -> str:
    """Đặt (hoặc bỏ) dòng ghi công nhạc ở cuối mô tả. Người dùng xoá đi thì lúc đăng gắn lại."""
    base = _CREDIT_LINE.sub("", text or "").rstrip()
    if not credit:
        return base
    line = CREDIT_PREFIX + credit
    return f"{base}\n\n{line}" if base else line


def music_dir(media_root: Path) -> Path:
    return media_root / FOLDER


def wav_seconds(path: Path) -> float:
    try:
        with wave.open(str(path), "rb") as w:
            return w.getnframes() / float(w.getframerate() or 1)
    except (wave.Error, EOFError):
        return probe_seconds(path)


def probe_seconds(path: Path) -> float:
    ffprobe = shutil.which("ffprobe")
    if not ffprobe:
        return 0.0
    r = subprocess.run(
        [ffprobe, "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", str(path)],
        capture_output=True,
        text=True,
        timeout=30,
    )
    try:
        return float(r.stdout.strip())
    except ValueError:
        return 0.0


# ---------- Nhạc tự tạo: gieo vào thư viện chung ----------


def seed_generated(session: Session, media_root: Path) -> int:
    """Tạo (nếu thiếu) 24 bản nhạc tự tạo và ghi vào thư viện chung. Chạy lại không trùng."""
    from reelaff.music.generate import RECIPES, file_name, render, write_wav

    folder = music_dir(media_root)
    have = {
        t.slug: t for t in session.exec(select(MusicTrack).where(MusicTrack.source == "generated"))
    }
    made = 0
    for r in RECIPES:
        name = file_name(r)
        slug = name.removesuffix(".wav")
        path = folder / name
        t = have.get(slug)
        if t is not None and path.is_file():
            continue
        digest = write_wav(render(r), path)
        if t is None:
            t = MusicTrack(slug=slug, list_id=r.list_id, title=r.title)
        t.list_id, t.title, t.artist = r.list_id, r.title, "ReelAff (tạo bằng mã)"
        t.source, t.license_name, t.credit_text = "generated", GENERATED_LICENSE, ""
        t.bpm, t.file_name, t.sha256 = r.bpm, name, digest
        t.duration = round(wav_seconds(path), 2)
        t.downloaded_at = utcnow()
        session.add(t)
        made += 1
    session.commit()
    return made


# ---------- Truy vấn ----------


def visible_tracks(session: Session, user: User) -> list[MusicTrack]:
    rows = session.exec(
        select(MusicTrack).where((MusicTrack.user_id == None) | (MusicTrack.user_id == user.id))  # noqa: E711
    ).all()
    return sorted(
        rows, key=lambda t: (list(LISTS).index(t.list_id) if t.list_id in LISTS else 9, t.id or 0)
    )


def prefs(session: Session, user: User) -> dict[int, MusicPref]:
    return {
        p.track_id: p for p in session.exec(select(MusicPref).where(MusicPref.user_id == user.id))
    }


def pref_for(session: Session, user: User, track_id: int) -> MusicPref:
    p = session.exec(
        select(MusicPref).where(MusicPref.user_id == user.id, MusicPref.track_id == track_id)
    ).first()
    if p is None:
        p = MusicPref(user_id=user.id, track_id=track_id)
    return p


def recent_track_ids(session: Session, user: User, n: int = 3) -> list[int]:
    """Bài dùng ở các video gần nhất: không lặp lại ngay ở video kế tiếp."""
    vids = session.exec(
        select(Video)
        .where(Video.user_id == user.id, Video.music_track_id != None)  # noqa: E711
        .order_by(Video.id.desc())
        .limit(n)
    ).all()
    return [v.music_track_id for v in vids if v.music_track_id]


def pick_track(
    session: Session, user: User, kind: str, serious: bool, media_root: Path
) -> tuple[MusicTrack | None, str]:
    """Loại nội dung -> danh sách -> bài. Bỏ bài bị cấm / thiếu giấy phép / thiếu tệp, tránh
    bài vừa dùng, ưu tiên bài yêu thích rồi bài ít dùng gần đây."""
    pr = prefs(session, user)
    recent = set(recent_track_ids(session, user))
    tracks = visible_tracks(session, user)
    for list_id in lists_for(kind, serious):
        if serious and list_id in NEVER_SERIOUS:
            continue
        cands = [
            t
            for t in tracks
            if t.list_id == list_id
            and not (pr.get(t.id) and pr[t.id].banned)
            and not license_problem(t)
            and (music_dir(media_root) / t.file_name).is_file()
        ]
        if not cands:
            continue
        fresh = [t for t in cands if t.id not in recent] or cands

        def score(t: MusicTrack):
            p = pr.get(t.id)
            return (
                not (p and p.favorite),
                p.last_used_at is not None if p else False,
                (p.last_used_at if p and p.last_used_at else utcnow()),
                t.id,
            )

        fresh.sort(key=score)
        return fresh[0], list_id
    return None, ""


def attach(
    session: Session, user: User, video: Video, track: MusicTrack, media_root: Path, video_dir: Path
) -> None:
    """Gắn bài vào video: chép tệp vào thư mục video (Remotion đọc từ đó), ghi công nếu cần."""
    problem = license_problem(track)
    if problem:
        raise ValueError(problem)
    src = music_dir(media_root) / track.file_name
    if not src.is_file():
        raise FileNotFoundError("Không tìm thấy tệp nhạc")
    video_dir.mkdir(parents=True, exist_ok=True)
    if video.music_path and video.music_path != track.file_name:
        (video_dir / video.music_path).unlink(missing_ok=True)
    shutil.copyfile(src, video_dir / track.file_name)
    video.music_path, video.music_name = track.file_name, track.title
    video.music_volume = min(video.music_volume or 0.15, 0.15)
    video.music_track_id = track.id
    video.music_credit = track.credit_text if needs_credit(track) else ""
    video.caption = with_music_credit(video.caption or "", video.music_credit)
    if video.post_caption:
        video.post_caption = with_music_credit(video.post_caption, video.music_credit)
    p = pref_for(session, user, track.id)
    p.use_count += 1
    p.last_used_at = utcnow()
    session.add(p)
    session.add(video)


def detach(video: Video, video_dir: Path) -> None:
    if video.music_path:
        (video_dir / video.music_path).unlink(missing_ok=True)
    video.music_path, video.music_name, video.music_track_id = None, "", None
    video.music_credit = ""
    video.caption = with_music_credit(video.caption or "", "")
    if video.post_caption:
        video.post_caption = with_music_credit(video.post_caption, "")


def file_hash(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def user_lists(session: Session, user: User) -> list[MusicList]:
    return list(session.exec(select(MusicList).where(MusicList.user_id == user.id)))


def list_ids(ml: MusicList) -> list[int]:
    try:
        return [int(x) for x in json.loads(ml.track_ids_json or "[]")]
    except (TypeError, ValueError):
        return []
