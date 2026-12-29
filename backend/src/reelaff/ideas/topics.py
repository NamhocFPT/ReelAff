"""Ý tưởng + kịch bản cho video nội dung tự do (theo chủ đề, không cần sản phẩm).

Luật: không đưa thông tin chưa chắc chắn như sự thật — mọi con số / khẳng định cần kiểm chứng
để thành chỗ [KIỂM TRA THÔNG TIN: ...] (chặn chia cảnh tới khi xác nhận hoặc bỏ); không tư vấn
y tế / tài chính / pháp lý; giọng của kênh; không link, không kêu gọi xem link.
"""

import re

from pydantic import BaseModel, Field

from reelaff.freeform import CHECK_LABEL, FREE_PILLARS, FREE_TEMPLATES, make_check, soft_cta
from reelaff.ideas.content import MAX_LINES, hashtag, scrub
from reelaff.ideas.persona import Persona
from reelaff.ideas.script_rules import rules_short
from reelaff.ideas.templates import IdeaDraft, ScriptVariant

FREE_TEMPLATE_IDS = [t.value for t in FREE_TEMPLATES]

TOPIC_GUARDRAILS = f"""Luật bắt buộc:
- Viết nội dung chi tiết, cụ thể, có giá trị thực tế bằng kiến thức phổ thông an toàn
  (mẹo đời thường, giải thích rõ ràng, ví dụ gần gũi). KHÔNG thay các ý phổ thông thành chỗ trống.
- Không bịa số liệu nghiên cứu, trích dẫn hay thống kê cụ thể; chỉ đặt
  [{CHECK_LABEL}: điều cần kiểm tra] khi câu có con số nghiên cứu chưa xác minh.
- Không đưa lời khuyên y tế, tài chính, đầu tư hay pháp lý chuyên sâu; chỉ chia sẻ thói quen
  lành mạnh, mẹo đời thường an toàn.
- Không nhắc tên người thật, không ghi link, không kêu gọi mua hàng hay xem link ở bình luận.
- Không nhắc sản phẩm / thương hiệu cụ thể.
- Tiếng Việt, văn nói tự nhiên, câu ngắn gọn rõ ý (đọc bằng giọng máy)."""

_CTA = re.compile(r"bình luận|link|giỏ hàng|đặt mua|mua ngay", re.IGNORECASE)


def finalize_free(lines, persona: Persona, friend_name: str = "") -> list[str]:
    """Câu mở đầu trước, câu quen thuộc ngay sau; kết bằng lời mời theo dõi kênh (không link)."""
    from reelaff.ideas.script_rules import arrange

    body = [scrub(str(x), persona.avoid_words) for x in lines]
    body = [x for x in body if x and not _CTA.search(x)]
    body = arrange(body, persona.opening)
    if len(body) > MAX_LINES - 1:
        body = body[: MAX_LINES - 2] + body[-1:]
    body.append(soft_cta(persona.page_name))
    return body


def topic_kind(pillar: str) -> str:
    p = pillar.lower()
    for key, kind in (
        ("mẹo", "tips"),
        ("giải thích", "explain"),
        ("sự thật", "fact"),
        ("hỏi", "qa"),
        ("mua sắm", "shopping"),
        ("kể chuyện", "story"),
    ):
        if key in p:
            return kind
    return "explain"


_IDEAS = {
    "tips": (
        "3 mẹo về {t} mà ít ai để ý",
        "Mẹo đánh số ngắn gọn, mỗi mẹo một câu, dễ làm theo ngay.",
        "Mẹo dùng được ngay thường được lưu và chia sẻ lại.",
        ["talk", "list_tips", "list_tips", "list_tips", "talk"],
    ),
    "explain": (
        "{t} là gì? Vẹt giải thích trong 20 giây",
        "Giải thích bằng ví dụ đời thường, không thuật ngữ.",
        "Người xem thích hiểu nhanh một điều họ hay nghe nhưng chưa rõ.",
        ["talk", "qanda", "story", "story", "talk"],
    ),
    "fact": (
        "Sự thật về {t} có thể bạn chưa biết",
        "Một sự thật chính, nêu nguồn khi đăng; phần số liệu phải kiểm tra trước.",
        "Sự thật bất ngờ giữ người xem tới cuối.",
        ["talk", "fact_card", "story", "talk"],
    ),
    "qa": (
        "Hỏi Vẹt: {t}?",
        "Một câu hỏi thường gặp, Vẹt trả lời ngắn, có bạn diễn hỏi lại.",
        "Định dạng hỏi – đáp gần gũi, dễ kéo bình luận hỏi tiếp.",
        ["talk", "dialogue", "dialogue", "qanda", "talk"],
    ),
    "shopping": (
        "Mua sắm thông minh: {t}",
        "Thói quen mua sắm tỉnh táo, không nhắc sản phẩm hay thương hiệu cụ thể.",
        "Chủ đề tiết kiệm luôn được quan tâm và xây lòng tin cho kênh.",
        ["talk", "list_tips", "list_tips", "talk"],
    ),
    "story": (
        "Chuyện Vẹt kể: {t}",
        "Kể một tình huống đời thường có bài học nhỏ ở cuối.",
        "Câu chuyện có nhân vật giúp người xem ở lại lâu hơn.",
        ["talk", "story", "dialogue", "story", "talk"],
    ),
}


def clean_topic(topic: str) -> str:
    """Chủ đề gọn để ghép giữa câu: bỏ dấu câu cuối, chữ đầu viết thường."""
    t = re.sub(r"\s+", " ", scrub(topic or "")).strip(" .?!")[:120]
    return t[:1].lower() + t[1:]


_QUESTION = re.compile(
    r"^(vì sao|tại sao|làm sao|làm thế nào|có nên|bao lâu|bao nhiêu|khi nào|ai |cái gì)|"
    r"\b(không|chưa)$",
    re.IGNORECASE,
)


def is_question(topic: str) -> bool:
    return bool(topic.strip().endswith("?") or _QUESTION.search(clean_topic(topic)))


def topic_idea_for(pillar: str, topic: str) -> IdeaDraft:
    kind = topic_kind(pillar)
    hook, angle, why, templates = _IDEAS[kind]
    t = clean_topic(topic) or "chuyện thường ngày"
    if is_question(topic) and kind in ("explain", "fact", "qa"):
        q = t[:1].upper() + t[1:]
        hook = {
            "explain": f"{q}? Vẹt giải thích trong 20 giây",
            "fact": f"{q}? Sự thật có thể bạn chưa biết",
            "qa": f"Hỏi Vẹt: {t}?",
        }[kind]
    else:
        hook = hook.format(t=t)
    hook = hook[:1].upper() + hook[1:]
    return IdeaDraft(
        pillar=pillar,
        hook=hook,
        angle=angle,
        why=why,
        templates=list(templates),
        slots=[f"Thông tin / số liệu về {t} cần kiểm tra trước khi đăng"],
    )


def fallback_topic_ideas(topic: str, pillars: list[str]) -> list[IdeaDraft]:
    return [topic_idea_for(p, topic) for p in pillars]


def _topic_body(idea: IdeaDraft, topic: str, friend: str, variant: int) -> list[str]:
    t = clean_topic(topic) or "chuyện thường ngày"
    kind = topic_kind(idea.pillar)
    if kind == "tips" or kind == "shopping":
        return [
            _end(idea.hook, "."),
            f"Mẹo 1: {make_check(f'mẹo thứ nhất về {t}')}",
            f"Mẹo 2: {make_check(f'mẹo thứ hai về {t}')}",
            f"Mẹo 3: {make_check(f'mẹo thứ ba về {t}')}",
        ]
    if kind == "qa" and friend:
        return [
            f"{friend}: Vẹt ơi, {t} là sao vậy?",
            f"Vẹt: Hỏi đúng Vẹt rồi! {make_check(f'câu trả lời ngắn về {t}')}",
            f"{friend}: Vậy mình nên làm gì?",
            f"Vẹt: {make_check(f'lời khuyên đời thường, an toàn về {t}')}",
        ]
    if kind == "fact":
        return [
            _end(idea.hook, "?"),
            f"{make_check(f'một con số hoặc sự thật về {t} kèm nguồn')}",
            "Nghe xong có bất ngờ không nè?",
        ]
    if kind == "story":
        lines = [
            f"Hôm qua Vẹt gặp chuyện này về {t}.",
            make_check(f"tình huống thật về {t}"),
            "Và bài học Vẹt rút ra là:",
            make_check("bài học ngắn"),
        ]
        if friend and variant == 1:
            lines.insert(2, f"{friend}: Rồi sao nữa Vẹt?")
        return lines
    return [
        _end(idea.hook, "?"),
        f"Nói đơn giản thì: {make_check(f'giải thích ngắn về {t}')}",
        f"Ví dụ nè: {make_check(f'ví dụ đời thường về {t}')}",
    ]


def _end(text: str, mark: str) -> str:
    t = text.strip()
    return t if t[-1:] in ".?!…" else t + mark


def fallback_topic_scripts(
    idea: IdeaDraft, topic: str, persona: Persona, friend: str = ""
) -> list[ScriptVariant]:
    t = clean_topic(topic) or idea.pillar
    tags = hashtag(["VẹtBiếtHết", re.sub(r"\s+", "", t.title())[:30], "họcmỗingày"])
    out = []
    for v, title in enumerate(("Bản 1", "Bản 2")):
        # kết bằng một câu hỏi cụ thể về chủ đề (quy chế kịch bản)
        body = [*_topic_body(idea, topic, friend, v), f"Còn bạn, {t.lower()} thì bạn làm thế nào?"]
        lines = finalize_free(body, persona, friend)
        out.append(
            ScriptVariant(
                title=title,
                lines=lines,
                caption=f"{idea.hook} — {persona.mascot_name} kể bạn nghe 👇",
                hashtags=tags,
            )
        )
    return out


# ---------- Claude ----------


class TopicIdeaOut(BaseModel):
    pillar: str = Field(description="Một chủ đề trong danh sách được phép")
    hook: str = Field(description="Câu mở đầu đọc trong 3 giây, tối đa 14 từ")
    angle: str = Field(description="Góc tiếp cận, 1–2 câu")
    why: str = Field(description="Vì sao người xem sẽ xem hết / chia sẻ, 1 câu")
    templates: list[str] = Field(description="Chuỗi mẫu cảnh gợi ý, 3–6 mẫu")
    slots: list[str] = Field(description="Thông tin / số liệu người dùng phải kiểm tra")


class TopicIdeasOut(BaseModel):
    ideas: list[TopicIdeaOut]


def clean_topic_ideas(raw, pillars: list[str], persona: Persona) -> list[IdeaDraft]:
    allowed = {p.lower(): p for p in pillars}
    seen: set[str] = set()
    out = []
    for i in raw:
        pillar = allowed.get(i.pillar.strip().lower())
        if not pillar or pillar in seen:
            continue
        seen.add(pillar)
        templates = [t for t in i.templates if t in FREE_TEMPLATE_IDS][:6] or ["talk", "talk"]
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
    return out


def topic_system(persona: Persona, friend: str) -> str:
    cast = f" và bạn diễn “{friend}” (nhân vật hoạt hình tròn)" if friend else ""
    return (
        "Bạn là trưởng nhóm nội dung của một Fanpage Reels giải trí – kiến thức đời thường. "
        f"Người dẫn là linh vật {persona.mascot_name}{cast}.\n"
        f"{persona.describe()}\n\n{TOPIC_GUARDRAILS}"
    )


def claude_topic_ideas(ideator, topic: str, persona: Persona, pillars: list[str], friend: str):
    from reelaff.ideas.ideator import IdeationError

    prompt = (
        f"Chủ đề người dùng muốn nói: {clean_topic(topic) or '(tự chọn chủ đề đời thường)'}\n"
        f"Lên {len(pillars)} ý tưởng Reels 15–30 giây, mỗi ý một chủ đề kênh khác nhau trong: "
        f"{', '.join(pillars)}.\nMẫu cảnh được dùng: {', '.join(FREE_TEMPLATE_IDS)} "
        "(dialogue chỉ khi có bạn diễn)."
    )
    out = ideator._parse(topic_system(persona, friend), prompt, TopicIdeasOut, "medium")
    ideas = clean_topic_ideas(out.ideas, pillars, persona)
    if not ideas:
        raise IdeationError("AI không trả về ý tưởng hợp lệ")
    return ideas


def claude_topic_scripts(ideator, topic: str, persona: Persona, idea: IdeaDraft, friend: str):
    from reelaff.ideas.ideator import IdeationError, ScriptsOut

    talk = (
        f"Có thể viết dạng thoại tự nhiên, mỗi dòng bắt đầu bằng "
        f"“{persona.mascot_name}:” hoặc “{friend}:”."
        if friend
        else "Chỉ một người nói (linh vật)."
    )
    subject = clean_topic(topic) or idea.hook or idea.pillar
    prompt = (
        f"Tiêu đề / chủ đề video: “{subject}”. Chủ đề kênh: “{idea.pillar}”.\n"
        + (f"Hook gợi ý: {idea.hook}. " if idea.hook else "")
        + (f"Góc tiếp cận: {idea.angle}\n" if idea.angle else "\n")
        + "Từ tiêu đề trên, hãy viết 2 phương án kịch bản chi tiết, hấp dẫn và dễ hiểu "
        "(mỗi bản 25–40 giây, gồm 6–9 câu nói ngắn).\n"
        "Yêu cầu nội dung chi tiết: câu mở đầu thu hút bám sát tiêu đề; phần thân triển khai "
        "3–5 ý / mẹo / lý do cụ thể kèm ví dụ đời thường để người xem nắm được thông tin thật sự, "
        "không viết chung chung hay để trống.\n"
        f"{talk}\n"
        f"Chỉ dùng [{CHECK_LABEL}: ...] nếu bắt buộc nêu số liệu thống kê cụ thể chưa kiểm chứng. "
        "Kết bằng lời mời theo dõi kênh, không link, không nhắc bình luận.\n\n" + rules_short()
    )
    out = ideator._parse(topic_system(persona, friend), prompt, ScriptsOut, "medium")
    variants = [
        ScriptVariant(
            title=scrub(v.title)[:60] or f"Bản {i + 1}",
            lines=finalize_free(v.lines, persona, friend),
            caption=scrub(v.caption, persona.avoid_words)[:300],
            hashtags=hashtag(v.hashtags),
        )
        for i, v in enumerate(out.variants[:2])
    ]
    if not variants:
        raise IdeationError("AI không trả về kịch bản nào")
    return variants


__all__ = [
    "FREE_PILLARS",
    "claude_topic_ideas",
    "claude_topic_scripts",
    "fallback_topic_ideas",
    "fallback_topic_scripts",
]
