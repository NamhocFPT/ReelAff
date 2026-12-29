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

# Tên phong cách HÌNH (không kèm người dẫn) — dòng lý do ghép với người dẫn thật đã lưu
LOOK_PLAIN = {
    "color": "Màu",
    "whiteboard": "Bảng trắng vẽ tay",
    "mono": "Tối giản trắng đen",
    "paint": "Màu vẽ tay",
}


def style_line(look: str, host_name: str, host_chosen: bool) -> str:
    """Dòng mô tả dựng TỪ GIÁ TRỊ ĐÃ LƯU, nên không bao giờ nói khác cảnh đang dùng."""
    who = f"người dẫn {host_name}" + (" (bạn chọn)" if host_chosen else "")
    return f"{LOOK_PLAIN.get(look, look)}, {who}"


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


MOODS = ("vui", "kể chuyện", "hồi hộp", "nhẹ nhàng")  # nhãn tâm trạng cho nhạc của bạn
PACING_LABEL = {
    "nhip_nhanh": "Nhịp nhanh",
    "review_chi_tiet": "Review chi tiết",
    "ke_chuyen": "Kể chuyện",
}
_PACING = {
    "review": "review_chi_tiet",
    "tips": "nhip_nhanh",
    "story": "ke_chuyen",
    "facts": "nhip_nhanh",
    "comedy": "nhip_nhanh",
    "news": "nhip_nhanh",
}
_MOODS = {  # thứ tự ưu tiên khi tìm nhạc trong Kho tài nguyên
    "review": ("vui", "nhẹ nhàng"),
    "tips": ("vui", "nhẹ nhàng"),
    "story": ("kể chuyện", "hồi hộp", "nhẹ nhàng"),
    "facts": ("hồi hộp", "kể chuyện"),
    "comedy": ("vui",),
    "news": ("nhẹ nhàng",),
}


@dataclass(frozen=True)
class StylePick:
    kind: str
    look: str
    sfx: bool
    stickman: bool  # dùng người que làm người dẫn
    reason: str
    pacing: str = "nhip_nhanh"
    moods: tuple[str, ...] = ()
    by_ai: bool = False

    @property
    def label(self) -> str:
        return LOOK_LABEL[self.look]


def classify(text: str, has_product: bool) -> str:
    return classify_scored(text, has_product)[0]


def classify_scored(text: str, has_product: bool) -> tuple[str, bool]:
    """(loại, chắc chắn?) — chắc khi điểm cao và bỏ xa loại đứng thứ hai."""
    if has_product:
        return "review", True
    t = f" {_fold(text)} "
    score = {k: 0.0 for k in KINDS}
    for kind, words, w in _RULES:
        score[kind] += sum(w for kw in words if kw in t)
    # hội thoại có 2 người nói ("A: ...", "B: ...") -> nghiêng về hài / đối thoại
    if t.count(":") >= 3:
        score["comedy"] += 1.0
    ranked = sorted(score, key=lambda k: score[k], reverse=True)
    best, second = ranked[0], ranked[1]
    sure = score[best] >= 1.5 and score[best] - score[second] >= 0.5
    return (best if score[best] >= 1.0 else "tips"), sure


_BY_KIND = {
    "review": ("color", False, False),
    "tips": ("color", True, False),
    "story": ("whiteboard", True, True),
    "facts": ("mono", True, True),
    "comedy": ("paint", True, False),
    "news": ("color", False, False),
}
_ALT = {"color": "paint", "whiteboard": "mono", "mono": "whiteboard", "paint": "color"}


def pick_style(
    text: str,
    has_product: bool,
    recent_looks: list[str] | None = None,
    ai_kind: str = "",
    topic: str = "",
) -> StylePick:
    """Chọn phong cách; `recent_looks` (mới nhất trước) để không dùng một phong cách 3 lần liền.
    `ai_kind`: loại AI ghi kèm lúc viết kịch bản, chỉ dùng khi từ khoá không chắc.
    `topic`: chủ đề rõ ràng thì ưu tiên chủ đề (kịch bản mẫu hay có chữ "mẹo", "thứ nhất"...)."""
    kind, sure = classify_scored(topic, has_product) if topic else ("", False)
    if not sure:
        kind, sure = classify_scored(f"{topic}\n{text}", has_product)
    by_ai = not sure and ai_kind in KINDS and ai_kind != kind
    if not sure and ai_kind in KINDS:
        kind = ai_kind
    look, sfx, stickman = _BY_KIND[kind]
    reason = f"vì nội dung {KINDS[kind]}" + (" (AI nhận ra)" if by_ai else "")
    recent = recent_looks or []
    if not has_product and len(recent) >= 2 and recent[0] == recent[1] == look:
        look = _ALT[look]
        stickman = look in ("whiteboard", "mono")
        reason += f" (đổi sang {LOOK_LABEL[look].lower()} để không lặp 3 video liền)"
    return StylePick(
        kind=kind,
        look=look,
        sfx=sfx,
        stickman=stickman,
        reason=reason,
        pacing=_PACING[kind],
        moods=_MOODS[kind],
        by_ai=by_ai,
    )


def music_has_mood(tags: list[str], mood: str) -> bool:
    m = _fold(mood)
    return any(_fold(t).strip() == m for t in tags)
