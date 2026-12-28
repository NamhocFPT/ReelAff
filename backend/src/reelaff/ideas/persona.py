"""Hồ sơ kênh (Fanpage) dùng để AI viết ý tưởng / kịch bản đúng giọng của kênh."""

import json
from dataclasses import dataclass, field

DEFAULT_PILLARS = ("Vẹt soi giá", "Vẹt so sánh", "Vẹt mách mẹo", "Top 3 Vẹt chọn", "Đừng mua nếu…")


@dataclass(frozen=True)
class Persona:
    page_name: str = "Vẹt Biết Hết"
    mascot_name: str = "Vẹt"
    tone: str = ""
    audience: str = ""
    opening: str = "Vẹt biết hết nè!"
    closing: str = "Link Vẹt để ở bình luận đầu tiên nha!"
    avoid_words: tuple[str, ...] = ()
    pillars: tuple[str, ...] = DEFAULT_PILLARS
    target_seconds: int = 18
    default_voice: str = ""
    # Mô tả người dẫn (từ thư viện nhân vật); mặc định là vẹt của kênh
    mascot_desc: str = "một chú vẹt hoạt hình"
    mascot_style: str = ""
    extra: dict = field(default_factory=dict)
    # Brand DNA (đoạn mô tả sẵn để chèn vào prompt)
    dna_text: str = ""

    def describe(self) -> str:
        """Đoạn mô tả kênh đưa vào prompt."""
        lines = [
            f"Tên Fanpage: {self.page_name}",
            f"Linh vật / người dẫn: {self.mascot_name} "
            f"({self.mascot_desc}, xưng “{self.mascot_name}”)",
            f"Giọng văn: {self.tone or 'thân thiện, ngắn gọn'}",
            f"Khán giả: {self.audience or 'người mua sắm online'}",
            f"Câu mở đầu quen thuộc: {self.opening}",
            f"Câu kết quen thuộc: {self.closing}",
            f"Chủ đề nội dung (pillar) của kênh: {', '.join(self.pillars)}",
            f"Độ dài video mục tiêu: khoảng {self.target_seconds} giây",
        ]
        if self.mascot_style:
            lines.append(f"Tính cách / cách nói của người dẫn: {self.mascot_style}")
        if self.avoid_words:
            lines.append(f"Từ KHÔNG được dùng: {', '.join(self.avoid_words)}")
        if self.dna_text:
            lines.append(self.dna_text)
        return "\n".join(lines)


def split_words(text: str) -> tuple[str, ...]:
    return tuple(w.strip() for w in text.replace("\n", ",").split(",") if w.strip())


def persona_of(kit) -> Persona:
    """Tạo Persona từ BrandKit (hoặc mặc định khi người dùng chưa lưu)."""
    try:
        pillars = tuple(p for p in json.loads(kit.pillars_json or "[]") if str(p).strip())
    except (TypeError, ValueError):
        pillars = ()
    from reelaff.brand_dna import describe_dna, parse_dna

    dna = parse_dna(getattr(kit, "dna_json", None))
    avoid = split_words(kit.avoid_words or "")
    if dna is not None:
        avoid = tuple(dict.fromkeys(avoid + tuple(dna.banned)))
    return Persona(
        dna_text=describe_dna(dna),
        page_name=kit.page_name or "Vẹt Biết Hết",
        mascot_name=kit.mascot_name or "Vẹt",
        tone=kit.tone,
        audience=kit.audience,
        opening=kit.opening,
        closing=kit.closing,
        avoid_words=avoid,
        pillars=pillars or DEFAULT_PILLARS,
        target_seconds=kit.target_seconds or 18,
        default_voice=kit.default_voice or "",
    )
