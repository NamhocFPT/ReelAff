"""Brand DNA của Fanpage: giọng văn, từ hay dùng, từ cấm, kiểu câu mở, kiểu kêu gọi, emoji, bảng
màu. Lưu thành từng phiên bản; bản đang dùng được đưa vào mọi prompt AI qua Persona.describe().

Phân tích bài cũ của chính bạn: có AI thì AI tóm DNA, không có AI thì đếm đơn giản (emoji, độ dài
câu, cụm từ lặp lại, hashtag). Kết quả luôn là bản nháp để bạn sửa rồi mới lưu.
"""

from __future__ import annotations

import re
from collections import Counter
from typing import Literal

from pydantic import BaseModel, Field, field_validator

HEX = re.compile(r"^#[0-9a-fA-F]{6}$")
EMOJI = re.compile(
    "[\U0001f300-\U0001faff\U00002600-\U000027bf\U0001f000-\U0001f2ff\U0001f900-\U0001f9ff]"
)
HASHTAG = re.compile(r"#[\wÀ-ỹ]+", re.UNICODE)
URL = re.compile(r"https?://\S+|www\.\S+", re.I)


def _clean_list(v: list[str], limit: int, max_len: int) -> list[str]:
    out: list[str] = []
    for x in v:
        x = URL.sub("", str(x)).strip().strip(",.;").strip()
        if x and len(x) <= max_len and x.lower() not in [o.lower() for o in out]:
            out.append(x)
    return out[:limit]


class BrandDna(BaseModel):
    tone_words: list[str] = Field(default_factory=list)
    vocabulary: list[str] = Field(default_factory=list)
    banned: list[str] = Field(default_factory=list)
    hook_styles: list[str] = Field(default_factory=list)
    cta_styles: list[str] = Field(default_factory=list)
    emoji: Literal["none", "light", "heavy"] = "light"
    sentence_length: Literal["short", "medium", "long"] = "short"
    palette: list[str] = Field(default_factory=list)
    notes: str = Field(default="", max_length=400)

    @field_validator("tone_words")
    @classmethod
    def _tone(cls, v: list[str]) -> list[str]:
        return _clean_list(v, 8, 30)

    @field_validator("vocabulary")
    @classmethod
    def _vocab(cls, v: list[str]) -> list[str]:
        return _clean_list(v, 20, 40)

    @field_validator("banned")
    @classmethod
    def _banned(cls, v: list[str]) -> list[str]:
        return _clean_list(v, 30, 40)

    @field_validator("hook_styles", "cta_styles")
    @classmethod
    def _styles(cls, v: list[str]) -> list[str]:
        out = _clean_list(v, 6, 120)
        return [s for s in out if "http" not in s.lower()]

    @field_validator("palette")
    @classmethod
    def _palette(cls, v: list[str]) -> list[str]:
        out = [c.strip().upper() for c in v if HEX.match(c.strip())]
        return list(dict.fromkeys(out))[:6]

    @field_validator("notes")
    @classmethod
    def _notes(cls, v: str) -> str:
        return URL.sub("", v).strip()


EMOJI_LABEL = {
    "none": "không dùng emoji",
    "light": "ít emoji (0–2 mỗi bài)",
    "heavy": "nhiều emoji",
}
LENGTH_LABEL = {"short": "câu rất ngắn", "medium": "câu vừa", "long": "câu dài, kể chi tiết"}


def describe_dna(dna: BrandDna | None) -> str:
    """Đoạn đưa vào prompt. Trống khi chưa có DNA."""
    if dna is None:
        return ""
    lines = ["Brand DNA của Fanpage (bắt buộc theo):"]
    if dna.tone_words:
        lines.append(f"- Tính cách giọng văn: {', '.join(dna.tone_words)}")
    lines.append(f"- Nhịp câu: {LENGTH_LABEL[dna.sentence_length]}; {EMOJI_LABEL[dna.emoji]}")
    if dna.vocabulary:
        lines.append(f"- Từ/cụm từ quen thuộc nên dùng tự nhiên: {', '.join(dna.vocabulary)}")
    if dna.hook_styles:
        lines.append(f"- Kiểu câu mở hay dùng: {' | '.join(dna.hook_styles)}")
    if dna.cta_styles:
        lines.append(f"- Kiểu kêu gọi hay dùng: {' | '.join(dna.cta_styles)}")
    if dna.banned:
        lines.append(f"- Tuyệt đối không dùng: {', '.join(dna.banned)}")
    if dna.notes:
        lines.append(f"- Ghi chú: {dna.notes}")
    return "\n".join(lines)


def parse_dna(raw: str | None) -> BrandDna | None:
    if not raw:
        return None
    try:
        return BrandDna.model_validate_json(raw)
    except ValueError:
        return None


# ------------------------------------------------------------------ phân tích không cần AI

_STOP = set(
    "và là của có cho với này đó thì mà nha nhé không được một những các cái này khi để "
    "đã đang sẽ rồi lại cũng rất quá nữa ra vào lên xuống trong ngoài bạn mình tôi".split()
)
SENT = re.compile(r"[.!?\n]+")


def split_posts(text: str) -> list[str]:
    parts = [p.strip() for p in re.split(r"\n\s*\n|^-{3,}$", text, flags=re.M)]
    return [URL.sub("", p).strip() for p in parts if len(p.strip()) >= 15][:40]


def heuristic_dna(text: str) -> tuple[BrandDna, dict]:
    """Đếm đơn giản trên bài của bạn. Trả về (DNA nháp, số liệu đã đếm)."""
    posts = split_posts(text)
    body = "\n".join(posts)
    sents = [s.strip() for s in SENT.split(body) if len(s.strip()) > 2]
    words_per = [len(s.split()) for s in sents] or [0]
    avg = sum(words_per) / len(words_per)
    emojis = EMOJI.findall(body)
    per_post = len(emojis) / max(1, len(posts))
    tags = Counter(t.lower() for t in HASHTAG.findall(body))
    tokens = [w.lower() for w in re.findall(r"[\wÀ-ỹ]+", HASHTAG.sub("", body), re.UNICODE)]
    bigrams = Counter(
        f"{a} {b}"
        for a, b in zip(tokens, tokens[1:], strict=False)
        if a not in _STOP and b not in _STOP and not a.isdigit() and not b.isdigit()
    )
    vocab = [g for g, n in bigrams.most_common(12) if n >= 2][:8]
    vocab += [t for t, n in tags.most_common(4) if n >= 2]
    firsts = [SENT.split(p)[0].strip() for p in posts if p]
    questions = sum(1 for f in firsts if "?" in f or f.lower().startswith(("bạn có", "có ai")))
    hooks = []
    if posts and questions / len(posts) >= 0.3:
        hooks.append("Mở bằng câu hỏi trực tiếp với người xem")
    if any(re.match(r"^\d", f) for f in firsts):
        hooks.append("Mở bằng con số / danh sách (vd “3 mẹo…”)")
    ctas = []
    low = body.lower()
    if "bình luận" in low:
        ctas.append("Mời xem link / hỏi thêm ở bình luận")
    if "lưu lại" in low or "lưu bài" in low:
        ctas.append("Nhắc lưu lại bài")
    if "chia sẻ" in low or "share" in low:
        ctas.append("Rủ chia sẻ cho bạn bè")
    dna = BrandDna(
        vocabulary=vocab,
        hook_styles=hooks,
        cta_styles=ctas,
        emoji="none" if per_post < 0.3 else "light" if per_post <= 3 else "heavy",
        sentence_length="short" if avg <= 12 else "medium" if avg <= 22 else "long",
    )
    stats = {
        "posts": len(posts),
        "sentences": len(sents),
        "avg_words_per_sentence": round(avg, 1),
        "emoji_per_post": round(per_post, 1),
        "top_hashtags": [t for t, _ in tags.most_common(5)],
    }
    return dna, stats
