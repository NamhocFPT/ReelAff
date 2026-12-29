"""Mẫu có sẵn (chưa dùng AI): ý tưởng + kịch bản điền từ dữ liệu sản phẩm và hồ sơ kênh.

Chỉ dùng thông tin có thật trong sản phẩm (tên, giá, mô tả người dùng nhập, đánh giá, lượt bán).
Mọi trải nghiệm / kết quả sử dụng đều để thành chỗ [ĐIỀN TRẢI NGHIỆM THẬT: ...] cho người dùng.
"""

import re
from dataclasses import dataclass, field

from reelaff.ideas.content import finalize_lines, make_slot
from reelaff.ideas.persona import Persona


@dataclass
class IdeaDraft:
    pillar: str
    hook: str
    angle: str
    why: str
    templates: list[str] = field(default_factory=list)
    slots: list[str] = field(default_factory=list)


@dataclass
class ScriptVariant:
    title: str
    lines: list[str]
    caption: str
    hashtags: list[str]

    @property
    def script(self) -> str:
        return "\n".join(self.lines)


def price_text(vnd: int) -> str:
    return f"{vnd:,}đ".replace(",", ".") if vnd and vnd > 0 else ""


def highlights(product) -> list[str]:
    parts = re.split(r"[\n;,.•]+", product.description or "")
    return [p.strip(" -") for p in parts if len(p.strip(" -")) >= 3][:3]


def short_name(name: str, words: int = 5) -> str:
    """Tên gọn để đọc: bỏ phần trong ngoặc, tối đa vài từ."""
    w = re.sub(r"\s*[(\[][^)\]]*[)\]]", "", name).split() or name.split()
    return " ".join(w[:words]) + ("…" if len(w) > words else "")


def kind_of(pillar: str) -> str:
    p = pillar.lower()
    for key, kind in (
        ("giá", "price"),
        ("so sánh", "compare"),
        ("mẹo", "tip"),
        ("top", "top"),
        ("đừng mua", "dont"),
    ):
        if key in p:
            return kind
    return "general"


def _facts(product) -> str:
    bits = []
    if product.rating and product.rating > 0:
        bits.append(f"{product.rating:.1f} sao")
    if product.sales and product.sales > 0:
        bits.append(f"{product.sales:,} lượt bán".replace(",", "."))
    return ", ".join(bits)


def idea_for(pillar: str, product, persona: Persona) -> IdeaDraft:
    name = short_name(product.name)
    price = price_text(product.price)
    hl = highlights(product)
    facts = _facts(product)
    me = persona.mascot_name
    kind = kind_of(pillar)
    if kind == "price":
        return IdeaDraft(
            pillar,
            f"{price} cho {name}: đáng hay không?" if price else f"{name}: tiền nào của nấy?",
            f"{me} soi xem với giá này bạn nhận được gì, dựa trên thông tin sản phẩm"
            + (f" ({facts})" if facts else ""),
            "Người xem luôn tò mò “có đáng tiền không”; câu hỏi về giá giữ người xem tới cuối.",
            ["hook", "san_pham", "diem_noi_bat", "cta"],
            [
                "Bạn dùng nó vào việc gì, bao lâu rồi?",
                "Điều bạn thấy đáng tiền nhất (hoặc chưa đáng) là gì?",
            ],
        )
    if kind == "compare":
        return IdeaDraft(
            pillar,
            f"Trước và sau khi có {name}",
            f"{me} so sánh cách làm cũ với khi dùng {name}",
            "So sánh trước/sau dễ hình dung lợi ích mà không cần nói quá.",
            ["hook", "van_de", "so_sanh", "cta"],
            ["Trước đây bạn xoay xở thế nào?", "Sau khi dùng, điều gì khác đi thật sự?"],
        )
    if kind == "tip":
        return IdeaDraft(
            pillar,
            f"Mẹo dùng {name} ít ai để ý",
            f"{me} mách một cách dùng {name} hiệu quả hơn",
            "Nội dung mẹo hay được lưu và chia sẻ, giúp Reel sống lâu hơn.",
            ["hook", "san_pham", "diem_noi_bat", "cta"],
            ["Mẹo bạn tự rút ra khi dùng là gì?"],
        )
    if kind == "top":
        return IdeaDraft(
            pillar,
            f"3 lý do {me} chọn {name}",
            "Ba điểm nổi bật lấy từ mô tả sản phẩm"
            + (f": {', '.join(hl)}" if hl else "")
            + ", mỗi ý một câu ngắn",
            "Dạng danh sách ngắn dễ xem hết, hợp Reels 15–20 giây.",
            ["hook", "diem_noi_bat", "san_pham", "cta"],
            [] if len(hl) >= 3 else ["Điểm bạn thích nhất khi dùng là gì?"],
        )
    if kind == "dont":
        return IdeaDraft(
            pillar,
            f"Đừng mua {name} nếu bạn…",
            f"{me} nói thẳng ai KHÔNG hợp với sản phẩm, rồi ai sẽ thích nó",
            "Nói thật điểm chưa hợp tạo niềm tin, người hợp sẽ bấm link.",
            ["hook", "van_de", "san_pham", "cta"],
            ["Điểm chưa ổn hoặc ai không nên mua, theo trải nghiệm của bạn?"],
        )
    return IdeaDraft(
        pillar,
        f"{me} review nhanh {name}",
        f"{pillar}: giới thiệu {name} theo giọng của kênh",
        "Review ngắn, đúng trọng tâm.",
        ["hook", "san_pham", "cta"],
        ["Cảm nhận thật của bạn sau khi dùng?"],
    )


def fallback_ideas(product, persona: Persona, pillars: list[str]) -> list[IdeaDraft]:
    return [idea_for(p, product, persona) for p in pillars]


def _body(idea: IdeaDraft, product, persona: Persona, variant: int) -> list[str]:
    name = short_name(product.name)
    hl = highlights(product)
    price = price_text(product.price)
    kind = kind_of(idea.pillar)
    slots = [make_slot(s) for s in idea.slots] or [make_slot("Cảm nhận thật của bạn sau khi dùng?")]
    if kind == "top" and hl:
        items = [f"Thứ {i + 1}: {h[:1].upper()}{h[1:]}." for i, h in enumerate(hl)]
        return [
            idea.hook + ("" if idea.hook.endswith("?") else "."),
            *items,
            *slots[:1],
            f"Bạn sẽ dùng {name} vào việc gì nhất?",
        ]
    # câu mở đầu phải nêu cụ thể sản phẩm (quy chế kịch bản)
    hook = idea.hook if name.lower() in idea.hook.lower() else f"{name}: {idea.hook}"
    lines = [hook if variant == 0 else f"Hỏi thật: {hook[0].lower()}{hook[1:]}"]
    if hl:
        lower = [h[:1].lower() + h[1:] for h in hl[:2]]
        lines.append(f"Theo mô tả, {name} có {', '.join(lower)}.")
    if kind == "price" and price:
        lines.append(f"Giá hiện tại khoảng {price}, có thể thay đổi theo thời điểm.")
    lines.extend(slots)
    lines.append(f"Bạn sẽ dùng {name} vào việc gì nhất?")  # kết bằng câu hỏi cụ thể
    return lines


def fallback_scripts(idea: IdeaDraft, product, persona: Persona) -> list[ScriptVariant]:
    out = []
    for v in range(2):
        lines = finalize_lines(
            _body(idea, product, persona, v), persona.opening, persona.closing, persona.avoid_words
        )
        out.append(
            ScriptVariant(
                title=f"Bản {v + 1}: " + ("hỏi thẳng" if v == 0 else "hỏi thật"),
                lines=lines,
                caption=f"{idea.hook} {persona.mascot_name} kể bạn nghe 👇",
                hashtags=[
                    "#" + persona.page_name.replace(" ", ""),
                    "#reviewnhanh",
                    "#muasamonline",
                ],
            )
        )
    return out
