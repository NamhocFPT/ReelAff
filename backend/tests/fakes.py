"""Bộ giả lập chỉ dùng trong test (không nằm trong code chạy thật)."""

import wave
from pathlib import Path

from reelaff.ideas.claude import ReelScript
from reelaff.models import Product
from reelaff.tts.engine import ensure_preset


class FakeScriptGenerator:
    def generate(self, product: Product, extra_brief: str = "") -> ReelScript:
        return ReelScript(
            hook=f"Bạn đã thử {product.name} chưa?",
            angle="giải quyết nỗi đau",
            lines=[
                f"Bạn đã thử {product.name} chưa?",
                "Mình dùng một tuần và thấy khác hẳn.",
                "Gọn, dễ dùng, giá lại mềm.",
                "Link mình để ở bình luận đầu tiên nhé!",
            ],
            caption=f"Review nhanh {product.name}",
            hashtags=["#reviewnhanh", "#shopee", "#dogiadung"],
        )


class FakeTTS:
    """Ghi file WAV im lặng, thời lượng ~ số từ * 0.35s."""

    sample_rate = 24000

    def synthesize(self, text: str, voice: str, out_path: Path) -> Path:
        ensure_preset(voice)
        out_path.parent.mkdir(parents=True, exist_ok=True)
        seconds = max(1.0, len(text.split()) * 0.35)
        frames = int(self.sample_rate * seconds)
        with wave.open(str(out_path), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(self.sample_rate)
            w.writeframes(b"\x00\x00" * frames)
        return out_path
