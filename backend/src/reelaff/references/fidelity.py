"""Giữ đúng ý chính khi "xoay mới" / áp dụng mẫu.

Lỗi cũ: AI chỉ nhận cấu trúc + chủ đề chung chung ("Nghề lịch sử kỳ lạ") và lệnh "chọn góc nhìn khác
hẳn" → viết lạc sang chuyện khác, bịa niên đại / sự kiện, caption chung chung.

Bây giờ:
1. Rút "lõi" từ lời gốc trước: chủ đề cụ thể, điểm tò mò, lời giải, 3–6 sự thật, tên riêng.
2. Viết lại PHẢI giữ chủ đề + điểm tò mò + sự thật; chỉ đổi lời, góc kể, giọng.
   Không thêm sự thật mới.
3. Kiểm tra sau khi viết: đúng ý chính (AI chấm 0–10, cần ≥ 7) + phủ tên riêng / con số,
   cờ thông tin chưa kiểm chứng; không đạt thì viết lại một lần kèm góp ý, vẫn không đạt
   thì cảnh báo rõ.
"""

from __future__ import annotations

import re
import unicodedata

from pydantic import BaseModel, Field

PASS_SCORE = 7


class Core(BaseModel):
    topic: str = Field(description="Chủ đề CỤ THỂ trong 1 câu, vd 'Nghề hầu vua đi vệ sinh ở Anh'")
    hook: str = Field(default="", description="Điểm tò mò khiến người xem dừng lại")
    payoff: str = Field(default="", description="Điều người xem nhận được ở cuối")
    facts: list[str] = Field(default_factory=list, max_length=6)
    entities: list[str] = Field(default_factory=list, max_length=10)
    audience: str = ""
    teaser: str = Field(default="", description="1 câu gợi tò mò cho caption, đúng nội dung")
    hashtags: list[str] = Field(default_factory=list, max_length=5)


CORE_SYSTEM = (
    "Bạn đọc lời thoại một video ngắn và rút ra LÕI nội dung. Chỉ dùng điều CÓ TRONG lời thoại, "
    "không thêm kiến thức ngoài. topic: chủ đề cụ thể (ai/cái gì, ở đâu, khi nào nếu có), không "
    "viết chung chung kiểu 'nghề lạ'. facts: 3–6 sự thật / tình tiết chính, giữ ĐÚNG con số, niên "
    "đại, tên riêng như lời gốc. entities: tên riêng, nơi chốn, mốc thời gian, con số quan trọng "
    "(viết như trong lời gốc). teaser: một câu gợi tò mò đúng nội dung để làm caption. hashtags: "
    "tối đa 5 hashtag tiếng Việt không dấu đúng chủ đề (có dấu #)."
)


def extract_core(llm, transcript: str, analysis: dict) -> Core:
    prompt = (
        f"Tiêu đề: {analysis.get('title', '')}\nMở đầu gốc: {analysis.get('hook_text', '')}\n\n"
        f"Lời thoại:\n{transcript[:6000]}"
    )
    return llm.parse(CORE_SYSTEM, prompt, Core, effort="low")


# ---------------------------------------------------------------- luật (không cần AI)

_NUM = re.compile(r"\d+(?:[.,]\d+)*")
_WORD_NUM = (
    "một mốt hai ba bốn tư năm lăm sáu bảy tám chín mười mươi linh lẻ trăm nghìn ngàn triệu tỷ "
    "thế kỷ"
).split()


def fold(text: str) -> str:
    t = unicodedata.normalize("NFD", text.lower().replace("đ", "d"))
    return re.sub(r"\s+", " ", "".join(ch for ch in t if unicodedata.category(ch) != "Mn")).strip()


def _sentences(text: str) -> list[str]:
    return [s.strip() for s in re.split(r"(?<=[.!?])\s+", text) if len(s.strip()) > 3]


def rules_core(transcript: str, analysis: dict, title: str) -> Core:
    sents = _sentences(transcript)
    caps: list[str] = []
    for sent in sents:
        words = re.findall(r"[\wÀ-ỹ]+", sent)
        run: list[str] = []
        for i, w in enumerate(words + [""]):
            if i > 0 and w[:1].isupper():
                run.append(w)
                continue
            if run:
                caps.append(" ".join(run))
            run = []
    ents = list(dict.fromkeys(c for c in caps if len(c) > 2))[:8]
    facts = [s for s in sents if _NUM.search(s) or any(e in s for e in ents)][:5] or sents[1:4]
    return Core(
        topic=title or analysis.get("topic", ""),
        hook=analysis.get("hook_text", "") or (sents[0] if sents else ""),
        facts=facts,
        entities=ents,
        teaser=analysis.get("hook_text", "") or title,
    )


def numbers_phrases(text: str) -> set[str]:
    """Con số / cụm số đếm (vd 'năm trăm năm', 'mười giờ', '1536') để so với lời gốc."""
    f = fold(text)
    out = set(_NUM.findall(f))
    words = f.split()
    nums = {fold(w) for w in _WORD_NUM}
    i = 0
    while i < len(words):
        if words[i].strip(",.") in nums:
            j = i
            while j < len(words) and words[j].strip(",.") in nums:
                j += 1
            if j - i >= 2:
                out.add(" ".join(w.strip(",.") for w in words[i:j]))
            i = j
        else:
            i += 1
    return out


def coverage(core: Core, text: str) -> tuple[float, list[str]]:
    """Tỉ lệ tên riêng / mốc của lõi còn xuất hiện trong bản viết lại."""
    ents = [e for e in core.entities if len(e) > 1]
    if not ents:
        return 1.0, []
    f = fold(text)
    missing = [e for e in ents if fold(e) not in f]
    return round(1 - len(missing) / len(ents), 2), missing


def new_numbers(text: str, source: str) -> list[str]:
    """Con số / niên đại có trong bản viết mà KHÔNG có trong lời gốc → có thể bịa."""
    src = numbers_phrases(source)
    src_f = fold(source)
    return sorted(n for n in numbers_phrases(text) if n not in src and n not in src_f)


# ---------------------------------------------------------------- AI chấm "đúng ý chính"


class Judge(BaseModel):
    score: int = Field(ge=0, le=10)
    same_topic: bool
    missing: list[str] = Field(default_factory=list, max_length=6)
    unsupported: list[str] = Field(default_factory=list, max_length=6)
    caption_on_topic: bool = True
    reason: str = Field(default="", max_length=300)


JUDGE_SYSTEM = (
    "Bạn là biên tập viên kiểm tra bản viết lại có GIỮ ĐÚNG Ý CHÍNH của video gốc không. So bản "
    "viết với lõi nội dung. score 0–10: 10 = cùng chủ đề, giữ điểm tò mò và các sự thật chính, chỉ "
    "đổi lời; ≤ 4 = lạc sang chuyện khác. same_topic: còn nói đúng chủ đề không. missing: sự thật "
    "chính bị bỏ. unsupported: câu khẳng định sự thật / con số / niên đại KHÔNG có trong lõi "
    "hay lời gốc (có thể bịa), trích ngắn. caption_on_topic: caption có nói về nội dung video "
    "không (chỉ "
    "'theo dõi kênh' là false). Chấm khắt khe."
)


def judge(llm, core: Core, source: str, narration: list[str], caption: str) -> Judge:
    prompt = (
        f"LÕI:\nChủ đề: {core.topic}\nĐiểm tò mò: {core.hook}\nLời giải: {core.payoff}\n"
        + "\n".join(f"- {x}" for x in core.facts)
        + f"\n\nLỜI GỐC (để đối chiếu sự thật):\n{source[:4000]}\n\nBẢN VIẾT LẠI:\n"
        + "\n".join(narration)
        + f"\n\nCAPTION:\n{caption}"
    )
    return llm.parse(JUDGE_SYSTEM, prompt, Judge, effort="low")


class Fidelity(BaseModel):
    ok: bool
    score: float
    coverage: float
    missing: list[str] = []
    unverified: list[str] = []
    reason: str = ""
    checked_by: str = "rules"  # gemini | claude | rules
    retried: bool = False


def check(
    llm, core: Core, source: str, narration: list[str], caption: str
) -> tuple[Fidelity, Judge | None]:
    text = "\n".join(narration)
    cov, missing_ents = coverage(core, text)
    nums = new_numbers(text, source) if source else []
    j: Judge | None = None
    if llm is not None:
        try:
            j = judge(llm, core, source, narration, caption)
        except Exception:  # noqa: BLE001 — chấm lỗi thì dùng luật
            j = None
    if j is not None:
        score = float(j.score) if j.same_topic else min(float(j.score), 4.0)
        unverified = list(
            dict.fromkeys([*j.unsupported, *(f"Con số / mốc mới: {n}" for n in nums)])
        )
        ok = score >= PASS_SCORE and cov >= 0.5
        reason = j.reason
        missing = list(dict.fromkeys([*j.missing, *missing_ents]))
        by = getattr(llm, "provider", "ai")
    else:
        score = round(cov * 10, 1)
        unverified = [f"Con số / mốc mới: {n}" for n in nums]
        ok = cov >= 0.6
        reason = "Kiểm tra bằng luật: so tên riêng và con số với lời gốc."
        missing = missing_ents
        by = "rules"
    if not ok and not reason:
        reason = "Bản viết lạc khỏi ý chính của video gốc."
    return (
        Fidelity(ok=ok, score=score, coverage=cov, missing=missing[:6], unverified=unverified[:6],
                 reason=reason, checked_by=by),
        j,
    )  # fmt: skip


def remix_notes(core: Core, mode: str, subject: str = "") -> str:
    """Chỉ dẫn cho người viết: giữ lõi, chỉ đổi lời / góc kể / giọng."""
    facts = "\n".join(f"- {x}" for x in core.facts)
    if mode == "remix":
        return (
            "VIẾT LẠI CÙNG MỘT CÂU CHUYỆN theo giọng kênh. BẮT BUỘC giữ:\n"
            f"- Chủ đề: {core.topic}\n- Điểm tò mò ở mở đầu: {core.hook}\n"
            f"- Lời giải / điều người xem nhận được: {core.payoff or '(như lời gốc)'}\n"
            f"- Các sự thật chính (giữ đúng con số, niên đại, tên riêng):\n{facts}\n"
            "Chỉ đổi: câu chữ (không chép nguyên câu nào), cách dẫn, góc kể, ví dụ so sánh đời "
            "thường, giọng của linh vật. KHÔNG đổi sang chủ đề khác, KHÔNG thêm sự thật, con số, "
            "niên đại hay nhân vật không có ở trên; không chắc thì bỏ. Caption phải nói về đúng "
            f"câu chuyện này (gợi tò mò: {core.teaser or core.hook}) rồi mới kêu gọi, hashtag "
            "đúng chủ đề."
        )
    return (
        f"Viết cho chủ đề MỚI: {subject}. Chỉ mượn CẤU TRÚC và kỹ thuật của mẫu (điểm tò mò kiểu "
        f"“{core.hook}”), KHÔNG kể lại câu chuyện của mẫu, KHÔNG mang sự thật của mẫu sang. Mọi sự "
        "thật phải là của chủ đề mới (dữ liệu sản phẩm / kiến thức phổ thông chắc chắn); không "
        "chắc thì bỏ. Caption nói về đúng nội dung video rồi mới kêu gọi, hashtag đúng chủ đề."
    )


def content_caption(core: Core, cta: str, hashtags: list[str]) -> str:
    """Caption dự phòng khi caption AI chỉ là câu kêu gọi chung chung."""
    tags = " ".join(dict.fromkeys([*core.hashtags, *hashtags]))[:200]
    lead = core.teaser or core.hook or core.topic
    return "\n\n".join(x for x in (lead.strip(), cta.strip(), tags.strip()) if x)


def caption_mentions(caption: str, core: Core) -> bool:
    """Caption có nhắc tới nội dung (từ khoá của chủ đề / tên riêng) không."""
    words = [w for w in fold(core.topic).split() if len(w) > 3]
    keys = [fold(e) for e in core.entities] + words
    if not keys:
        return True
    f = fold(caption)
    return any(k in f for k in keys)
