"""Sinh ý tưởng + kịch bản Reels bằng Claude API (structured output)."""

from typing import Protocol

from pydantic import BaseModel, Field

from reelaff.models import Product

SYSTEM_PROMPT = """Bạn là biên kịch Reels 20–35 giây cho Fanpage review sản phẩm Shopee.
Viết bằng tiếng Việt.
- Câu đầu là hook gây tò mò trong 2 giây đầu.
- Văn nói tự nhiên, câu ngắn (đọc bằng TTS), không hứa hẹn sai sự thật, không nói về giá
  nếu không chắc, không nhắc tên người thật.
- Kết bằng lời kêu gọi xem link ở bình luận đầu tiên (không ghi link trong thoại).
- Caption ngắn kèm 3–5 hashtag; không chèn link vào caption."""


class ReelScript(BaseModel):
    hook: str = Field(description="Câu mở đầu gây chú ý")
    angle: str = Field(description="Góc tiếp cận, ví dụ: giải quyết nỗi đau, so sánh, mẹo dùng")
    lines: list[str] = Field(description="Các câu thoại theo thứ tự, mỗi câu ≤ 15 từ")
    caption: str
    hashtags: list[str]


class ScriptGenerator(Protocol):
    def generate(self, product: Product, extra_brief: str = "") -> ReelScript: ...


class ClaudeRefusedError(RuntimeError):
    pass


class ClaudeScriptGenerator:
    """Gọi Claude qua SDK chính thức. Bật fallback phía server khi bị từ chối."""

    def __init__(self, api_key: str | None = None, model: str = "claude-opus-5-5", client=None):
        if client is None:
            import anthropic

            client = anthropic.Anthropic(api_key=api_key) if api_key else anthropic.Anthropic()
        self.client = client
        self.model = model

    def generate(self, product: Product, extra_brief: str = "") -> ReelScript:
        prompt = (
            f"Sản phẩm: {product.name}\nGiá: {product.price:,} VND\n"
            f"Hoa hồng: {product.commission_rate:.0%}\n{extra_brief}\n"
            "Viết 1 kịch bản Reels theo yêu cầu."
        )
        response = self.client.beta.messages.parse(
            model=self.model,
            max_tokens=16000,
            system=SYSTEM_PROMPT,
            messages=[{"role": "user", "content": prompt}],
            output_format=ReelScript,
            output_config={"effort": "medium"},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )
        if response.stop_reason == "refusal":
            raise ClaudeRefusedError("Claude từ chối yêu cầu; xem lại thông tin sản phẩm.")
        return response.parsed_output


class MockScriptGenerator:
    """Dùng khi chưa có API key hoặc trong test."""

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
