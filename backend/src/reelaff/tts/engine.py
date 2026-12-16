"""Giọng đọc tiếng Việt. Chỉ dùng giọng PRESET của VieNeu-TTS v3 Turbo.

Cấm: nhân bản giọng người thật (voice cloning), F5-TTS tiếng Việt (giấy phép CC-BY-NC).
"""

from pathlib import Path
from typing import Protocol

# 10 giọng "editor pick" của VieNeu v3 Turbo (tên hiển thị).
PRESET_VOICES: tuple[str, ...] = (
    "Adam bựa",
    "Trúc Ly",
    "Thiện Minh",
    "Mai Anh",
    "Hải Đăng",
    "Thùy Dung",
    "Thiền Tâm Đức",
    "Ngọc Huyền",
    "Quang Sơn",
    "Ngọc Trân",
)


class VoiceNotAllowedError(ValueError):
    pass


def ensure_preset(voice: str) -> str:
    if voice not in PRESET_VOICES:
        raise VoiceNotAllowedError(f"Giọng '{voice}' không nằm trong danh sách preset được phép.")
    return voice


class TTSEngine(Protocol):
    def synthesize(self, text: str, voice: str, out_path: Path) -> Path: ...


class VieNeuTTS:
    """Wrapper VieNeu-TTS (cài bằng `uv sync --extra tts`). Import lười để test không cần."""

    def __init__(self, mode: str = "v3turbo", **kwargs) -> None:
        from vieneu import Vieneu  # type: ignore[import-not-found]

        # v3turbo: 48 kHz, chạy CPU bằng ONNX Runtime (không cần GPU).
        self._tts = Vieneu(mode=mode, **kwargs)

    def synthesize(self, text: str, voice: str, out_path: Path) -> Path:
        ensure_preset(voice)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        # Chỉ truyền `voice` (preset). KHÔNG dùng `ref_audio` (voice cloning bị cấm).
        audio = self._tts.infer(text, voice=voice)
        self._tts.save(audio, out_path)
        return out_path

    def close(self) -> None:
        self._tts.close()
