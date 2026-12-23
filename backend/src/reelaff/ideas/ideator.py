"""Vẹt lên ý tưởng + viết kịch bản bằng Claude (SDK chính thức, structured output).

Luật cứng trong prompt VÀ kiểm tra lại sau khi nhận kết quả: không bịa thông số / trải nghiệm,
không link trong lời thoại, link chỉ ở bình luận đầu tiên, chỗ cần trải nghiệm thật để trống.
"""

from pydantic import BaseModel, Field

from reelaff.ideas.content import SLOT_LABEL, finalize_lines, hashtag, scrub
from reelaff.ideas.persona import Persona
from reelaff.ideas.templates import IdeaDraft, ScriptVariant
from reelaff.models import SceneTemplate
from reelaff.storyboard.split import DISCLOSURE

TEMPLATE_IDS = [t.value for t in SceneTemplate if t != SceneTemplate.CLASSIC]

GUARDRAILS = f"""Luật bắt buộc:
- CHỈ dùng thông tin có trong dữ liệu sản phẩm. Không bịa thông số, công dụng, chứng nhận,
  so sánh với hãng khác, đánh giá của người khác hay số liệu không có.
- Không giả vờ đã dùng sản phẩm. Mọi trải nghiệm, cảm nhận, kết quả sử dụng phải để thành
  chỗ trống dạng [{SLOT_LABEL}: câu hỏi gợi ý] để người dùng tự điền.
- Không hứa hẹn về giá (giá có thể đổi), không nói "rẻ nhất", "tốt nhất", "cam kết", "100%".
- Không ghi link, không nhắc tên người thật, không dùng logo Shopee.
- Link tiếp thị chỉ để ở bình luận đầu tiên; video có dòng "{DISCLOSURE}".
- Tiếng Việt, văn nói tự nhiên, câu ngắn (đọc bằng giọng máy)."""


class IdeaOut(BaseModel):
    pillar: str = Field(description="Một chủ đề trong danh sách được phép")
    hook: str = Field(description="Câu mở đầu đọc trong 3 giây, tối đa 14 từ")
    angle: str = Field(description="Tóm tắt góc tiếp cận, 1–2 câu")
    why: str = Field(description="Vì sao ý tưởng này có thể bán được, 1 câu")
    templates: list[str] = Field(description="Chuỗi mẫu cảnh gợi ý, 3–6 mẫu")
    slots: list[str] = Field(description="Câu hỏi về trải nghiệm thật người dùng phải tự trả lời")


class IdeasOut(BaseModel):
    ideas: list[IdeaOut]


class VariantOut(BaseModel):
    title: str = Field(description="Tên ngắn của phương án")
    lines: list[str] = Field(description="Các câu thoại theo thứ tự, mỗi câu tối đa 15 từ")
    caption: str = Field(description="Caption bài đăng theo giọng kênh, không link")
    hashtags: list[str] = Field(description="3–5 hashtag")


class ScriptsOut(BaseModel):
    variants: list[VariantOut]


class IdeationError(RuntimeError):
    pass


def product_facts(product) -> str:
    rows = [f"Tên: {product.name}"]
    if product.price:
        rows.append(f"Giá hiện tại: {product.price:,} VND (có thể thay đổi)")
    if product.commission_rate:
        rows.append(f"Hoa hồng tiếp thị: {product.commission_rate:.0%} (KHÔNG nhắc trong video)")
    if product.rating:
        rows.append(f"Đánh giá: {product.rating:.1f} sao")
    if product.sales:
        rows.append(f"Lượt bán: {product.sales:,}")
    if product.shop_name:
        rows.append(f"Shop: {product.shop_name}")
    if (product.description or "").strip():
        rows.append(
            f"Mô tả / điểm nổi bật (người bán hoặc người dùng nhập):\n{product.description}"
        )
    return "\n".join(rows)


class ClaudeIdeator:
    def __init__(self, client, model: str = "claude-opus-5-5"):
        self.client = client
        self.model = model

    def _parse(self, system: str, prompt: str, schema, effort: str):
        response = self.client.beta.messages.parse(
            model=self.model,
            max_tokens=16000,
            system=system,
            messages=[{"role": "user", "content": prompt}],
            output_format=schema,
            output_config={"effort": effort},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )
        if response.stop_reason == "refusal":
            raise IdeationError("Claude từ chối yêu cầu; xem lại thông tin sản phẩm.")
        if response.stop_reason != "end_turn" or response.parsed_output is None:
            raise IdeationError(f"Claude không trả về kết quả ({response.stop_reason})")
        return response.parsed_output

    def ideas(self, product, persona: Persona, pillars: list[str]) -> list[IdeaDraft]:
        system = (
            "Bạn là trưởng nhóm nội dung của một Fanpage review sản phẩm Shopee bằng Reels.\n"
            f"{persona.describe()}\n\n{GUARDRAILS}"
        )
        prompt = (
            f"Dữ liệu sản phẩm:\n{product_facts(product)}\n\n"
            f"Hãy lên {len(pillars)} ý tưởng Reels, mỗi ý tưởng dùng MỘT chủ đề khác nhau trong: "
            f"{', '.join(pillars)}.\n"
            f"Mẫu cảnh được dùng: {', '.join(TEMPLATE_IDS)} (bắt đầu bằng hook, kết bằng cta)."
        )
        out = self._parse(system, prompt, IdeasOut, "medium")
        return clean_ideas(out.ideas, pillars, persona)

    def scripts(self, product, persona: Persona, idea: IdeaDraft) -> list[ScriptVariant]:
        system = (
            "Bạn là biên kịch Reels ngắn cho Fanpage review sản phẩm Shopee.\n"
            f"{persona.describe()}\n\n{GUARDRAILS}"
        )
        prompt = (
            f"Dữ liệu sản phẩm:\n{product_facts(product)}\n\n"
            f"Ý tưởng: chủ đề “{idea.pillar}”. Hook: {idea.hook or '(tự đặt)'}.\n"
            f"Góc tiếp cận: {idea.angle or '(tự chọn theo chủ đề)'}\n"
            f"Câu hỏi trải nghiệm cần để trống: {'; '.join(idea.slots) or '(tự đề xuất)'}\n\n"
            f"Viết 2 phương án kịch bản khác nhau, mỗi bản đọc khoảng "
            f"{persona.target_seconds} giây "
            "(4–7 câu). Mở bằng câu quen thuộc của kênh hoặc hook, kết bằng câu kết quen thuộc "
            f"(mời xem link ở bình luận đầu tiên). Chỗ cần trải nghiệm thật ghi đúng dạng "
            f"[{SLOT_LABEL}: câu hỏi]."
        )
        out = self._parse(system, prompt, ScriptsOut, "medium")
        variants = [
            ScriptVariant(
                title=scrub(v.title)[:60] or f"Bản {i + 1}",
                lines=finalize_lines(
                    v.lines, persona.opening, persona.closing, persona.avoid_words
                ),
                caption=scrub(v.caption, persona.avoid_words)[:300],
                hashtags=hashtag(v.hashtags),
            )
            for i, v in enumerate(out.variants[:2])
        ]
        if not variants:
            raise IdeationError("Claude không trả về kịch bản nào")
        return variants


def clean_ideas(raw, pillars: list[str], persona: Persona) -> list[IdeaDraft]:
    """Chỉ giữ ý tưởng thuộc chủ đề được phép, mỗi chủ đề một ý, mẫu cảnh hợp lệ."""
    allowed = {p.lower(): p for p in pillars}
    seen: set[str] = set()
    out: list[IdeaDraft] = []
    for i in raw:
        pillar = allowed.get(i.pillar.strip().lower())
        if not pillar or pillar in seen:
            continue
        seen.add(pillar)
        templates = [t for t in i.templates if t in TEMPLATE_IDS][:6]
        if not templates or templates[0] != "hook":
            templates = ["hook", *[t for t in templates if t != "hook"]]
        if templates[-1] != "cta":
            templates = [*[t for t in templates if t != "cta"], "cta"]
        out.append(
            IdeaDraft(
                pillar=pillar,
                hook=scrub(i.hook, persona.avoid_words)[:120],
                angle=scrub(i.angle, persona.avoid_words)[:300],
                why=scrub(i.why, persona.avoid_words)[:200],
                templates=templates,
                slots=[scrub(s)[:120] for s in i.slots if scrub(s)][:4],
            )
        )
    if not out:
        raise IdeationError("Claude không trả về ý tưởng hợp lệ")
    return out
