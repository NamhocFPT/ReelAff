"""Phân tích video mẫu và viết nội dung mới theo cấu trúc học được.

Nguồn hợp lệ (không tải / cào video của nền tảng):
- Link YouTube công khai: Gemini đọc thẳng URL (không tải về).
- Link TikTok: chỉ lấy tên + tác giả qua oEmbed công khai; lời thoại người dùng tự dán.
- Link Facebook / Instagram / Shopee: không đọc tự động (cần token / điều khoản không cho phép);
  người dùng dán lời thoại hoặc tải file mình có quyền dùng.
- File tải lên: ffprobe (thời lượng) + ffmpeg (số lần cắt cảnh) + Gemini xem file (nếu có khoá).
- Lời thoại dán vào: phân tích chữ.

Chống sao chép khi viết mới: không dùng lại hình / tiếng gốc; lời mới không được trùng một
chuỗi từ 8 từ liên tiếp trở lên với lời gốc (thử viết lại, sau đó bỏ câu còn trùng).
"""

import json
import re
import shutil
import subprocess
import unicodedata
from dataclasses import dataclass, field
from pathlib import Path
from urllib.parse import urlparse

from pydantic import BaseModel, Field

MAX_RUN = 8  # từ 8 từ liên tiếp trùng lời gốc trở lên = quá giống
WPS = 2.8  # tốc độ đọc tiếng Việt (từ / giây) để ước lượng thời lượng

LINK_BLOCKED = (
    "{name} không cho phép tải video tự động. Hãy dán lời thoại / caption, "
    "hoặc tải lên file video bạn có quyền dùng."
)
PLATFORM_NAME = {
    "facebook": "Facebook",
    "instagram": "Instagram",
    "tiktok": "TikTok",
    "shopee": "Shopee",
}


# ---------- Link ----------


def classify_link(url: str) -> str:
    """youtube | tiktok | facebook | instagram | shopee | other | invalid"""
    try:
        u = urlparse(url.strip())
    except ValueError:
        return "invalid"
    if u.scheme not in ("http", "https") or not u.netloc:
        return "invalid"
    host = u.netloc.lower().split(":")[0]
    host = host[4:] if host.startswith("www.") else host
    if host in ("youtube.com", "m.youtube.com", "youtu.be", "music.youtube.com"):
        return "youtube"
    if host.endswith("tiktok.com"):
        return "tiktok"
    if host.endswith(("facebook.com", "fb.watch", "fb.com")):
        return "facebook"
    if host.endswith(("instagram.com", "instagr.am")):
        return "instagram"
    if "shopee." in host or host.endswith("shp.ee"):
        return "shopee"
    return "other"


_YT_ID = re.compile(r"^[A-Za-z0-9_-]{11}$")


def youtube_url(url: str) -> str | None:
    """Chuẩn hoá link YouTube (watch / youtu.be / shorts) về dạng watch?v=ID; None nếu sai."""
    u = urlparse(url.strip())
    host = u.netloc.lower().removeprefix("www.").removeprefix("m.")
    vid = ""
    if host == "youtu.be":
        vid = u.path.strip("/").split("/")[0]
    elif u.path.startswith(("/shorts/", "/live/", "/embed/")):
        parts = u.path.strip("/").split("/")
        vid = parts[1] if len(parts) > 1 else ""
    else:
        for kv in u.query.split("&"):
            if kv.startswith("v="):
                vid = kv[2:]
    return f"https://www.youtube.com/watch?v={vid}" if _YT_ID.match(vid or "") else None


def oembed_meta(http, kind: str, url: str) -> dict:
    """Tên + tác giả qua oEmbed công khai (không cần token). Chỉ YouTube / TikTok."""
    endpoint = {
        "youtube": "https://www.youtube.com/oembed",
        "tiktok": "https://www.tiktok.com/oembed",
    }.get(kind)
    if not endpoint:
        return {}
    try:
        r = http.get(endpoint, params={"url": url, "format": "json"}, timeout=10)
        if r.status_code != 200:
            return {}
        d = r.json()
        return {
            "title": str(d.get("title") or "")[:200],
            "author": str(d.get("author_name") or "")[:120],
        }
    except Exception:  # noqa: BLE001 — chỉ là thông tin phụ
        return {}


# ---------- File video ----------


def _bin(name: str) -> str | None:
    found = shutil.which(name)
    if found:
        return found
    # ffmpeg đi kèm Remotion (video/node_modules) khi máy chưa cài riêng
    root = Path(__file__).resolve().parents[4] / "video" / "node_modules" / "@remotion"
    for sub in root.glob("compositor-*"):
        exe = sub / (f"{name}.exe" if (sub / f"{name}.exe").exists() else name)
        if exe.exists():
            return str(exe)
    return None


def probe_duration(path: Path) -> float | None:
    exe = _bin("ffprobe")
    if not exe:
        return None
    try:
        out = subprocess.run(  # noqa: S603 — đường dẫn file do server tạo
            [exe, "-v", "error", "-show_entries", "format=duration", "-of", "json", str(path)],
            capture_output=True,
            text=True,
            timeout=60,
        )
        return round(float(json.loads(out.stdout)["format"]["duration"]), 2)
    except Exception:  # noqa: BLE001
        return None


def detect_cuts(path: Path, threshold: float = 0.3) -> int | None:
    """Số lần chuyển cảnh (ffmpeg scene detection)."""
    exe = _bin("ffmpeg")
    if not exe:
        return None
    try:
        out = subprocess.run(  # noqa: S603
            [
                exe,
                "-hide_banner",
                "-nostats",
                "-i",
                str(path),
                "-an",
                "-sn",
                "-vf",
                f"select='gt(scene,{threshold})',showinfo",
                "-f",
                "null",
                "-",
            ],
            capture_output=True,
            text=True,
            timeout=300,
        )
        return out.stderr.count("pts_time:")
    except Exception:  # noqa: BLE001
        return None


def transcribe_local(path: Path) -> str | None:
    """Chuyển giọng nói thành chữ trên máy nếu có cài faster-whisper (tuỳ chọn)."""
    try:
        from faster_whisper import WhisperModel  # type: ignore[import-not-found]
    except ImportError:
        return None
    try:
        model = WhisperModel("small", device="cpu", compute_type="int8")
        segments, _ = model.transcribe(str(path), language="vi")
        lines = [s.text.strip() for s in segments if s.text.strip()]
        return "\n".join(lines).strip() or None
    except Exception:  # noqa: BLE001
        return None


# ---------- Kết quả phân tích ----------


class BeatOut(BaseModel):
    name: str = Field(description="Tên nhịp: Mở đầu / Vấn đề / Giải pháp / Bằng chứng / Kêu gọi...")
    purpose: str = Field(description="Nhịp này làm gì với người xem, 1 câu")
    seconds: float | None = Field(default=None, description="Khoảng thời lượng (giây) nếu biết")


class SegmentOut(BaseModel):
    text: str = Field(description="Nguyên văn câu / nhịp thoại (đầy đủ từ, không tóm tắt)")
    start: float | None = Field(default=None, description="Giây bắt đầu trong video gốc")
    end: float | None = Field(default=None, description="Giây kết thúc trong video gốc")
    duration: float | None = Field(default=None, description="Thời lượng đoạn này (giây)")


class AnalysisOut(BaseModel):
    title: str = Field(description="Tóm tắt chủ đề video mẫu, tối đa 12 từ")
    topic: str = Field(description="Chủ đề chung (không nhắc tên kênh gốc), tối đa 8 từ")
    transcript: str = Field(
        default="",
        description=(
            "Nguyên văn ĐẦY ĐỦ 100% lời thoại nghe / đọc được từ giây đầu tới giây cuối, "
            "không tóm tắt hay bỏ sót đoạn nào"
        ),
    )
    segments: list[SegmentOut] = Field(
        default_factory=list,
        description="Tách lời thoại thành từng câu/nhịp đúng theo nhịp cắt của video gốc",
    )
    hook_type: str = Field(
        description="Kiểu mở đầu: câu hỏi / con số gây tò mò / nỗi đau / kết quả trước..."
    )
    hook_text: str = Field(description="Điều xảy ra trong 3 giây đầu (lời + hình), 1–2 câu")
    beats: list[BeatOut] = Field(description="Cấu trúc theo thứ tự, 3–7 nhịp")
    on_screen_text: str = Field(
        description="Kiểu chữ trên màn hình: dày / ít, vị trí, nhấn từ khoá..."
    )
    cta: str = Field(description="Kêu gọi hành động ở cuối (nếu có)")
    techniques: list[str] = Field(description="Kỹ thuật thuyết phục / giữ chân, 2–6 mục ngắn")
    why_it_works: list[str] = Field(description="Vì sao video giữ được người xem, 2–4 mục")
    weak_points: list[str] = Field(description="Điểm yếu / chỗ có thể làm tốt hơn, 1–4 mục")
    tone: str = Field(description="Giọng điệu, tối đa 8 từ")
    cuts_estimate: int | None = Field(
        default=None, description="Ước lượng số lần chuyển cảnh nếu xem video"
    )
    duration_estimate: float | None = Field(
        default=None, description="Thời lượng video (giây) nếu xem video"
    )


ANALYZE_SYSTEM = (
    "Bạn là chuyên gia phân tích video ngắn (Reels / Shorts / TikTok) cho người làm nội dung "
    "tiếng Việt. Mục tiêu: rút ra CẤU TRÚC và KỸ THUẬT để học hỏi, không sao chép nội dung. "
    "Trả lời bằng tiếng Việt. Không bịa chi tiết không có trong video / lời thoại; chỗ nào không "
    "chắc thì nói “không rõ”. Không nhận xét về ngoại hình hay đời tư của người trong video."
)


def pacing(transcript: str, duration: float | None, cuts: int | None) -> dict:
    words = len(transcript.split())
    est = duration or (round(words / WPS, 1) if words else None)
    out: dict = {"words": words, "duration_s": est}
    if est:
        out["words_per_sec"] = round(words / est, 2) if words else None
        if cuts is not None:
            out["cuts"] = cuts
            out["cuts_per_10s"] = round(cuts / est * 10, 1)
    return out


_SENT = re.compile(r"(?<=[.!?…])\s+|\n+")
_CTA = re.compile(
    r"theo dõi|follow|link|bình luận|comment|mua|đặt hàng|lưu lại|chia sẻ|share|giỏ hàng", re.I
)
_PROBLEM = re.compile(r"vấn đề|khó chịu|mệt|lỗi|sai lầm|đừng|tránh|tại sao|vì sao|bực|ghét", re.I)
_PROOF = re.compile(r"\d|thử|kết quả|so sánh|trước và sau|chứng minh|nghiên cứu", re.I)


def sentences(text: str) -> list[str]:
    return [s.strip() for s in _SENT.split(text or "") if s and s.strip()]


def rules_analysis(
    transcript: str, title: str = "", duration: float | None = None, cuts: int | None = None
) -> AnalysisOut:
    """Phân tích bằng luật khi chưa có khoá AI: nhịp, mở đầu, kêu gọi, kỹ thuật dễ nhận ra."""
    ss = sentences(transcript)
    first = ss[0] if ss else ""
    hook_type = (
        "Câu hỏi"
        if first.endswith("?")
        else "Con số gây tò mò"
        if re.search(r"\d", first)
        else "Nỗi đau / vấn đề"
        if _PROBLEM.search(first)
        else "Nói thẳng chủ đề"
    )
    beats: list[BeatOut] = []
    if first:
        beats.append(BeatOut(name="Mở đầu", purpose="Giữ người xem trong 3 giây đầu"))
    body = ss[1:-1] if len(ss) > 2 else ss[1:]
    if any(_PROBLEM.search(s) for s in body):
        beats.append(BeatOut(name="Vấn đề", purpose="Gọi tên điều người xem đang gặp"))
    if body:
        beats.append(
            BeatOut(name="Nội dung chính", purpose=f"{len(body)} ý / bước được trình bày lần lượt")
        )
    if any(_PROOF.search(s) for s in body):
        beats.append(
            BeatOut(name="Bằng chứng / ví dụ", purpose="Con số, so sánh hoặc ví dụ cụ thể")
        )
    last = ss[-1] if len(ss) > 1 else ""
    cta = last if _CTA.search(last) else ""
    if cta:
        beats.append(BeatOut(name="Kêu gọi", purpose="Mời theo dõi / bình luận / xem thêm"))
    est = duration or (round(len(transcript.split()) / WPS, 1) if transcript.strip() else None)
    if est and beats:
        per = round(est / len(beats), 1)
        for b in beats:
            b.seconds = per
    techniques = []
    if first.endswith("?"):
        techniques.append("Mở bằng câu hỏi")
    if re.search(r"\d", transcript):
        techniques.append("Dùng con số cụ thể")
    if re.search(r"so với|hơn|thay vì", transcript, re.I):
        techniques.append("So sánh")
    if re.search(r"bước|thứ nhất|đầu tiên|tiếp theo|cuối cùng", transcript, re.I):
        techniques.append("Liệt kê theo bước")
    if cta:
        techniques.append("Kêu gọi hành động rõ ở cuối")
    wps = (len(transcript.split()) / est) if est else 0
    weak = []
    if len(first.split()) > 16:
        weak.append("Câu mở đầu dài, nên rút còn dưới 12 từ")
    if not cta:
        weak.append("Chưa có kêu gọi hành động ở cuối")
    if wps and wps > 3.5:
        weak.append("Nói khá nhanh, dễ bị bỏ lỡ ý")
    return AnalysisOut(
        title=(title or first)[:120] or "Video mẫu",
        topic=(title or first)[:60],
        transcript=transcript,
        hook_type=hook_type,
        hook_text=first[:200],
        beats=beats,
        on_screen_text="Không rõ (chỉ có lời thoại)",
        cta=cta,
        techniques=techniques or ["Không nhận ra kỹ thuật rõ ràng từ lời thoại"],
        why_it_works=[
            "Phân tích bằng luật từ lời thoại — thêm khoá Gemini để AI nhận xét chi tiết hơn"
        ],
        weak_points=weak,
        tone="Không rõ",
    )


def ai_analysis_text(llm, transcript: str, meta: dict) -> AnalysisOut:
    ctx = f"Tiêu đề gốc: {meta.get('title')}\n" if meta.get("title") else ""
    body = transcript[:12000]
    prompt = (
        f'{ctx}Lời thoại / caption của video mẫu:\n"""\n{body}\n"""\n\nPhân tích cấu trúc video.'
    )
    return llm.parse(ANALYZE_SYSTEM, prompt, AnalysisOut, effort="medium")


def ai_analysis_media(
    llm, meta: dict, youtube: str | None = None, file_path: str | None = None, transcript: str = ""
) -> AnalysisOut:
    extra = (
        f"\nLời thoại người dùng cung cấp thêm:\n{transcript[:6000]}" if transcript.strip() else ""
    )
    prompt = (
        "Xem toàn bộ video từ giây đầu tiên tới giây cuối cùng. "
        "1) Chép NGUYÊN VĂN ĐẦY ĐỦ 100% lời thoại (transcript) nghe được (hoặc chữ nói/sub trên "
        "video), tuyệt đối KHÔNG tóm tắt, KHÔNG rút gọn hay bỏ sót phần đầu/giữa/cuối. "
        "2) Tách vào `segments` theo đúng từng câu / nhịp cắt cảnh của video gốc kèm start/end/"
        "duration (giây). "
        "3) Đếm ước lượng số lần chuyển cảnh và thời lượng tổng, rồi phân tích cấu trúc: mở đầu "
        f"3 giây, các nhịp, nhịp độ, chữ trên màn hình, kêu gọi hành động, kỹ thuật.{extra}"
    )
    return llm.parse_media(
        ANALYZE_SYSTEM, prompt, AnalysisOut, youtube_url=youtube, file_path=file_path
    )


# ---------- Chống trùng lời gốc ----------


def _words(text: str) -> list[str]:
    t = unicodedata.normalize("NFC", text.lower())
    return re.findall(r"\w+", t)


def longest_common_run(a: str, b: str) -> tuple[int, str]:
    """Chuỗi từ liên tiếp dài nhất chung giữa a và b -> (số từ, đoạn trùng)."""
    wa, wb = _words(a), _words(b)
    if not wa or not wb:
        return 0, ""
    best, end = 0, 0
    prev = [0] * (len(wb) + 1)
    for i in range(1, len(wa) + 1):
        cur = [0] * (len(wb) + 1)
        ai = wa[i - 1]
        for j in range(1, len(wb) + 1):
            if ai == wb[j - 1]:
                cur[j] = prev[j - 1] + 1
                if cur[j] > best:
                    best, end = cur[j], i
        prev = cur
    return best, " ".join(wa[end - best : end])


@dataclass
class Originality:
    max_run: int = 0
    phrase: str = ""
    dropped: list[str] = field(default_factory=list)
    rewrites: int = 0

    def out(self) -> dict:
        return {
            "max_run": self.max_run,
            "phrase": self.phrase,
            "dropped": self.dropped,
            "rewrites": self.rewrites,
            "ok": self.max_run < MAX_RUN,
            "limit": MAX_RUN,
        }


def drop_copied(lines: list[str], source: str) -> tuple[list[str], list[str]]:
    keep, dropped = [], []
    for line in lines:
        if source and longest_common_run(line, source)[0] >= MAX_RUN:
            dropped.append(line)
        else:
            keep.append(line)
    return keep, dropped


# ---------- Bản tóm tắt cấu trúc đưa cho người viết (không đưa nguyên lời gốc) ----------


def structure_brief(a: dict, mode: str) -> tuple[str, str]:
    """-> (ghi chú cho người viết, góc tiếp cận). Chỉ dùng cấu trúc + kỹ thuật, không chép lời."""
    beats = " -> ".join(f"{b.get('name')} ({b.get('purpose')})" for b in a.get("beats", []))
    tech = ", ".join(a.get("techniques", [])[:5])
    weak = "; ".join(a.get("weak_points", [])[:3])
    notes = [
        f"Học theo CẤU TRÚC của một video mẫu (không chép lời, không nhắc tên kênh gốc): {beats}.",
        f"Kiểu mở đầu nên dùng: {a.get('hook_type')}.",
    ]
    if tech:
        notes.append(f"Kỹ thuật giữ chân nên áp dụng: {tech}.")
    if weak:
        notes.append(f"Tránh các điểm yếu của bản gốc: {weak}.")
    if mode == "remix":
        angle = (
            f"Xoay mới chủ đề “{a.get('topic') or a.get('title')}”: chọn góc nhìn khác hẳn "
            "bản gốc, "
            "ví dụ mới, cách nói mới; giữ nhịp độ tương tự nhưng mọi câu phải là lời mới"
        )
    else:
        angle = f"Áp dụng cấu trúc: {a.get('hook_type')} -> {beats}"
    return "\n".join(notes), angle


def length_for(duration: float | None) -> str:
    if not duration:
        return "medium"
    return "short" if duration <= 28 else "medium" if duration <= 48 else "long"


def own_video_transcript(scenes) -> tuple[str, float, int]:
    lines = [s.narration.strip() for s in scenes if (s.narration or "").strip()]
    duration = round(sum(float(s.duration or 0) for s in scenes), 1)
    return "\n".join(lines), duration, max(0, len(scenes) - 1)
