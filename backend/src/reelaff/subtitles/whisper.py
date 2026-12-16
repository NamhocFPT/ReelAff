"""Phụ đề karaoke: lấy mốc thời gian từng từ bằng faster-whisper, xuất SRT/JSON cho Remotion."""

from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Protocol


@dataclass(frozen=True)
class Word:
    text: str
    start: float
    end: float


class Transcriber(Protocol):
    def transcribe(self, audio_path: Path) -> list[Word]: ...


class FasterWhisperTranscriber:
    """Cài bằng `uv sync --extra subtitles`. Chạy CPU int8 cho máy cá nhân."""

    def __init__(self, model_size: str = "small", device: str = "cpu", compute_type: str = "int8"):
        from faster_whisper import WhisperModel  # type: ignore[import-not-found]

        self.model = WhisperModel(model_size, device=device, compute_type=compute_type)

    def transcribe(self, audio_path: Path) -> list[Word]:
        segments, _info = self.model.transcribe(
            str(audio_path), language="vi", word_timestamps=True
        )
        words: list[Word] = []
        for seg in segments:
            for w in seg.words or []:
                words.append(Word(text=w.word.strip(), start=float(w.start), end=float(w.end)))
        return words


def _ts(seconds: float) -> str:
    ms = round(seconds * 1000)
    h, ms = divmod(ms, 3_600_000)
    m, ms = divmod(ms, 60_000)
    s, ms = divmod(ms, 1000)
    return f"{h:02d}:{m:02d}:{s:02d},{ms:03d}"


def group_words(words: list[Word], max_words: int = 4) -> list[list[Word]]:
    """Gom từ thành cụm ngắn để hiển thị phụ đề to trên màn dọc."""
    if max_words < 1:
        raise ValueError("max_words >= 1")
    return [words[i : i + max_words] for i in range(0, len(words), max_words)]


def to_srt(words: list[Word], max_words: int = 4) -> str:
    blocks = []
    for i, chunk in enumerate(group_words(words, max_words), start=1):
        text = " ".join(w.text for w in chunk)
        blocks.append(f"{i}\n{_ts(chunk[0].start)} --> {_ts(chunk[-1].end)}\n{text}\n")
    return "\n".join(blocks)


def to_remotion_json(words: list[Word]) -> list[dict]:
    return [asdict(w) for w in words]
