""" "ADN cuốn hút" của video mẫu + chấm độ cuốn hút + chế độ xoay mới.

Lỗi người dùng báo: bản xoay mới đúng ý nhưng nhạt, mất phần giật gân kéo người xem. Bây giờ:
1. Rút ADN cuốn hút: cơ chế câu mở (câu hỏi, điều cấm kỵ, con số, tương phản, ngôi "bạn"...),
   các vòng mở (câu hỏi treo) và chỗ trả lời, nhịp leo thang, sự thật gây "wow" xếp hạng, cao
   trào cảm xúc, cú twist cuối, chỗ ngắt nhịp, số giây mỗi nhịp.
2. Ba chế độ: Bám sát (giữ trọn mạch, thứ tự, mọi chi tiết; chỉ đổi lời / giọng / hình),
   Cân bằng (giữ chủ đề, câu mở, sự thật hay nhất, twist; tự do sắp xếp), Sáng tạo (góc mới).
3. Chấm độ cuốn hút (mở đầu, tò mò, trả lời, năng lượng) cho cả bản gốc và bản viết lại; bản
   viết lại phải ≥ bản gốc − 1, không thì viết lại kèm góp ý. Cấm câu sáo rỗng.
"""

from __future__ import annotations

import re
from typing import Literal

from pydantic import BaseModel, Field

from reelaff.references.fidelity import Core, fold

Style = Literal["close", "balanced", "creative"]
STYLE_LABEL = {"close": "Bám sát", "balanced": "Cân bằng", "creative": "Sáng tạo"}
MARGIN = 1.0  # bản viết lại được kém bản gốc tối đa 1 điểm

# Câu sáo rỗng làm video nhạt (so khớp không dấu, không phân biệt hoa thường)
BLAND = [
    "bạn có biết",
    "hôm nay mình sẽ",
    "hôm nay chúng ta",
    "cùng tìm hiểu",
    "hãy cùng",
    "thật thú vị",
    "vô cùng thú vị",
    "không thể tin được",
    "chắc hẳn ai cũng",
    "nhiều người không biết rằng",
    "trong cuộc sống hiện đại",
    "điều đặc biệt là",
    "thực sự rất",
    "có thể nói",
    "nói chung",
    "một cách đáng kinh ngạc",
    "bí mật đằng sau",
    "điều bất ngờ là",
]


class Loop(BaseModel):
    question: str = Field(description="Câu hỏi treo khiến người xem phải xem tiếp")
    payoff: str = Field(default="", description="Câu trả lời ở đâu / là gì")


class WowFact(BaseModel):
    fact: str
    wow: int = Field(ge=1, le=10, description="Mức gây bất ngờ 1–10")


class DNA(BaseModel):
    hook_mechanism: str = Field(
        description="Cơ chế câu mở: câu hỏi / điều cấm kỵ / con số sốc / tương phản / "
        "ngôi 'bạn' đặt người xem vào tình huống / kết quả trước / lời thú nhận..."
    )
    hook_why: str = Field(default="", description="Vì sao 3 giây đầu giữ được người xem")
    open_loops: list[Loop] = Field(default_factory=list, max_length=5)
    escalation: list[str] = Field(default_factory=list, max_length=6)
    wow_facts: list[WowFact] = Field(default_factory=list, max_length=6)
    emotional_peaks: list[str] = Field(default_factory=list, max_length=4)
    twist: str = Field(default="", description="Cú twist / câu chốt ở cuối")
    pattern_interrupts: list[str] = Field(default_factory=list, max_length=4)
    seconds_per_beat: float | None = None


DNA_SYSTEM = (
    "Bạn là biên tập viên video ngắn chuyên làm nội dung giật gân, giữ chân người xem. Đọc lời "
    "thoại và rút ra ADN CUỐN HÚT: cơ chế câu mở (nêu rõ cơ chế), các câu hỏi treo và chỗ trả "
    "lời, các nhịp leo thang căng thẳng, các sự thật gây bất ngờ nhất (xếp từ wow cao xuống), "
    "cao trào cảm xúc, cú twist / câu chốt cuối, các chỗ ngắt nhịp (đổi giọng, câu cực ngắn, "
    "câu hỏi tu từ). Chỉ dùng điều có trong lời thoại, giữ đúng con số. Tiếng Việt, ngắn gọn."
)


def extract_dna(llm, transcript: str, title: str = "") -> DNA:
    return llm.parse(
        DNA_SYSTEM, f"Tiêu đề: {title}\n\nLời thoại:\n{transcript[:6000]}", DNA, effort="low"
    )


def _sentences(text: str) -> list[str]:
    return [s.strip() for s in re.split(r"(?<=[.!?…])\s+|\n+", text) if len(s.strip()) > 3]


def rules_dna(transcript: str, duration: float | None = None) -> DNA:
    sents = _sentences(transcript)
    first = " ".join(sents[:2])  # cú móc thường nằm ở 1–2 câu đầu
    f = fold(first)
    if "?" in first:
        mech = "câu hỏi"
    elif re.search(r"\d", first) or re.search(r"\b(tram|nghin|trieu|ty)\b", f):
        mech = "con số sốc"
    elif re.search(r"\bban\b", f):
        mech = "ngôi 'bạn' đặt người xem vào tình huống"
    else:
        mech = "tình huống bất ngờ"
    loops = [Loop(question=s) for s in sents[1:] if s.endswith("?")][:3]
    wow = [
        WowFact(fact=s, wow=7) for s in sents if re.search(r"\d|tram|nghin|xu tu|chet", fold(s))
    ][:4]
    spb = round(duration / max(1, len(sents)), 1) if duration else None
    return DNA(
        hook_mechanism=mech,
        open_loops=loops,
        wow_facts=wow,
        twist=sents[-1] if sents else "",
        seconds_per_beat=spb,
    )


# ---------------------------------------------------------------- chấm độ cuốn hút


class Engage(BaseModel):
    hook: int = Field(ge=0, le=10, description="3 giây đầu có giữ người xem không")
    curiosity: int = Field(ge=0, le=10, description="Câu hỏi treo, muốn xem tiếp")
    payoff: int = Field(ge=0, le=10, description="Trả lời thoả mãn, có twist / câu chốt")
    energy: int = Field(ge=0, le=10, description="Nhịp nhanh, cụ thể, sống động, không sáo rỗng")
    note: str = Field(default="", max_length=240, description="Góp ý cụ thể để cuốn hút hơn")


ENGAGE_SYSTEM = (
    "Bạn chấm độ cuốn hút của kịch bản video ngắn 9:16 tiếng Việt (0–10 mỗi mục), khắt khe như "
    "thuật toán đề xuất: hook = 3 giây đầu có khiến người xem dừng lướt không; curiosity = có "
    "câu hỏi treo kéo người xem tới cuối không; payoff = có trả lời thoả mãn và cú chốt không; "
    "energy = câu ngắn, cụ thể (con số, chi tiết giác quan, cái giá phải trả), không sáo rỗng. "
    "Câu chung chung, giảng giải, kết luận đạo lý làm giảm điểm. note: 1–2 góp ý cụ thể."
)


def score(e: Engage) -> float:
    return round((e.hook * 2 + e.curiosity + e.payoff + e.energy) / 5, 1)


def judge_engage(llm, lines: list[str]) -> Engage:
    return llm.parse(ENGAGE_SYSTEM, "\n".join(lines)[:5000], Engage, effort="low")


def bland_hits(lines: list[str]) -> list[str]:
    f = fold("\n".join(lines))
    return [p for p in BLAND if fold(p) in f]


def rules_engage(lines: list[str]) -> Engage:
    """Chấm thô khi không có AI: câu mở có câu hỏi / số / 'bạn', câu ngắn, ít sáo rỗng."""
    text = [x.strip() for x in lines if x.strip()]
    if not text:
        return Engage(hook=0, curiosity=0, payoff=0, energy=0)
    first = fold(text[0])
    hook = 4 + 2 * ("?" in text[0]) + 2 * bool(re.search(r"\d|\bban\b", first))
    curiosity = min(10, 4 + 2 * sum(x.endswith("?") for x in text[1:]))
    words = sum(len(x.split()) for x in text) / len(text)
    energy = max(0, min(10, 9 - int(max(0, words - 12) / 3) - 2 * len(bland_hits(text))))
    return Engage(hook=min(10, hook), curiosity=curiosity, payoff=6, energy=energy)


# ---------------------------------------------------------------- chỉ dẫn viết

RULES = (
    "LUẬT VIẾT CUỐN HÚT: câu đầu là cú móc mạnh nhất, nói trong 3 giây, dùng lại ĐÚNG cơ chế câu "
    "mở của mẫu ({mech}) bằng lời mới. Giữ mọi câu hỏi treo và trả lời đúng chỗ. Giữ hoặc tăng độ "
    "căng: con số cụ thể, chi tiết giác quan, cái giá / rủi ro. Kết bằng cú twist / câu chốt. "
    "Câu ngắn, dồn dập; mỗi câu một ý; không giảng đạo lý. CẤM câu sáo rỗng: {bland}."
)


def mode_notes(core: Core, dna: DNA, style: Style, transcript: str) -> str:
    loops = "; ".join(f"“{x.question}” → {x.payoff or 'trả lời ở cuối'}" for x in dna.open_loops)
    wow = "\n".join(f"- ({w.wow}/10) {w.fact}" for w in sorted(dna.wow_facts, key=lambda w: -w.wow))
    rules = RULES.format(mech=dna.hook_mechanism, bland=", ".join(f"“{b}”" for b in BLAND[:10]))
    dna_txt = (
        f"ADN CUỐN HÚT của mẫu — câu mở: {dna.hook_mechanism} ({dna.hook_why}). "
        + (f"Câu hỏi treo: {loops}. " if loops else "")
        + (f"Leo thang: {' → '.join(dna.escalation)}. " if dna.escalation else "")
        + (f"Twist cuối: {dna.twist}." if dna.twist else "")
        + (f"\nSự thật gây wow:\n{wow}" if wow else "")
    )
    if style == "close":
        head = (
            "CHẾ ĐỘ BÁM SÁT: kể lại TRỌN câu chuyện của mẫu theo ĐÚNG thứ tự các ý, giữ MỌI "
            "chi tiết, con số, tên riêng, câu hỏi treo và cú twist. Mỗi câu gốc → một câu mới "
            "cùng ý nhưng lời khác hẳn (không chép quá 7 từ liền), giọng của linh vật. "
            "Không thêm, không bớt ý.\n"
            f"LỜI GỐC (chỉ để bám ý, KHÔNG chép):\n{transcript[:3500]}"
        )
    elif style == "balanced":
        head = (
            "CHẾ ĐỘ CÂN BẰNG: giữ chủ đề, cơ chế câu mở, các sự thật gây wow nhất và cú twist; "
            "được sắp xếp lại, gộp / tách ý cho nhịp nhanh hơn."
        )
    else:
        head = (
            "CHẾ ĐỘ SÁNG TẠO: cùng chủ đề và sự thật, nhưng chọn góc kể mới (ngôi kể khác, so sánh "
            "đời thường, đặt người xem vào tình huống); vẫn giữ cơ chế câu mở và cú twist."
        )
    return f"{head}\n\n{dna_txt}\n\n{rules}"


def regen_notes(prev: list[str], regen: list[int]) -> str:
    """Sửa vài chỗ: giữ nguyên các câu đã khoá, chỉ viết lại các câu được chọn."""
    lines = "\n".join(
        f"{i + 1}. {'[VIẾT LẠI] ' if i in regen else '[GIỮ NGUYÊN] '}{x}"
        for i, x in enumerate(prev)
    )
    return (
        f"SỬA VÀI CHỖ: trả về đúng {len(prev)} câu theo thứ tự. Câu [GIỮ NGUYÊN] chép y nguyên; "
        "chỉ viết lại câu [VIẾT LẠI] cho cuốn hút hơn, vẫn nối mạch với câu trước / sau.\n" + lines
    )


def merge_locked(
    prev: list[str], new: list[str], regen: list[int], skip: tuple[str, ...] = ()
) -> list[str]:
    """Câu khoá giữ y nguyên; câu mới (bỏ câu khoá AI chép lại, câu mở / kết cố định của kênh)
    lần lượt điền vào các chỗ cần viết lại. Thiếu câu mới thì giữ câu cũ."""
    locked = {prev[i].strip() for i in range(len(prev)) if i not in regen}
    drop = locked | {x.strip() for x in skip if x}
    fresh = [x.strip() for x in new if x.strip() and x.strip() not in drop]
    out = list(prev)
    for k, i in enumerate(i for i in regen if 0 <= i < len(prev)):
        if k < len(fresh):
            out[i] = fresh[k]
    return out
