"""Tạo file nghe thử cùng một câu giới thiệu sản phẩm với 10 giọng preset của VieNeu v3 Turbo.

Chạy (từ thư mục backend):
    uv sync --extra tts --system-certs
    uv run python scripts/voice_samples.py

Kết quả: backend/samples/voices/<tên-giọng>.wav (thư mục đã gitignore).
Lần đầu sẽ tải model từ Hugging Face (vài trăm MB).
"""

import sys
import time
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from reelaff.tts.engine import PRESET_VOICES, VieNeuTTS  # noqa: E402

PITCH = (
    "Bình giữ nhiệt này giữ đá suốt hai mươi bốn giờ, nhỏ gọn bỏ vừa túi xách. "
    "Link mua mình để ở bình luận đầu tiên nhé!"
)
OUT_DIR = ROOT / "samples" / "voices"


def slug(name: str) -> str:
    ascii_name = unicodedata.normalize("NFKD", name.replace("đ", "d").replace("Đ", "D"))
    ascii_name = ascii_name.encode("ascii", "ignore").decode()
    return "-".join(ascii_name.lower().split())


def main() -> None:
    try:  # Dùng kho chứng chỉ Windows (mạng có proxy/antivirus kiểm tra SSL)
        import truststore

        truststore.inject_into_ssl()
    except ImportError:
        pass

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    tts = VieNeuTTS()
    try:
        for i, voice in enumerate(PRESET_VOICES, start=1):
            out = OUT_DIR / f"{i:02d}-{slug(voice)}.wav"
            t0 = time.perf_counter()
            tts.synthesize(PITCH, voice, out)
            print(f"[{i:02d}/10] {voice:<14} -> {out.name}  ({time.perf_counter() - t0:.1f}s)")
    finally:
        tts.close()


if __name__ == "__main__":
    main()
