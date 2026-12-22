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


class FakeRenderer:
    """Ghi file giả thay cho Remotion; ghi lại props để kiểm tra. `fail_on` = số lần gọi bị lỗi."""

    def __init__(self) -> None:
        self.stills: list[dict] = []
        self.renders: list[dict] = []
        self.fail_next = 0

    def _maybe_fail(self) -> None:
        if self.fail_next > 0:
            self.fail_next -= 1
            raise RuntimeError("Remotion lỗi: giả lập")

    def still(self, props: dict, out_path: Path, public_dir: Path, frame: int) -> Path:
        self.stills.append(props)
        self._maybe_fail()
        out_path.write_bytes(b"\x89PNG fake")
        return out_path

    def render(self, props: dict, out_path: Path, public_dir: Path) -> Path:
        self.renders.append(props)
        self._maybe_fail()
        out_path.write_bytes(b"fake mp4")
        return out_path


class FakeSplitter:
    """Bộ chia cảnh thay Claude: trả danh sách cảnh cố định hoặc ném lỗi."""

    def __init__(self, drafts=None, error: Exception | None = None) -> None:
        self.drafts = drafts or []
        self.error = error
        self.calls = 0

    def split(self, script: str, product_name: str):
        self.calls += 1
        if self.error:
            raise self.error
        return self.drafts
