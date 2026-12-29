"""Tự chọn phong cách theo nội dung: loại nội dung -> phong cách hình, người dẫn, hiệu ứng âm thanh.

Chạy bằng luật từ khoá (không tốn lượt AI). Kèm một dòng lý do để người dùng hiểu và đổi tay.
"""

from __future__ import annotations

import unicodedata
from dataclasses import dataclass

KINDS = {
    "review": "giới thiệu sản phẩm",
    "tips": "mẹo / hướng dẫn",
    "story": "kể chuyện / lịch sử",
    "facts": "sự thật / kiến thức",
    "comedy": "hài / đối thoại",
    "news": "tin tức",
}
LOOK_LABEL = {
    "color": "Màu",
    "whiteboard": "Người que bảng trắng",
    "mono": "Tối giản trắng đen",
    "paint": "Màu vẽ tay",
}


def _fold(text: str) -> str:
    s = unicodedata.normalize("NFD", text.lower().replace("đ", "d"))
    return "".join(ch for ch in s if unicodedata.category(ch) != "Mn")


# (loại, từ khoá đã bỏ dấu, trọng số)
_RULES: list[tuple[str, tuple[str, ...], float]] = [
    (
        "story",
        (
            "ngay xua",
            "lich su",
            "the ky",
            "nam truoc",
            "vua ",
            "hoang gia",
            "hoang de",
            "trieu dinh",
            "chuyen ke",
            "cau chuyen",
            "ngay ay",
            "bi an",
            "truyen thuyet",
            "co mot",
            "huyen thoai",
            "nhan vat",
            "xu tu",
            "chien tranh",
            "nghe la",
            "ngay do",
        ),
        1.0,
    ),
    (
        "facts",
        (
            "ban co biet",
            "su that",
            "khoa hoc",
            "nghien cuu",
            "vi sao",
            "tai sao",
            "phan tram",
            "%",
            "trieu",
            "ty ",
            "nguoi ta phat hien",
            "chuyen gia",
            "theo thong ke",
            "co the ban chua biet",
        ),
        0.8,
    ),
    (
        "tips",
        (
            "meo",
            "cach ",
            "huong dan",
            "buoc ",
            "thu nhat",
            "thu hai",
            "nen ",
            "dung ",
            "de ",
            "tiet kiem",
            "lam sao",
            "bi quyet",
            "luu y",
        ),
        0.6,
    ),
    (
        "comedy",
        ("haha", "hai huoc", "troll", "cuoi", "ba chu", "bo tay", "doi thoai", "khi ban", "pov"),
        0.9,
    ),
    ("news", ("tin moi", "vua cong bo", "hom nay", "chinh thuc", "cap nhat", "ban tin"), 0.9),
]


@dataclass(frozen=True)
class StylePick:
    kind: str
    look: str
    sfx: bool
    stickman: bool  # dùng người que làm người dẫn
    reason: str

    @property
    def label(self) -> str:
        return LOOK_LABEL[self.look]


def classify(text: str, has_product: bool) -> str:
    if has_product:
        return "review"
    t = f" {_fold(text)} "
    score = {k: 0.0 for k in KINDS}
    for kind, words, w in _RULES:
        score[kind] += sum(w for kw in words if kw in t)
    # hội thoại có 2 người nói ("A: ...", "B: ...") -> nghiêng về hài / đối thoại
    if t.count(":") >= 3:
        score["comedy"] += 1.0
    best = max(score, key=lambda k: score[k])
    return best if score[best] >= 1.0 else "tips"


_BY_KIND = {
    "review": ("color", False, False),
    "tips": ("color", True, False),
    "story": ("whiteboard", True, True),
    "facts": ("mono", True, True),
    "comedy": ("paint", True, False),
    "news": ("color", False, False),
}
_ALT = {"color": "paint", "whiteboard": "mono", "mono": "whiteboard", "paint": "color"}


def pick_style(text: str, has_product: bool, recent_looks: list[str] | None = None) -> StylePick:
    """Chọn phong cách; `recent_looks` (mới nhất trước) để không dùng một phong cách 3 lần liền."""
    kind = classify(text, has_product)
    look, sfx, stickman = _BY_KIND[kind]
    reason = f"vì nội dung {KINDS[kind]}"
    recent = recent_looks or []
    if not has_product and len(recent) >= 2 and recent[0] == recent[1] == look:
        look = _ALT[look]
        stickman = look in ("whiteboard", "mono")
        reason += f" (đổi sang {LOOK_LABEL[look].lower()} để không lặp 3 video liền)"
    return StylePick(kind=kind, look=look, sfx=sfx, stickman=stickman, reason=reason)
