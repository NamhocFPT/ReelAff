"""Luật chung cho ý tưởng / kịch bản AI: chỗ điền trải nghiệm thật, không link, câu kết."""

import re

from reelaff.storyboard.split import strip_links

SLOT_LABEL = "ĐIỀN TRẢI NGHIỆM THẬT"
SLOT = re.compile(r"\[[^\[\]]+\]")
MAX_LINES = 8


def make_slot(question: str) -> str:
    return f"[{SLOT_LABEL}: {question.strip().rstrip('.')}]"


def find_slots(text: str) -> list[str]:
    return SLOT.findall(text or "")


def remove_slots(text: str) -> str:
    """Bỏ các chỗ trống (người dùng chọn không điền): xoá cả dòng chỉ còn chỗ trống."""
    out = []
    for line in (text or "").splitlines():
        cleaned = re.sub(r"\s{2,}", " ", SLOT.sub("", line)).strip(" ,;:-")
        if cleaned:
            out.append(cleaned)
    return "\n".join(out)


def scrub(text: str, avoid: tuple[str, ...] = ()) -> str:
    """Bỏ link và các từ kênh cấm dùng (rẻ nhất, cam kết...)."""
    text = strip_links(text)
    for w in avoid:
        if w:
            text = re.sub(re.escape(w), "", text, flags=re.IGNORECASE)
    return re.sub(r"\s{2,}", " ", text).strip()


_CTA = re.compile(r"bình luận", re.IGNORECASE)


def finalize_lines(lines, opening: str, closing: str, avoid: tuple[str, ...] = ()) -> list[str]:
    """Kịch bản cuối: câu mở đầu trước, câu quen thuộc của kênh ngay sau (quy chế kịch bản),
    kết bằng lời mời xem link ở bình luận đầu tiên."""
    from reelaff.ideas.script_rules import arrange

    body = [scrub(str(x), avoid) for x in lines]
    body = [x for x in body if x]
    body = [x for i, x in enumerate(body) if not (_CTA.search(x) and i)]  # bỏ CTA lẫn giữa bài
    body = arrange(body, opening)
    if len(body) > MAX_LINES - 1:  # cắt thân bài, giữ câu kết
        body = body[: MAX_LINES - 2] + body[-1:]
    body.append(closing if _CTA.search(closing or "") else "Link ở bình luận đầu tiên nha!")
    return body


def hashtag(tags) -> list[str]:
    out = []
    for t in tags or ():
        t = re.sub(r"[^\wÀ-ỹ]", "", str(t).strip().lstrip("#"))
        if t and f"#{t}" not in out:
            out.append(f"#{t}")
    return out[:5]
