"""Tạo từng cảnh (giọng đọc -> mốc thời gian -> ảnh xem trước) và ghép video cuối.

Mỗi cảnh có file riêng trong `data/media/videos/<video_id>/` nên tạo lại / thử lại một cảnh
không đụng tới cảnh khác; video cuối dùng lại giọng đọc đã tạo của từng cảnh (không đọc lại).
"""

import base64
import hashlib
import json
import os
import re
import socket
import subprocess
import tempfile
import threading
import wave
from collections.abc import Callable
from dataclasses import dataclass, field
from pathlib import Path
from typing import Protocol

from sqlmodel import Session, select

from reelaff.characters import rig_props
from reelaff.freeform import free_template, has_affiliate
from reelaff.jobs.queue import JobQueue
from reelaff.models import (
    BrandKit,
    Character,
    Job,
    JobStatus,
    Product,
    Scene,
    SceneAsset,
    SceneStatus,
    StockAsset,
    Video,
    VideoStatus,
    utcnow,
)
from reelaff.products.images import data_url, local_image_path
from reelaff.storyboard.sfx import LOOKS, sfx_props
from reelaff.storyboard.split import CTA_CAPTION, DEFAULT_POSE, DISCLOSURE
from reelaff.subtitles.whisper import Transcriber, Word
from reelaff.tts.engine import TTSEngine

SCENE_TAIL_SECONDS = 0.35  # khoảng nghỉ sau lời đọc mỗi cảnh
TIGHT_TAIL_SECONDS = 0.06  # khoảng nghỉ sát khi giữ nhịp nhanh / theo mẫu
TIGHT_PACINGS = {"nhip_nhanh"}
BUSY = {
    SceneStatus.QUEUED,
    SceneStatus.GENERATING_VOICE,
    SceneStatus.GENERATING_SUBTITLES,
    SceneStatus.RENDERING,
}
# Chuyển trạng thái hợp lệ. Mọi thay đổi trạng thái cảnh đều đi qua `transition`.
TRANSITIONS: dict[SceneStatus, set[SceneStatus]] = {
    SceneStatus.DRAFT: {SceneStatus.QUEUED},
    # QUEUED -> RENDERING: chỉ đổi phần hình, dùng lại giọng đọc đã có
    SceneStatus.QUEUED: {
        SceneStatus.GENERATING_VOICE,
        SceneStatus.RENDERING,
        SceneStatus.DRAFT,
        SceneStatus.FAILED,
    },
    SceneStatus.GENERATING_VOICE: {SceneStatus.GENERATING_SUBTITLES, SceneStatus.FAILED},
    SceneStatus.GENERATING_SUBTITLES: {SceneStatus.RENDERING, SceneStatus.FAILED},
    SceneStatus.RENDERING: {SceneStatus.DONE, SceneStatus.FAILED},
    SceneStatus.DONE: {SceneStatus.QUEUED, SceneStatus.DRAFT},
    SceneStatus.FAILED: {SceneStatus.QUEUED, SceneStatus.DRAFT},
}
PLACEHOLDER_IMAGE = (
    "data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='1080' height='1080'>"
    "<rect width='100%25' height='100%25' fill='%23232425'/></svg>"
)


class InvalidTransitionError(ValueError):
    pass


def transition(scene: Scene, new: SceneStatus) -> None:
    if new not in TRANSITIONS[scene.status]:
        raise InvalidTransitionError(f"Không thể chuyển cảnh từ {scene.status} sang {new}")
    scene.status = new
    scene.updated_at = utcnow()


# ---------- Dựng hình (Remotion) ----------


class Renderer(Protocol):
    def still(self, props: dict, out_path: Path, public_dir: Path, frame: int) -> Path: ...
    def render(self, props: dict, out_path: Path, public_dir: Path) -> Path: ...


class RemotionError(RuntimeError):
    pass


ANSI = re.compile(r"\x1b\[[0-9;]*m")


def remotion_error_line(output: str) -> str:
    """Lấy dòng lỗi có ích nhất từ log Remotion (bỏ mã màu, bỏ stack trace)."""
    lines = [ANSI.sub("", ln).strip() for ln in output.splitlines()]
    lines = [ln for ln in lines if ln and not ln.startswith("at ")]
    errors = [ln for ln in lines if "Error" in ln]
    return (errors[-1] if errors else " | ".join(lines[-2:]))[:300] or "không rõ lỗi"


NO_RESPONSE = "got no response"
INLINE_LIMIT = 1_500_000  # data URL lớn hơn ~1,5 MB thì ghi ra file


def free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return sock.getsockname()[1]


def _ffmpeg() -> str | None:
    from reelaff.references.analysis import _bin

    return _bin("ffmpeg")


def _transcode_bg(exe: str, src: Path, out: Path, seconds: float) -> bool:
    if not src.is_file():
        return False
    tmp = out.with_suffix(".part.mp4")
    cmd = [
        exe, "-y", "-v", "error", "-i", str(src), "-t", f"{seconds:.2f}", "-an",
        "-vf", "scale='if(gt(iw,ih),-2,480)':'if(gt(iw,ih),480,-2)',boxblur=10:1,fps=30",
        "-c:v", "libx264", "-preset", "veryfast", "-crf", "30", "-g", "12",
        "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(tmp),
    ]  # fmt: skip
    try:
        res = subprocess.run(cmd, capture_output=True, timeout=180, check=False)  # noqa: S603
    except (OSError, subprocess.TimeoutExpired):
        tmp.unlink(missing_ok=True)
        return False
    if res.returncode != 0 or not tmp.exists() or tmp.stat().st_size == 0:
        tmp.unlink(missing_ok=True)
        return False
    tmp.replace(out)
    return True


class RemotionCli:
    """Gọi Remotion CLI trong thư mục `video/` (đã `npm install`)."""

    def __init__(self, video_dir: Path, composition: str = "ReviewNhanh", timeout: int = 1800):
        self.video_dir = video_dir
        self.composition = composition
        self.timeout = timeout

    def _bin(self) -> str:
        name = (
            "remotion.cmd"
            if (self.video_dir / "node_modules/.bin/remotion.cmd").exists()
            else "remotion"
        )
        path = self.video_dir / "node_modules" / ".bin" / name
        if not path.exists():
            raise RemotionError("Không tìm thấy Remotion. Chạy `npm install` trong thư mục video.")
        return str(path)

    def _run(self, args: list[str], props: dict) -> None:
        """Chạy Remotion; trang dựng không phản hồi thì thử lại một lần trên cổng khác."""
        try:
            self._run_once(args, props, [])
        except RemotionError as e:
            if NO_RESPONSE not in str(e):
                raise
            try:
                self._run_once(args, props, [f"--port={free_port()}", "--timeout=120000"])
            except RemotionError as e2:
                if NO_RESPONSE in str(e2):
                    raise RemotionError(
                        "Trình dựng video (Chrome không giao diện) không mở được trang dựng "
                        "sau 2 lần thử. Thử lại sau ít phút; nếu vẫn lỗi, tắt phần mềm diệt "
                        "virus/proxy đang chặn localhost."
                    ) from e2
                raise

    def _run_once(self, args: list[str], props: dict, extra: list[str]) -> None:
        with tempfile.NamedTemporaryFile("w", suffix=".json", delete=False, encoding="utf-8") as f:
            json.dump(props, f, ensure_ascii=False)
            props_file = f.name
        env = {
            **os.environ,
            "NO_PROXY": "localhost,127.0.0.1,::1",
            "no_proxy": "localhost,127.0.0.1,::1",
        }
        try:
            res = subprocess.run(
                [self._bin(), *args, *extra, f"--props={props_file}"],
                env=env,
                cwd=self.video_dir,
                capture_output=True,
                text=True,
                encoding="utf-8",
                errors="replace",
                timeout=self.timeout,
                check=False,
            )
        except subprocess.TimeoutExpired as e:
            raise RemotionError("Remotion chạy quá lâu, đã dừng.") from e
        finally:
            Path(props_file).unlink(missing_ok=True)
        if res.returncode != 0:
            raise RemotionError("Remotion lỗi: " + remotion_error_line(res.stderr or res.stdout))

    @staticmethod
    def externalize_media(props: dict, public_dir: Path) -> dict:
        """Cảnh nền lớn dạng data URL -> file trong thư mục public của lần dựng.

        Props vài chục MB (một video nền 4K đã ~30 MB) làm trang dựng của Remotion không kịp
        phản hồi ("Visited http://localhost:3002/index.html but got no response").
        Trình dựng tải file qua máy chủ tĩnh của chính nó nên props chỉ còn vài trăm KB.
        """
        scenes = []
        for sc in props.get("scenes", []):
            bg = sc.get("background")
            src = (bg or {}).get("src") or ""
            if src.startswith("data:") and len(src) > INLINE_LIMIT:
                head, _, data = src.partition(",")
                mime = head[5:].split(";")[0]
                ext = {
                    "video/mp4": "mp4",
                    "video/webm": "webm",
                    "image/png": "png",
                    "image/webp": "webp",
                }.get(mime, "jpg" if mime.startswith("image/") else "mp4")
                raw = base64.b64decode(data)
                name = f"bg-{hashlib.sha1(raw).hexdigest()[:12]}.{ext}"
                target = public_dir / name
                if not target.exists():
                    target.write_bytes(raw)
                sc = {**sc, "background": {**bg, "src": name}}
            scenes.append(sc)
        return {**props, "scenes": scenes}

    @staticmethod
    def prepare_backgrounds(props: dict, public_dir: Path) -> dict:
        """Thu nhỏ + làm mờ sẵn + cắt đúng độ dài video nền (ffmpeg, lưu sẵn để dùng lại).

        Nền chỉ hiện mờ phía sau, nên 480p là đủ. Trình dựng phải tua video nền cho từng khung
        hình: file nhỏ, khung khoá dày (-g 12) và không còn bộ lọc blur CSS làm việc dựng nhanh
        hơn nhiều. Không có ffmpeg hoặc lỗi -> giữ file gốc.
        """
        exe = _ffmpeg()
        if not exe:
            return props
        scenes = []
        for sc in props.get("scenes", []):
            bg = sc.get("background") or {}
            src = bg.get("src") or ""
            if (
                bg.get("kind") == "video"
                and not bg.get("footage")  # cảnh quay của bạn giữ nét, không thu nhỏ + làm mờ
                and src
                and not src.startswith(("data:", "http"))
            ):
                clip = float(bg.get("duration") or sc.get("duration") or 6)
                length = round(min(clip, float(sc.get("duration") or clip) + 0.5), 2)
                name = f"bgp-{Path(src).stem[-24:]}-{int(length * 100)}.mp4"
                target = public_dir / name
                if target.exists() or _transcode_bg(exe, public_dir / src, target, length):
                    sc = {
                        **sc,
                        "background": {**bg, "src": name, "duration": length, "blurred": True},
                    }
            scenes.append(sc)
        return {**props, "scenes": scenes}

    @staticmethod
    def inline_audio(props: dict, public_dir: Path) -> dict:
        """Nhúng giọng đọc dạng data URL.

        Máy chủ tài nguyên của Remotion nghe trên 0.0.0.0 nhưng lại tải qua `localhost` (::1)
        trên Windows có IPv6 loopback -> ECONNREFUSED. Nhúng thẳng thì không cần máy chủ đó.
        """
        scenes = []
        for sc in props.get("scenes", []):
            audio = sc.get("audio")
            if audio and not audio.startswith(("data:", "http")):
                data = base64.b64encode((public_dir / audio).read_bytes()).decode()
                sc = {**sc, "audio": f"data:audio/wav;base64,{data}"}
            scenes.append(sc)
        out = {**props, "scenes": scenes}
        music = props.get("music")
        if music and not music.startswith(("data:", "http")) and (public_dir / music).is_file():
            ext = music.rsplit(".", 1)[-1].lower()
            mime = {"mp3": "audio/mpeg", "wav": "audio/wav", "ogg": "audio/ogg"}.get(
                ext, "audio/mp4"
            )
            data = base64.b64encode((public_dir / music).read_bytes()).decode()
            out["music"] = f"data:{mime};base64,{data}"
        return out

    def still(self, props: dict, out_path: Path, public_dir: Path, frame: int) -> Path:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        # Ảnh tĩnh không cần âm thanh
        props = {**props, "scenes": [{**sc, "audio": None} for sc in props.get("scenes", [])]}
        public_dir.mkdir(parents=True, exist_ok=True)
        props = self.prepare_backgrounds(self.externalize_media(props, public_dir), public_dir)
        self._run(
            [
                "still",
                "src/index.ts",
                self.composition,
                str(out_path),
                f"--frame={frame}",
                f"--public-dir={public_dir}",
                "--scale=0.5",
            ],
            props,
        )
        return out_path

    def render(self, props: dict, out_path: Path, public_dir: Path) -> Path:
        out_path.parent.mkdir(parents=True, exist_ok=True)
        self._run(
            [
                "render",
                "src/index.ts",
                self.composition,
                str(out_path),
                f"--public-dir={public_dir}",
            ],
            self.prepare_backgrounds(
                self.externalize_media(self.inline_audio(props, public_dir), public_dir), public_dir
            ),
        )
        return out_path


# ---------- Mốc thời gian lời đọc ----------


def audio_seconds(path: Path) -> float:
    try:
        import soundfile  # type: ignore[import-not-found]

        return float(soundfile.info(str(path)).duration)
    except ImportError:
        with wave.open(str(path), "rb") as w:
            return w.getnframes() / float(w.getframerate())


def estimate_words(text: str, seconds: float) -> list[Word]:
    """Chia thời lượng cho từng từ theo độ dài chữ (khi chưa cài faster-whisper)."""
    tokens = text.split()
    if not tokens:
        return []
    weights = [len(t) + 1 for t in tokens]
    total, t, words = sum(weights), 0.0, []
    for token, w in zip(tokens, weights, strict=True):
        step = seconds * w / total
        words.append(Word(text=token, start=round(t, 3), end=round(t + step, 3)))
        t += step
    return words


# ---------- Phụ thuộc của pipeline ----------


@dataclass
class PipelineDeps:
    media_root: Path
    tts_factory: Callable[[], TTSEngine]
    transcriber_factory: Callable[[], Transcriber | None]
    renderer: Renderer
    # "Tự động tạo video": main.py gắn hàm chạy các bước AI (cần AppContext để lấy khoá AI)
    auto_handler: Callable[[Session, dict], None] | None = field(default=None, repr=False)
    _tts: TTSEngine | None = field(default=None, init=False, repr=False)
    # Một mô hình VieNeu dùng chung cho dựng video và nghe thử: đọc lần lượt từng câu
    tts_lock: threading.Lock = field(default_factory=threading.Lock, init=False, repr=False)
    _transcriber: Transcriber | None = field(default=None, init=False, repr=False)
    _transcriber_loaded: bool = field(default=False, init=False, repr=False)

    def __post_init__(self) -> None:
        # Remotion chạy với cwd=video/, nên đường dẫn tương đối sẽ trỏ sai chỗ
        self.media_root = Path(self.media_root).resolve()

    def tts(self) -> TTSEngine:
        if self._tts is None:  # VieNeu nạp mô hình lâu -> chỉ nạp một lần
            self._tts = self.tts_factory()
        return self._tts

    def synthesize(self, text: str, voice: str, out_path: Path) -> Path:
        with self.tts_lock:
            return self.tts().synthesize(text, voice, out_path)

    def transcriber(self) -> Transcriber | None:
        if not self._transcriber_loaded:
            self._transcriber = self.transcriber_factory()
            self._transcriber_loaded = True
        return self._transcriber

    def media_dir(self, video_id: int) -> Path:
        path = self.media_root / "videos" / str(video_id)
        path.mkdir(parents=True, exist_ok=True)
        return path


def default_tts_factory() -> TTSEngine:
    from reelaff.tts.engine import VieNeuTTS

    return VieNeuTTS()


def default_transcriber_factory() -> Transcriber | None:
    """faster-whisper nếu đã cài (`uv sync --extra subtitles`), không thì ước lượng."""
    try:
        from reelaff.subtitles.whisper import FasterWhisperTranscriber

        return FasterWhisperTranscriber()
    except ImportError:
        return None


# ---------- Props cho Remotion ----------


def effective_duration(scene: Scene, tail: float = SCENE_TAIL_SECONDS) -> float:
    if scene.audio_duration:
        return round(max(scene.duration, scene.audio_duration + tail), 2)
    return scene.duration


def _tight_tail(video: Video | None) -> float:
    if video is not None and (video.preserve_beats or video.pacing in TIGHT_PACINGS):
        return TIGHT_TAIL_SECONDS
    return SCENE_TAIL_SECONDS


def tighten_voice(path: Path, speed: float = 1.0, trim_silence: bool = True) -> None:
    """Cắt khoảng lặng dư đầu/cuối câu và tăng tốc nhẹ bằng ffmpeg (giữ cao độ)."""
    exe = _ffmpeg()
    if not exe or not path.is_file():
        return
    filters: list[str] = []
    if trim_silence:
        filters.append(
            "silenceremove=start_periods=1:start_threshold=-40dB"
            ":stop_periods=-1:stop_duration=0.06:stop_threshold=-40dB"
        )
    if 0.5 <= speed <= 2.0 and abs(speed - 1.0) > 0.01:
        filters.append(f"atempo={speed:.2f}")
    if not filters:
        return
    tmp = path.with_suffix(".tight.wav")
    cmd = [exe, "-y", "-v", "error", "-i", str(path), "-af", ",".join(filters), str(tmp)]
    try:
        res = subprocess.run(cmd, capture_output=True, timeout=60, check=False)  # noqa: S603
        if res.returncode == 0 and tmp.is_file() and tmp.stat().st_size > 0:
            if audio_seconds(tmp) >= 0.15:
                tmp.replace(path)
                return
    except Exception:  # noqa: BLE001 — lỗi ffmpeg thì giữ file gốc
        pass
    tmp.unlink(missing_ok=True)


def _image_src(media_root: Path | None, product: Product | None, ref: str | None) -> str | None:
    """Ảnh tải lên (URL nội bộ / tên file) -> data URL cho Remotion; URL ngoài giữ nguyên."""
    if not ref or product is None:
        return None
    if media_root is not None:
        path = local_image_path(media_root, ref, product.id)
        if path is not None:
            return data_url(path)
    if ref.startswith(("https://", "http://", "data:")):
        return ref
    return None


MIME_VIDEO = {"mp4": "video/mp4", "webm": "video/webm"}


def background_props(session: Session | None, scene: Scene, media_root: Path | None) -> dict | None:
    """Cảnh nền đã tải về -> data URL (Remotion không cần máy chủ tài nguyên)."""
    if session is None or media_root is None or not scene.background_id:
        return None
    asset = session.get(StockAsset, scene.background_id)
    if asset is None:
        return None
    path = Path(media_root) / "stock" / asset.file_name
    if not path.exists():
        return None
    ext = path.suffix.lstrip(".").lower()
    if asset.kind == "video":
        mime = MIME_VIDEO.get(ext, "video/mp4")
        src = f"data:{mime};base64,{base64.b64encode(path.read_bytes()).decode()}"
    else:
        src = data_url(path)
    out = {"src": src, "kind": asset.kind, "duration": asset.duration}
    if scene.footage_offset is not None and asset.provider == "own":
        # Cảnh quay của chính bạn: hiện rõ cả khung, cắt theo tỉ lệ video, zoom / lia chậm
        out.update(footage=True, offset=scene.footage_offset)
    return out


def _kit(session: Session | None, user_id: int | None) -> BrandKit:
    kit = None
    if session is not None and user_id is not None:
        kit = session.exec(select(BrandKit).where(BrandKit.user_id == user_id)).first()
    return kit or BrandKit(user_id=user_id or 0)


def brand_props(session: Session | None, user_id: int | None) -> dict:
    kit = _kit(session, user_id)
    return {
        "name": kit.mascot_name,
        "color": kit.color,
        "accent": kit.accent,
        "show": kit.show_mascot,
    }


def scene_stickers(scene: Scene) -> list[dict]:
    try:
        items = json.loads(scene.stickers_json or "[]")
    except ValueError:
        return []
    out = []
    for it in items[:4]:
        text = str(it.get("text", "")).strip()[:40] if isinstance(it, dict) else ""
        if not text:
            continue
        out.append(
            {
                "text": text,
                "x": min(100.0, max(0.0, float(it.get("x", 50)))),
                "y": min(100.0, max(0.0, float(it.get("y", 30)))),
                "size": min(3.0, max(0.5, float(it.get("size", 1)))),
            }
        )
    return out


def scene_bullets(scene: Scene) -> list[str]:
    try:
        items = json.loads(scene.bullets_json or "[]")
    except ValueError:
        return []
    return [str(b)[:80] for b in items if str(b).strip()][:3]


def scene_acting(scene: Scene) -> dict | None:
    """Hoạt cảnh đã lưu (đã làm sạch theo danh mục hiện tại)."""
    from reelaff.storyboard.acting import valid_acting

    if not scene.acting_json:
        return None
    try:
        return valid_acting(json.loads(scene.acting_json))
    except ValueError:
        return None


def scene_props(
    scene: Scene,
    product: Product | None = None,
    media_root: Path | None = None,
    session: Session | None = None,
    affiliate: bool = True,
    tail: float = SCENE_TAIL_SECONDS,
) -> dict:
    template = scene.template if affiliate else free_template(scene.template)
    return {
        "template": template.value,
        "pose": (scene.pose or DEFAULT_POSE[template]).value,
        "poseCustom": scene.pose is not None,
        "bullets": scene_bullets(scene) or None,
        "speaker": scene.speaker or "mascot",
        "emotion": scene.emotion or None,
        "background": background_props(session, scene, media_root),
        "caption": scene.caption,
        "narration": scene.narration,
        "visual": scene.visual,
        "asset": scene.asset.value,
        "icon": scene.icon if scene.asset == SceneAsset.ICON else None,
        "image": _image_src(media_root, product, scene.image)
        if scene.asset == SceneAsset.PRODUCT
        else None,
        "duration": effective_duration(scene, tail),
        "audio": scene.audio_path,
        "words": json.loads(scene.timing_json) if scene.timing_json else None,
        "stickers": scene_stickers(scene) or None,
        "acting": scene_acting(scene),
        "transition": scene.transition or "cut",
        "textStyle": json.loads(scene.text_style_json) if scene.text_style_json else None,
    }


def story_cast(session: Session | None, video: Video) -> tuple[list[dict], dict[str, str]]:
    """Truyện: cả dàn nhân vật (vẽ giống nhau mọi tập) + giọng cố định của từng người nói."""
    if session is None or not video.series_id or not video.user_id:
        return [], {}
    from reelaff.models import Series
    from reelaff.story import NARRATOR_NAME, cast_members, load, pinned_voices, speaker_voices

    s = session.get(Series, video.series_id)
    if s is None or s.kind != "story":
        return [], {}
    data = load(s)
    cast = [
        {**(rig_props(m["character"], True) or {}), "key": m["key"], "name": m["name"][:40]}
        for m in cast_members(session, video.user_id, data)
    ]
    # Tập đã dựng giữ giọng đã chốt (đổi giọng chuỗi chỉ áp vào tập cũ khi người dùng chọn)
    voices = {**speaker_voices(session, video.user_id, data), **pinned_voices(data, video.id)}
    if data["narrator"].get("on"):
        cast.append({"key": "narrator", "name": NARRATOR_NAME, "show": False, "color": "#9CA3AF"})
    return cast, voices


def scene_voice(session: Session, video: Video, scene: Scene) -> str:
    """Giọng đọc của một cảnh: truyện = giọng cố định của người nói; còn lại như cũ."""
    if scene.speaker and (scene.speaker.startswith("c") or scene.speaker == "narrator"):
        _, voices = story_cast(session, video)
        if voices.get(scene.speaker):
            return voices[scene.speaker]
    return (video.friend_voice if scene.speaker == "friend" else None) or video.voice or ""


def _cast(session: Session | None, video: Video) -> tuple[Character | None, Character | None]:
    """Người dẫn / bạn diễn của video (thư viện nhân vật). None -> dùng Bộ nhận diện như cũ."""
    if session is None:
        return None, None
    host = session.get(Character, video.host_id) if video.host_id else None
    guest = session.get(Character, video.guest_id) if video.guest_id else None
    return host, guest


def video_props(
    video: Video,
    product: Product | None,
    scenes: list[Scene],
    media_root: Path | None = None,
    session: Session | None = None,
) -> dict:
    main_image = _image_src(media_root, product, product.image_url if product else None)
    owner = product.user_id if product else video.user_id
    kit = _kit(session, owner)
    affiliate = has_affiliate(video, product)
    host, guest = _cast(session, video)
    mascot = rig_props(host, kit.show_mascot) or {
        **brand_props(session, owner),
        "species": "parrot",
    }
    friend = rig_props(guest, video.use_friend) or {
        "name": kit.friend_name,
        "color": kit.friend_color,
        "show": video.use_friend,
        "species": "cloud",
    }
    cast, _ = story_cast(session, video)
    tail = _tight_tail(video)
    return {
        **({"cast": cast} if cast else {}),
        "productName": (product.name if product else video.title)[:80],
        "productImage": main_image or (PLACEHOLDER_IMAGE if product else ""),
        "price": product.price if product and product.price > 0 else None,
        "mascot": mascot,
        "aspect": video.aspect,
        "setting": video.setting or "studio",
        "friend": friend,
        # Không có sản phẩm -> không công khai tiếp thị, không mời xem link ở bình luận
        "disclosure": DISCLOSURE if affiliate else "",
        "ctaText": CTA_CAPTION if affiliate else "",
        "scenes": [scene_props(s, product, media_root, session, affiliate, tail) for s in scenes],
        # Nhạc nền: tên file trong thư mục video (public dir khi dựng) — file của chính người dùng
        "music": video.music_path,
        "musicVolume": video.music_volume,
        "look": video.look if video.look in LOOKS else "color",
        "sfx": sfx_props(media_root) if video.sfx else None,
        "continuous": bool(video.preserve_beats or video.pacing in TIGHT_PACINGS),
    }


# ---------- Lỗi dễ hiểu ----------

STEP_LABEL = {
    SceneStatus.GENERATING_VOICE: "Tạo giọng đọc",
    SceneStatus.GENERATING_SUBTITLES: "Tạo phụ đề",
    SceneStatus.RENDERING: "Dựng ảnh xem trước",
}


def explain_error(step: SceneStatus | None, e: Exception) -> str:
    label = STEP_LABEL.get(step, "Xử lý cảnh") if step else "Xử lý cảnh"
    if isinstance(e, ModuleNotFoundError) and "vieneu" in str(e):
        return f"{label} thất bại: chưa cài VieNeu-TTS (chạy `uv sync --extra tts --system-certs`)."
    if isinstance(e, ValueError) and "preset" in str(e):
        return f"{label} thất bại: {e}"
    msg = str(e).strip() or e.__class__.__name__
    return f"{label} thất bại: {msg[:300]}"


# ---------- Chạy một cảnh ----------


def _owner_video(session: Session, scene: Scene) -> tuple[Video, Product | None]:
    video = session.get(Video, scene.video_id)
    if video is None:
        raise LookupError("Không tìm thấy video của cảnh")
    return video, session.get(Product, video.product_id) if video.product_id else None


def run_scene(session: Session, scene: Scene, deps: PipelineDeps) -> Scene:
    """Chạy đủ 3 bước cho một cảnh. Không ném lỗi: lỗi được ghi vào cảnh (status=failed)."""
    video, _product = _owner_video(session, scene)
    folder = deps.media_dir(video.id)
    step: SceneStatus | None = None

    def enter(new: SceneStatus) -> None:
        nonlocal step
        step = new
        transition(scene, new)
        session.add(scene)
        session.commit()
        session.refresh(scene)

    scene.attempts += 1
    scene.error = None
    scene.started_at, scene.finished_at = utcnow(), None
    # Chỉ đổi phần hình (mẫu cảnh, tư thế, cảnh nền...) -> dùng lại giọng + phụ đề đã có.
    reuse = bool(scene.audio_path and scene.timing_json and (folder / scene.audio_path).exists())
    try:
        if not reuse:
            enter(SceneStatus.GENERATING_VOICE)
            audio_name = f"scene{scene.id}-v{scene.attempts}.wav"
            voice = scene_voice(session, video, scene)
            deps.synthesize(scene.narration, voice, folder / audio_name)
            rate = float(getattr(video, "speech_rate", 1.0) or 1.0)
            tight = bool(getattr(video, "preserve_beats", False) or video.pacing in TIGHT_PACINGS)
            if abs(rate - 1.0) > 0.01 or tight:
                tighten_voice(folder / audio_name, speed=rate, trim_silence=tight)
            scene.audio_path = audio_name
            scene.voice_used = voice
            scene.audio_duration = round(audio_seconds(folder / audio_name), 3)
            if tight:
                scene.duration = round(max(1.0, scene.audio_duration + TIGHT_TAIL_SECONDS), 2)

            enter(SceneStatus.GENERATING_SUBTITLES)
            transcriber = deps.transcriber()
            if transcriber is not None:
                words, source = transcriber.transcribe(folder / audio_name), "whisper"
            else:
                words, source = estimate_words(scene.narration, scene.audio_duration), "estimated"
            scene.timing_json = json.dumps([w.__dict__ for w in words], ensure_ascii=False)
            scene.timing_source = source

        enter(SceneStatus.RENDERING)
        preview_name = f"scene{scene.id}-v{scene.attempts}.png"
        props = video_props(video, _product, [scene], deps.media_root, session)
        middle = int(effective_duration(scene, _tight_tail(video)) * 30 / 2)
        deps.renderer.still(props, folder / preview_name, folder, middle)
        scene.preview_path = preview_name

        transition(scene, SceneStatus.DONE)
    except Exception as e:  # noqa: BLE001 — lỗi nào cũng ghi vào cảnh để người dùng thử lại
        scene.error = explain_error(step, e)
        scene.status = SceneStatus.FAILED
        scene.updated_at = utcnow()
    scene.finished_at = utcnow()
    session.add(scene)
    session.commit()
    session.refresh(scene)
    return scene


def ordered_scenes(session: Session, video_id: int) -> list[Scene]:
    return list(
        session.exec(
            select(Scene).where(Scene.video_id == video_id).order_by(Scene.position, Scene.id)
        ).all()
    )


def run_assemble(session: Session, video: Video, deps: PipelineDeps) -> Video:
    """Ghép video cuối từ các cảnh đã xong (dùng lại audio đã tạo). Xong -> chờ duyệt."""
    scenes = ordered_scenes(session, video.id)
    try:
        if not scenes or any(s.status != SceneStatus.DONE or not s.audio_path for s in scenes):
            raise RuntimeError("Còn cảnh chưa tạo xong")
        folder = deps.media_dir(video.id)
        version = len(list(folder.glob("final-v*.mp4"))) + 1
        out = folder / f"final-v{version}.mp4"
        deps.renderer.render(
            video_props(
                video,
                session.get(Product, video.product_id) if video.product_id else None,
                scenes,
                deps.media_root,
                session,
            ),
            out,
            folder,
        )
        video.render_path = out.name
        video.render_error = None
        video.status = VideoStatus.PENDING_REVIEW  # bắt buộc người duyệt trước khi đăng
    except Exception as e:  # noqa: BLE001
        video.render_error = f"Dựng video cuối thất bại: {str(e)[:300]}"
        video.status = VideoStatus.FAILED
    session.add(video)
    session.commit()
    session.refresh(video)
    return video


# ---------- Hàng đợi ----------

SCENE_JOB, ASSEMBLE_JOB, AUTO_JOB = "scene", "assemble", "auto"


def queue_scene(session: Session, scene: Scene) -> None:
    transition(scene, SceneStatus.QUEUED)
    scene.error = None
    scene.started_at = scene.finished_at = None  # thời gian chạy tính lại từ lần này
    session.add(scene)
    session.commit()
    JobQueue(session).enqueue(SCENE_JOB, {"scene_id": scene.id}, max_attempts=1)


def process_next(session: Session, deps: PipelineDeps) -> bool:
    """Xử lý một job trong hàng đợi. Trả về False nếu hàng đợi trống."""
    queue = JobQueue(session)
    job = queue.claim_next()
    if job is None:
        return False
    payload = queue.payload(job)
    if job.kind == SCENE_JOB:
        scene = session.get(Scene, payload.get("scene_id"))
        # Cảnh đã bị sửa / xoá trong lúc chờ -> bỏ qua job cũ
        if scene is not None and scene.status == SceneStatus.QUEUED:
            run_scene(session, scene, deps)
    elif job.kind == ASSEMBLE_JOB:
        video = session.get(Video, payload.get("video_id"))
        if video is not None and video.status == VideoStatus.RENDERING:
            run_assemble(session, video, deps)
    elif job.kind == AUTO_JOB and deps.auto_handler is not None:
        deps.auto_handler(session, payload)
    queue.complete(job)
    return True


def recover_interrupted(session: Session) -> int:
    """Khởi động lại backend giữa chừng: cảnh đang chạy -> lỗi (để bấm Thử lại)."""
    count = 0
    running = {
        SceneStatus.GENERATING_VOICE,
        SceneStatus.GENERATING_SUBTITLES,
        SceneStatus.RENDERING,
    }
    for scene in session.exec(select(Scene).where(Scene.status.in_(running))).all():
        scene.status = SceneStatus.FAILED
        scene.error = "Bị gián đoạn do backend khởi động lại. Bấm “Thử lại”."
        session.add(scene)
        count += 1
    for job in session.exec(select(Job).where(Job.status == JobStatus.RUNNING)).all():
        # job dựng + job tự động: chạy lại được an toàn (bước đã xong được bỏ qua)
        job.status = JobStatus.QUEUED if job.kind in (ASSEMBLE_JOB, AUTO_JOB) else JobStatus.FAILED
        session.add(job)
    session.commit()
    return count


SAFE_NAME = re.compile(r"^[\w.-]+$")
