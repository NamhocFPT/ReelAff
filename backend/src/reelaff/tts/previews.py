"""Nghe thử giọng đọc: đoạn mẫu cho từng giọng preset + "nghe thử với lời của bạn".

- Tạo bằng chính mô hình và cách gọi của bản dựng video (cái bạn nghe = cái video sẽ đọc).
- Chạy nền một luồng, lần lượt; mỗi lần đọc giữ khoá TTS chung trong lúc đọc một câu ngắn, nên
  video đang dựng chỉ phải chờ tối đa một câu nghe thử, không bị chặn.
- Lưu trong thư mục media (không đưa lên git), khoá theo giọng + lời + mô hình.
"""

from __future__ import annotations

import hashlib
import heapq
import itertools
import math
import struct
import threading
import time
import wave
from pathlib import Path
from typing import TYPE_CHECKING

from reelaff.tts.engine import ENGINE_TAG, PRESET_VOICES, ensure_preset

if TYPE_CHECKING:
    from reelaff.storyboard.pipeline import PipelineDeps

SAMPLE_TEXT = (
    "Xin chào, đây là giọng đọc mẫu. Bạn nghe thử rồi chọn giọng hợp với video của mình nhé."
)
MAX_TEXT = 200
FOLDER = "voice-previews"
# Mẫu chung xếp sau, lời của bạn ưu tiên trước
PRIO_USER, PRIO_NEXT, PRIO_SAMPLE = 0, 1, 2


def clean_text(text: str) -> str:
    return " ".join((text or "").split())[:MAX_TEXT].strip()


def preview_key(voice: str, text: str) -> str:
    raw = f"{ENGINE_TAG}|{voice}|{clean_text(text) or SAMPLE_TEXT}"
    return hashlib.sha1(raw.encode("utf-8")).hexdigest()[:20]


def wav_stats(path: Path) -> tuple[float, float]:
    """(giây, độ lớn RMS 0..1) — để biết tệp có tiếng thật, không câm, độ dài hợp lý."""
    with wave.open(str(path), "rb") as w:
        n, rate, width = w.getnframes(), w.getframerate(), w.getsampwidth()
        frames = w.readframes(n)
    secs = n / float(rate or 1)
    if width != 2 or not frames:
        return secs, 0.0 if not frames else 1.0
    count = len(frames) // 2
    step = max(1, count // 20000)  # lấy mẫu thưa cho nhanh
    vals = struct.unpack(f"<{count}h", frames[: count * 2])[::step]
    rms = math.sqrt(sum(v * v for v in vals) / max(1, len(vals))) / 32768.0
    return secs, rms


class VoicePreviews:
    def __init__(self, deps: PipelineDeps, background: bool = True) -> None:
        self.deps = deps
        self.background = background
        self.dir = deps.media_root / FOLDER
        self._q: list[tuple[int, int, str, str, str]] = []
        self._order = itertools.count()
        self._queued: set[str] = set()
        self._errors: dict[str, str] = {}
        self._took: dict[str, float] = {}
        self._cv = threading.Condition()
        self._thread: threading.Thread | None = None

    # ---------- trạng thái ----------

    def path(self, key: str) -> Path:
        return self.dir / f"{key}.wav"

    def status(self, voice: str, text: str = "") -> dict:
        key = preview_key(voice, text)
        p = self.path(key)
        if p.exists():
            return {"key": key, "status": "ready", "url": f"/api/voices/file/{key}.wav"}
        if key in self._errors:
            return {"key": key, "status": "error", "error": self._errors[key]}
        return {"key": key, "status": "pending" if key in self._queued else "missing"}

    def took(self, key: str) -> float | None:
        return self._took.get(key)

    # ---------- xếp hàng ----------

    def request(self, voice: str, text: str = "", prio: int = PRIO_USER) -> dict:
        ensure_preset(voice)
        text = clean_text(text)
        st = self.status(voice, text)
        if st["status"] in ("ready", "error"):
            return st
        if not self.background:  # test / chạy tay: đọc ngay
            self._make(st["key"], voice, text or SAMPLE_TEXT)
            return self.status(voice, text)
        with self._cv:
            if st["key"] not in self._queued:
                self._queued.add(st["key"])
            # đẩy lên trước nếu đang chờ ở mức thấp hơn: thêm bản ưu tiên, bản cũ bị bỏ qua
            heapq.heappush(
                self._q, (prio, next(self._order), st["key"], voice, text or SAMPLE_TEXT)
            )
            self._cv.notify()
        self._ensure_thread()
        return self.status(voice, text)

    def warm_samples(self) -> None:
        """Tạo sẵn đoạn mẫu cho mọi giọng (chạy nền, giọng nào xong trước nghe được trước)."""
        for v in PRESET_VOICES:
            if not self.path(preview_key(v, "")).exists():
                self.request(v, "", PRIO_SAMPLE)

    # ---------- luồng nền ----------

    def _ensure_thread(self) -> None:
        if self._thread is None or not self._thread.is_alive():
            self._thread = threading.Thread(target=self._loop, daemon=True, name="voice-previews")
            self._thread.start()

    def _loop(self) -> None:
        while True:
            with self._cv:
                while not self._q:
                    self._cv.wait(timeout=60)
                    if not self._q:
                        return  # rảnh lâu: dừng luồng, lần sau tự mở lại
                _, _, key, voice, text = heapq.heappop(self._q)
            if self.path(key).exists() or key in self._errors:
                with self._cv:
                    self._queued.discard(key)
                continue
            self._make(key, voice, text)

    def _make(self, key: str, voice: str, text: str) -> None:
        self.dir.mkdir(parents=True, exist_ok=True)
        tmp = self.dir / f"{key}.part.wav"
        started = time.monotonic()
        try:
            self.deps.synthesize(text, voice, tmp)
            secs, rms = wav_stats(tmp)
            words = max(1, len(text.split()))
            if rms < 0.003:
                raise RuntimeError("Đoạn nghe thử bị câm")
            if not (0.15 * words <= secs <= 1.5 * words + 2):
                raise RuntimeError(f"Độ dài bất thường ({secs:.1f} giây cho {words} từ)")
            tmp.replace(self.path(key))
            self._took[key] = round(time.monotonic() - started, 2)
        except Exception as e:  # noqa: BLE001 — báo lỗi cho giao diện, không làm sập luồng
            self._errors[key] = str(e)[:200] or "Không tạo được"
            tmp.unlink(missing_ok=True)
        finally:
            with self._cv:
                self._queued.discard(key)
