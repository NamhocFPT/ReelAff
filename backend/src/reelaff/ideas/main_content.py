"""Viết nội dung chính: mở đầu, 3–5 ý chính có chi tiết, ví dụ, mẹo / so sánh, kêu gọi,
lời đọc chia theo cảnh, caption + bình luận đầu tiên.

Dùng AI (Gemini / Claude) khi có khoá; không có khoá -> mẫu dự phòng điền từ dữ liệu thật của
sản phẩm và ghi chú của người dùng. Luật giữ nguyên ở mọi nguồn:
- Sản phẩm: chỉ dùng thông tin có trong dữ liệu / ghi chú; trải nghiệm -> [ĐIỀN TRẢI NGHIỆM THẬT];
  thông số chưa có nguồn -> [KIỂM TRA THÔNG TIN]. Link chỉ ở bình luận đầu tiên + dòng công khai.
- Chủ đề tự do: kiến thức phổ thông an toàn, không bịa số liệu, không link / kêu gọi mua.
- Chế độ tự động: không xưng đã dùng, bỏ khẳng định chưa kiểm chứng (giống auto_script).
"""

import re
from dataclasses import asdict, dataclass, field
from typing import Literal

from pydantic import BaseModel, Field

from reelaff.freeform import CHECK_LABEL, soft_cta
from reelaff.ideas.content import SLOT, SLOT_LABEL, hashtag, make_slot, scrub
from reelaff.ideas.ideator import GUARDRAILS, product_facts
from reelaff.ideas.persona import Persona
from reelaff.ideas.script_rules import (
    Format,
    NextPart,
    ScriptPlan,
    arrange,
    check,
    merge_fixed,
    rewrite_prompt,
    rules_fix,
    rules_for,
)
from reelaff.ideas.templates import price_text, short_name
from reelaff.ideas.topics import TOPIC_GUARDRAILS
from reelaff.storyboard.split import DISCLOSURE

# độ dài -> (giây, số ý chính, số câu lời đọc tối đa, số từ mỗi câu)
LENGTHS: dict[str, tuple[int, int, int, int]] = {
    "short": (20, 3, 6, 14),
    "medium": (40, 4, 8, 18),
    "long": (60, 5, 8, 24),
}
LENGTH_LABEL = {"short": "Ngắn ~20 giây", "medium": "Vừa ~40 giây", "long": "Dài ~60 giây"}
SECTIONS = ("hook", "points", "example", "tip", "cta", "narration", "caption")
FALLBACK_NOTE = "Mẫu dự phòng – thêm khoá Gemini để AI viết hay hơn"
_LINK_CTA = re.compile(r"bình luận|link|giỏ hàng|đặt mua|mua ngay", re.IGNORECASE)


# ---------- Kết quả ----------


@dataclass
class Point:
    title: str
    detail: str


@dataclass
class MainContent:
    hook: str
    points: list[Point]
    example: str
    tip: str
    cta: str
    narration: list[str]
    caption: str
    hashtags: list[str] = field(default_factory=list)
    first_comment: str = ""
    disclosure: str = ""
    source: str = "rules"
    length: str = "medium"
    mode: str = "manual"
    note: str = ""
    kind: str = ""  # loại nội dung AI ghi kèm (style_pick.KINDS), "" khi viết bằng mẫu
    plan: dict | None = None  # khai báo của AI: 3 phương án mở đầu, nhịp từng cảnh, kiểu kết
    rules: dict | None = None  # kết quả kiểm quy chế kịch bản (script_rules.Verdict.out)
    rules_rewritten: bool = False  # đã tự viết lại 1 lần các chỗ chưa đạt
    next_part: dict | None = None  # {title, outline} khi còn tư liệu cho phần sau

    def out(self) -> dict:
        d = asdict(self)
        text = "\n".join(self.narration)
        d["slots"] = [s for s in SLOT.findall(text)]
        d["words"] = len(text.split())
        d["seconds"] = round(len(text.split()) / 2.8)
        d["length_label"] = LENGTH_LABEL[self.length]
        d["script"] = text
        return d


# ---------- Schema cho AI ----------


class PointOut(BaseModel):
    title: str = Field(description="Tên ý chính, tối đa 8 từ")
    detail: str = Field(description="Chi tiết cụ thể của ý: con số / đặc điểm / cách làm, 1–2 câu")


class MainOut(BaseModel):
    hook: str = Field(description="Câu mở đầu giữ chân người xem trong 3 giây, tối đa 14 từ")
    points: list[PointOut] = Field(description="Các ý chính theo thứ tự")
    example: str = Field(description="Ví dụ / tình huống sử dụng cụ thể, 1–2 câu")
    tip: str = Field(description="Một mẹo hoặc so sánh hữu ích, 1–2 câu")
    cta: str = Field(description="Câu kêu gọi cuối video")
    narration: list[str] = Field(description="Lời đọc theo thứ tự, mỗi phần tử là lời của 1 cảnh")
    caption: str = Field(description="Caption Facebook theo giọng kênh, 2–4 câu, không link")
    hashtags: list[str] = Field(description="3–5 hashtag không dấu #")
    kind: Literal["review", "tips", "story", "facts", "comedy", "news"] = Field(
        default="tips",
        description=(
            "Loại nội dung: review (giới thiệu sản phẩm), tips (mẹo/hướng dẫn), story (kể chuyện/"
            "lịch sử), facts (sự thật/kiến thức), comedy (hài/đối thoại), news (tin tức)"
        ),
    )
    plan: ScriptPlan | None = Field(
        default=None,
        description="Khai báo quy chế: 3 phương án mở đầu, nhịp từng cảnh, kiểu kết (bắt buộc)",
    )


class SectionOut(BaseModel):
    text: str = Field(default="", description="Nội dung mới cho phần được yêu cầu (nếu là chữ)")
    points: list[PointOut] = Field(default_factory=list, description="Ý chính mới (nếu là ý)")
    narration: list[str] = Field(default_factory=list, description="Lời đọc mới (nếu là lời đọc)")


# ---------- Prompt ----------


def _shape(length: str) -> str:
    secs, n_points, n_lines, words = LENGTHS[length]
    return (
        f"Độ dài video khoảng {secs} giây. Viết đúng {n_points} ý chính. "
        f"Lời đọc gồm {max(4, n_lines - 1)}–{n_lines} câu (mỗi câu là 1 cảnh, tối đa {words} từ), "
        "đi theo thứ tự: mở đầu -> từng ý chính có chi tiết -> ví dụ -> mẹo/so sánh -> kêu gọi."
    )


def _system(
    persona: Persona,
    product,
    mode: str,
    fmt: Format = "standalone",
    next_outline: str = "",
    next_part: NextPart = "no",
) -> str:
    rules = GUARDRAILS if product is not None else TOPIC_GUARDRAILS
    auto = (
        "\n- CHẾ ĐỘ TỰ ĐỘNG: không xưng đã dùng / đã thử, không để chỗ trống trong ngoặc vuông; "
        "câu nào cần trải nghiệm thật thì đổi thành câu trung tính hoặc câu hỏi cho người xem."
        if mode == "auto"
        else ""
    )
    return (
        "Bạn là biên kịch video ngắn (Reels) cho Fanpage tiếng Việt. Viết NỘI DUNG CHÍNH đầy đủ, "
        "có giá trị thật cho người xem — không chỉ tiêu đề.\n\n"
        f"Hồ sơ kênh:\n{persona.describe()}\n\n{rules}{auto}\n"
        f"- TÊN: linh vật / người dẫn tên đúng là “{persona.mascot_name}”, "
        f"Fanpage là “{persona.page_name}”. "
        "Không đặt tên khác, biệt danh, hay thêm chữ sau tên (ví dụ không viết "
        f"“{persona.mascot_name} Vàng”).\n\n{rules_for(fmt, next_outline, next_part)}"
    )


def _subject(product, topic: str, notes: str, idea: str) -> str:
    rows = [f"Dữ liệu sản phẩm:\n{product_facts(product)}"] if product else [f"Chủ đề: {topic}"]
    if idea:
        rows.append(f"Ý tưởng / góc tiếp cận đã chọn: {idea}")
    if notes.strip():
        rows.append(
            "Ghi chú của chủ kênh (thông tin thật, ưu tiên dùng; trải nghiệm trong ghi chú "
            f"được phép nói):\n{notes.strip()}"
        )
    return "\n\n".join(rows)


# ---------- Hậu kiểm theo luật ----------


def fix_names(text: str, persona: Persona) -> str:
    """Giữ đúng tên linh vật / Fanpage: AI hay thêm chữ sau tên (vd. "Vẹt Vàng") → bỏ phần bịa."""
    name, page = persona.mascot_name.strip(), persona.page_name.strip()
    if not name or not text:
        return text

    def keep(m: re.Match) -> str:
        words = m.group(2).split(" ")[1:]
        out, i = name, 0
        # Chữ sau tên trùng tên Fanpage (vd. "Vẹt Biết Hết") → giữ
        while i < len(words) and page.lower().startswith(f"{out} {words[i]}".lower()):
            out, i = f"{out} {words[i]}", i + 1
        # Không phải tên Fanpage: tối đa 2 chữ viết hoa ngay sau tên là tên bịa → bỏ
        if out == name:
            while i < 2 and i < len(words) and words[i][:1].isupper():
                i += 1
        tail = words[i:]
        return out + (" " + " ".join(tail) if tail else "")

    text = re.sub(rf"(?<!\w)({re.escape(name)})((?: [^\s,.!?…:;()\"“”]+)+)", keep, text)
    # "Theo dõi Vẹt" → "Theo dõi Vẹt Biết Hết" (mời theo dõi thì dùng tên Fanpage)
    if page and page != name:
        rest = re.escape(page[len(name) :].strip())
        text = re.sub(
            rf"(?i)(theo dõi|follow)\s+{re.escape(name)}(?!\s+{rest})(?!\w)",
            lambda m: f"{m.group(1)} {page}",
            text,
        )
    return text


def _clean(text: str, persona: Persona) -> str:
    return fix_names(scrub(str(text or ""), persona.avoid_words), persona)


def _narration(lines, persona: Persona, product, length: str, mode: str) -> list[str]:
    max_lines = LENGTHS[length][2]
    body = [_clean(x, persona) for x in lines]
    body = [x for x in body if x]
    if mode == "auto":
        from reelaff.auto import auto_script

        body = auto_script(body)
    # Lời mời xem link chỉ ở câu cuối (sản phẩm); video tự do không nhắc link / mua
    # (bỏ tên sản phẩm trước khi dò: tên có chữ "link" / "bình" không phải lời mời)
    names = [
        n for n in ((product.name, short_name(product.name)) if product is not None else ()) if n
    ]

    def _is_cta(x: str) -> bool:
        for n in names:
            x = x.replace(n, " ")
        return bool(_LINK_CTA.search(x))

    body = [x for x in body if not _is_cta(x)]
    # câu mở đầu luôn đứng đầu; câu quen thuộc của kênh đặt ngay sau (không chào trước câu mở đầu)
    if product is not None:
        closing = persona.closing if _LINK_CTA.search(persona.closing or "") else ""
        closing = closing or "Link ở bình luận đầu tiên nha!"
    else:
        closing = soft_cta(persona.page_name)
    body = [x for x in body if x.strip().lower() != closing.strip().lower()]
    body = arrange(body, persona.opening)
    if len(body) > max_lines - 1:  # cắt bớt thân bài, giữ câu kết
        body = body[: max_lines - 2] + body[-1:]
    body.append(closing)
    return body


def _finish(c: MainContent, persona: Persona, product) -> MainContent:
    c.hook = _clean(c.hook, persona)
    c.example = _clean(c.example, persona)
    c.tip = _clean(c.tip, persona)
    c.points = [
        Point(_clean(p.title, persona), _clean(p.detail, persona))
        for p in c.points
        if _clean(p.title, persona) or _clean(p.detail, persona)
    ][: LENGTHS[c.length][1]]
    c.narration = _narration(c.narration, persona, product, c.length, c.mode)
    c.cta = c.narration[-1]
    c.hashtags = hashtag(c.hashtags)
    cap = _clean(c.caption, persona)
    cap = "\n".join(x for x in cap.splitlines() if not _LINK_CTA.search(x)).strip()
    if product is not None:
        c.disclosure = DISCLOSURE
        link = product.aff_link or "[DÁN LINK TIẾP THỊ LIÊN KẾT]"
        c.first_comment = f"👉 Link sản phẩm: {link}\n{DISCLOSURE}"
        cap = f"{cap}\n\n{persona.closing}".strip() if cap else persona.closing
    else:
        cap = f"{cap}\n\n{soft_cta(persona.page_name)}".strip()
    c.caption = cap[:900]
    if c.mode == "auto":
        from reelaff.auto import auto_line

        c.example = auto_line(c.example) or ""
        c.tip = auto_line(c.tip) or ""
        c.points = [p for p in c.points if not SLOT.search(p.title + p.detail)]
    return c


# ---------- AI ----------


def ai_main(
    llm,
    persona: Persona,
    product=None,
    topic: str = "",
    notes: str = "",
    length: str = "medium",
    mode: str = "manual",
    idea: str = "",
    fmt: Format = "standalone",
    next_outline: str = "",
    next_part: NextPart = "no",
) -> MainContent:
    prompt = (
        f"{_subject(product, topic, notes, idea)}\n\n{_shape(length)}\n"
        "Mỗi ý chính phải có chi tiết cụ thể (lấy từ dữ liệu / ghi chú / kiến thức phổ thông an "
        "toàn), không viết chung chung kiểu “rất tốt”, “rất tiện”."
    )
    system = _system(persona, product, mode, fmt, next_outline, next_part)
    out = llm.parse(system, prompt, MainOut, effort="medium")
    c = MainContent(
        hook=out.hook,
        points=[Point(p.title, p.detail) for p in out.points],
        example=out.example,
        tip=out.tip,
        cta=out.cta,
        narration=list(out.narration),
        caption=out.caption,
        hashtags=list(out.hashtags),
        source=llm.provider,
        length=length,
        mode=mode,
        kind=out.kind,
        plan=out.plan.model_dump() if out.plan else None,
        next_part=out.plan.next_part.model_dump() if out.plan and out.plan.next_part else None,
    )
    return _finish(c, persona, product)


# ---------- Quy chế kịch bản: kiểm + tự sửa 1 lần ----------


def _facts_source(product, notes: str = "") -> str:
    return f"{product_facts(product) if product is not None else ''}\n{notes}".strip()


def check_content(
    c: MainContent,
    persona: Persona,
    product=None,
    topic: str = "",
    notes: str = "",
    fmt: Format = "standalone",
    next_outline: str = "",
    recent_hook_types: tuple[str, ...] = (),
):
    from reelaff.storyboard.acting import is_serious

    text = " ".join(c.narration)
    nxt = next_outline or ((c.next_part or {}).get("outline") or "")
    return check(
        c.narration,
        plan=c.plan,
        fmt="episode" if nxt and fmt == "standalone" else fmt,
        next_outline=nxt,
        topic=topic or (product.name if product is not None else ""),
        source=_facts_source(product, notes),
        names=tuple(x for x in (persona.mascot_name,) if x),
        greetings=tuple(x for x in (persona.opening,) if x),
        serious=is_serious(f"{topic} {text}"),
        recent_hook_types=recent_hook_types,
    )


def enforce(
    c: MainContent,
    llm,
    persona: Persona,
    product=None,
    topic: str = "",
    notes: str = "",
    fmt: Format = "standalone",
    next_outline: str = "",
    next_part: NextPart = "no",
    recent_hook_types: tuple[str, ...] = (),
    fix: bool = True,
) -> MainContent:
    """Kiểm quy chế; chưa đạt thì viết lại MỘT lần chỉ các cảnh chưa đạt (AI nếu có, không thì sửa
    bằng code), rồi kiểm lại. Kết quả (đạt / chưa đạt + câu, lý do) nằm ở `c.rules`."""
    from reelaff.ai.llm import AIError

    args = (persona, product, topic, notes, fmt, next_outline, recent_hook_types)
    v = check_content(c, *args)
    if not v.ok and fix:
        old = list(c.narration)
        if llm is not None:
            try:
                system = _system(persona, product, c.mode, fmt, next_outline, next_part)
                prompt = f"{_subject(product, topic, notes, '')}\n\n{rewrite_prompt(old, v)}"
                out = llm.parse(system, prompt, MainOut, effort="low")
                c.narration = merge_fixed(old, list(out.narration), v)
                if out.plan:
                    c.plan = out.plan.model_dump()
                c = _finish(c, persona, product)
                c.rules_rewritten = True
            except AIError:
                pass
        else:
            names = tuple(x for x in (persona.mascot_name,) if x)
            c.narration = rules_fix(old, names, persona.opening)
            c.rules_rewritten = c.narration != old
        v = check_content(c, *args)
    c.rules = v.out()
    return c


def ai_rewrite(
    llm,
    persona: Persona,
    content: MainContent,
    section: str,
    index: int | None,
    product=None,
    topic: str = "",
    notes: str = "",
) -> MainContent:
    what = {
        "hook": "câu mở đầu (trả về trong text)",
        "points": "ý chính số " + str((index or 0) + 1) + " (trả về đúng 1 phần tử trong points)"
        if index is not None
        else "toàn bộ các ý chính (trả về trong points)",
        "example": "ví dụ / tình huống sử dụng (trả về trong text)",
        "tip": "mẹo / so sánh (trả về trong text)",
        "cta": "câu kêu gọi cuối (trả về trong text)",
        "narration": "toàn bộ lời đọc theo cảnh (trả về trong narration)",
        "caption": "caption Facebook (trả về trong text)",
    }[section]
    current = "\n".join(
        [
            f"Mở đầu: {content.hook}",
            *[f"Ý {i + 1}: {p.title} — {p.detail}" for i, p in enumerate(content.points)],
            f"Ví dụ: {content.example}",
            f"Mẹo/so sánh: {content.tip}",
            f"Kêu gọi: {content.cta}",
            "Lời đọc:",
            *content.narration,
        ]
    )
    prompt = (
        f"{_subject(product, topic, notes, '')}\n\n{_shape(content.length)}\n\n"
        f"Nội dung hiện tại:\n{current}\n\n"
        f"Viết lại {what} theo cách khác, hay hơn, cụ thể hơn; giữ các phần khác thống nhất."
    )
    out = llm.parse(_system(persona, product, content.mode), prompt, SectionOut, effort="low")
    c = MainContent(**{**asdict(content), "points": list(content.points)})
    c.points = [Point(**p) if isinstance(p, dict) else p for p in c.points]
    if section == "points":
        new = [Point(p.title, p.detail) for p in out.points]
        if index is not None and new and 0 <= index < len(c.points):
            c.points[index] = new[0]
        elif new:
            c.points = new
    elif section == "narration":
        c.narration = list(out.narration) or c.narration
    elif out.text.strip():
        setattr(c, section, out.text.strip())
        if section == "hook" and len(c.narration) > 1:
            c.narration[1] = out.text.strip()
        if section == "cta" and c.narration:
            c.narration[-1] = out.text.strip()
    c.source = llm.provider
    return _finish(c, persona, product)


# ---------- Mẫu dự phòng (không AI): điền từ dữ liệu thật ----------


def _desc_points(product) -> list[str]:
    parts = re.split(r"[\n;•]+|(?<=[.!?])\s+", product.description or "")
    return [p.strip(" -–*.") for p in parts if len(p.strip(" -–*.")) >= 6]


def _note_lines(notes: str) -> list[str]:
    parts = re.split(r"[\n;•]+", notes or "")
    return [p.strip(" -–*") for p in parts if len(p.strip(" -–*")) >= 4]


def _title_of(text: str, words: int = 6) -> str:
    w = re.split(r"[:,–-]", text, maxsplit=1)[0].split()
    return " ".join(w[:words]) + ("…" if len(w) > words else "")


_ORD = ("Thứ nhất", "Thứ hai", "Thứ ba", "Thứ tư", "Cuối cùng")


def _point_line(i: int, p: Point) -> str:
    """Một cảnh cho một ý: không lặp tên ý nếu chi tiết đã bắt đầu bằng nó."""
    detail = p.detail.strip().rstrip(".")
    lead = _ORD[min(i, len(_ORD) - 1)]
    if not p.title or detail.lower().startswith(p.title.rstrip("…").lower()):
        return f"{lead}, {detail[:1].lower()}{detail[1:]}."
    return f"{lead}, {p.title.lower()}: {detail}."


def rules_main(
    persona: Persona,
    product=None,
    topic: str = "",
    notes: str = "",
    length: str = "medium",
    mode: str = "manual",
    idea: str = "",
    variant: int = 0,
) -> MainContent:
    n_points = LENGTHS[length][1]
    notes_l = _note_lines(notes)
    hook_idea = idea.split(" — ")[0].strip()  # chỉ câu hook, góc tiếp cận không đọc thành lời
    if product is not None:
        name = short_name(product.name)
        price = price_text(product.price)
        facts: list[str] = _desc_points(product)
        points = [Point(_title_of(f), f) for f in facts]
        points += [Point(_title_of(n), n) for n in notes_l]
        if price:
            points.append(Point("Giá tham khảo", f"Giá đang hiển thị khoảng {price}, có thể đổi."))
        if product.rating:
            social = f"Đánh giá {product.rating:.1f} sao"
            if product.sales:
                social += f", đã bán hơn {product.sales:,}".replace(",", ".")
            points.append(Point("Người mua đánh giá", social + " (số liệu trên sàn)."))
        if not points:
            points.append(
                Point(
                    "Điểm nổi bật",
                    make_slot(f"điểm bạn thấy đáng giá nhất ở {name} là gì?")
                    if mode == "manual"
                    else f"{name} có thông tin chi tiết trong trang sản phẩm.",
                )
            )
        hooks = [
            hook_idea or f"{name} có đáng tiền không?",
            f"Trước khi mua {name}, xem kỹ mấy điểm này.",
            f"{name}{' tầm ' + price if price else ''}: bạn nhận được những gì?",
        ]
        ask = f"Bạn sẽ dùng {name} vào việc gì nhất?"
        example = (
            notes_l[0]
            if notes_l
            else make_slot(f"bạn dùng {name} trong tình huống nào?")
            if mode == "manual"
            else f"Hợp với ai cần {(facts[0].lower() if facts else 'một món tiện cho hằng ngày')}."
        )
        tips = [
            "Mẹo: xem kỹ đánh giá có ảnh thật và so giá giữa vài shop trước khi đặt.",
            "Mẹo: kiểm tra phân loại, kích thước và chính sách đổi trả trước khi chốt đơn.",
        ]
        cta = persona.closing
    else:
        subject = topic.strip() or "chủ đề hôm nay"
        points = [Point(_title_of(n), n) for n in notes_l]
        generic = [
            Point("Hiểu đúng vấn đề", f"Hiểu rõ vì sao {subject.lower()} quan trọng với chính bạn"),
            Point("Bắt đầu từ việc nhỏ", "Chọn một thay đổi nhỏ, làm đều mỗi ngày trong 1 tuần."),
            Point("Theo dõi tiến bộ", "Ghi lại mỗi ngày để thấy điều gì hiệu quả với bạn."),
            Point("Tránh lỗi phổ biến", "Đừng làm quá nhiều thứ cùng lúc rồi bỏ giữa chừng."),
            Point(
                "Hỏi người có chuyên môn", "Việc liên quan sức khoẻ, tiền bạc thì hỏi chuyên gia."
            ),
        ]
        points += generic
        hooks = [
            hook_idea or f"{subject}: những điều nên biết trước khi bắt đầu.",
            f"Bạn đang hiểu sai về {subject.lower()}?",
            f"Những bước đơn giản cho {subject.lower()} mà nhiều người bỏ qua.",
        ]
        ask = f"Với {subject.lower()}, bạn sẽ bắt đầu từ bước nào trước?"
        example = notes_l[0] if notes_l else f"Ví dụ: áp dụng {subject} ngay trong tuần này."
        tips = [
            "Mẹo: lưu video lại để làm theo từng bước.",
            "Mẹo: bắt đầu từ bước dễ nhất để giữ được thói quen.",
        ]
        cta = soft_cta(persona.page_name)
    points = points[:n_points]
    from reelaff.ideas.script_rules import HOOK_MAX_S, seconds

    fitting = [h for h in hooks if seconds(h) <= HOOK_MAX_S] or [
        (short_name(product.name, 6) + "?") if product is not None else f"{topic.strip()}."
    ]
    hook = fitting[variant % len(fitting)]
    tip = tips[variant % len(tips)]
    max_lines = LENGTHS[length][2]
    # câu mở đầu đứng đầu (câu quen thuộc của kênh đặt sau); ý chính, mẹo, ví dụ nếu còn chỗ;
    # kết bằng một câu hỏi cụ thể về chủ đề / sản phẩm (quy chế kịch bản)
    # chỗ trống: trừ câu mở đầu, câu quen thuộc, câu hỏi kết, câu kêu gọi; chừa 1 chỗ cho mẹo
    room = max_lines - 3 - (1 if persona.opening else 0)
    said = points[: max(2, room - 1)]
    lines = [hook, *(_point_line(i, p) for i, p in enumerate(said))]
    for extra in (tip, example):
        if extra and len(lines) < room + 1:
            lines.append(extra)
    narration = [*lines, ask, cta]
    caption = f"{hook} {persona.mascot_name} tóm gọn {len(points)} ý chính trong video."
    tags = [persona.page_name.replace(" ", ""), (short_name(product.name, 3) if product else topic)]
    c = MainContent(
        hook=hook,
        points=points,
        example=example,
        tip=tip,
        cta=cta,
        narration=narration,
        caption=caption,
        hashtags=[t.replace(" ", "") for t in tags if t],
        source="rules",
        length=length,
        mode=mode,
        note=FALLBACK_NOTE,
    )
    return _finish(c, persona, product)


def content_from(data: dict) -> MainContent:
    d = {k: v for k, v in data.items() if k in MainContent.__dataclass_fields__}
    d["points"] = [Point(**p) if isinstance(p, dict) else p for p in d.get("points", [])]
    return MainContent(**d)


__all__ = [
    "CHECK_LABEL",
    "FALLBACK_NOTE",
    "LENGTHS",
    "MainContent",
    "SLOT_LABEL",
    "ai_main",
    "ai_rewrite",
    "content_from",
    "rules_main",
]


RETELL_NOTE = (
    "Không có khoá AI: đây là khung kể chuyện dựng từ tên, mốc thời gian trong mẫu (không chép "
    "lời gốc). Sửa lời ở bước Duyệt, hoặc thêm khoá Gemini để AI kể lại trọn câu chuyện"
)


def rules_retell(
    persona: Persona, topic: str, facts: list[str], entities: list[str], length: str = "medium"
) -> MainContent:
    """Dự phòng cho Xoay mới khi không có AI: giữ dáng KỂ CHUYỆN (không thành danh sách mẹo),
    chỉ dùng tên riêng và con số có trong mẫu, lời là của mình."""
    subject = topic.strip() or "câu chuyện hôm nay"
    names = sorted((e for e in entities if " " in e or len(e) > 4), key=lambda e: " " not in e)[:3]
    years = list(dict.fromkeys(m for f in facts for m in re.findall(r"\b1\d{3}\b|\b20\d{2}\b", f)))
    nums = list(
        dict.fromkeys(m for f in facts for m in re.findall(r"\d+(?:[.,]\d+)*", f) if m not in years)
    )
    from reelaff.ideas.script_rules import HOOK_MAX_S, seconds

    hook = next(
        (
            h
            for h in (
                f"Chuyện {subject.lower()} — nghe tưởng đùa mà có thật.",
                f"Chuyện {subject.lower()} có thật.",
                f"{subject}.",
            )
            if seconds(h) <= HOOK_MAX_S
        ),
        f"{' '.join(subject.split()[:14])}.",
    )
    beats = [hook]
    if names:
        beats.append(f"Nhân vật chính trong chuyện này: {', '.join(names)}.")
    beats.append(f"Ít ai biết hậu trường của {subject.lower()}.")
    if nums:
        beats.append(f"Con số đáng nhớ: {', '.join(nums[:3])}.")
    if years:
        beats.append(f"Tất cả xảy ra vào năm {years[0]}.")
        beats.append(f"Vì sao chuyện năm {years[0]} ấy đến giờ vẫn được kể lại?")
    else:
        beats.append(f"Vì sao {subject.lower()} đến giờ vẫn được nhắc tới?")
    c = MainContent(
        hook=hook,
        points=[],
        example="",
        tip="",
        cta="",
        narration=beats,
        caption=hook,
        hashtags=[persona.page_name.replace(" ", ""), subject.replace(" ", "")],
        source="rules",
        length=length,
        mode="auto",
        note=RETELL_NOTE,
    )
    return _finish(c, persona, None)
