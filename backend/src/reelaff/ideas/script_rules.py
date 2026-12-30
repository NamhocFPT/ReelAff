"""Quy chế kịch bản: luật đưa vào MỌI prompt viết kịch bản + kiểm tra bằng code (miễn phí).

Dùng chung cho: sản phẩm, ý tưởng, nội dung tự viết, Xoay mới, xu hướng, hàng loạt, Lái tự động,
viết lại một cảnh và các mẫu không cần khoá AI.

Code kiểm được: câu mở đầu (độ dài, chào hỏi / tự giới thiệu, chi tiết cụ thể, khẳng định có trong
nội dung), cảnh trả lời câu hỏi mở đầu nằm ở nửa sau (khi AI khai báo, câu trích phải có thật trong
cảnh đó), kết theo định dạng (tập có phần sau / tập cuối / video lẻ), câu câu tương tác / câu nhử
xem / sáo rỗng, con số không có trong nguồn, giật gân về cái chết.

Code KHÔNG đánh giá được: câu mở đầu có thật sự gây tò mò / là chi tiết "đắt" nhất không, nhịp kể
có hấp dẫn không, câu trả lời có thoả mãn không, giọng văn có tự nhiên không, sự thật ngoài con số
và tên riêng có đúng không. Những phần đó vẫn cần người xem lại.
"""

from __future__ import annotations

import re
import unicodedata
from dataclasses import asdict, dataclass, field
from typing import Literal

from pydantic import BaseModel, Field

Format = Literal["standalone", "episode", "final"]
NextPart = Literal["auto", "yes", "no"]
HOOK_TYPES = ("question", "shock_fact", "conflict", "mystery", "number", "contrast", "story_open")
HOOK_LABEL = {
    "question": "câu hỏi",
    "shock_fact": "sự thật bất ngờ",
    "conflict": "xung đột",
    "mystery": "bí ẩn",
    "number": "con số",
    "contrast": "đối lập",
    "story_open": "mở giữa câu chuyện",
}
PART_LABEL = {
    "hook": "Mở đầu",
    "payoff": "Trả lời câu hỏi mở đầu",
    "middle": "Thân bài",
    "ending": "Kết",
    "banned": "Câu bị cấm",
    "facts": "Sự thật",
    "topic": "Đúng chủ đề",
}
GATE_PARTS = ("hook", "payoff", "ending", "banned", "facts", "topic")
SPEECH_RATE = 4.5  # âm tiết / giây (giọng VieNeu, ước lượng khi chưa có audio)
HOOK_MAX_S = 4.0  # "khoảng 3 giây" + chút dư (ước tính theo số âm tiết)
LINE_MAX_S = 10.0


# ---------- Khai báo của AI (cùng một lần gọi, structured output) ----------


class HookOption(BaseModel):
    type: Literal[
        "question", "shock_fact", "conflict", "mystery", "number", "contrast", "story_open"
    ] = Field(description="Kiểu câu mở đầu")
    text: str = Field(description="Câu mở đầu, đọc trong ~3 giây (tối đa 14 từ)")
    promise: str = Field(description="Câu hỏi mà câu mở đầu mở ra trong đầu người xem")
    payoff_scene: int = Field(description="Số thứ tự cảnh (đếm từ 1) trả lời câu hỏi đó")
    payoff_quote: str = Field(description="Trích nguyên văn một đoạn của cảnh trả lời")


class Beat(BaseModel):
    scene: int = Field(description="Số thứ tự cảnh, đếm từ 1")
    type: Literal["hook", "setup", "new_info", "twist", "peak", "payoff", "ending"]
    new_info: str = Field(description="Thông tin MỚI cảnh này đưa ra (không lặp cảnh trước)")
    tension: int = Field(description="Độ căng 1–5", ge=1, le=5)


class EndingOut(BaseModel):
    type: Literal["next_episode", "final", "standalone"]
    line: str = Field(description="Trích nguyên văn câu kết")


class NextPartOut(BaseModel):
    title: str = Field(description="Tên phần sau")
    outline: str = Field(description="Dàn ý phần sau: sự kiện / câu hỏi còn bỏ ngỏ, 1–3 câu")


class ScriptPlan(BaseModel):
    hooks: list[HookOption] = Field(description="Đúng 3 phương án câu mở đầu, khác kiểu nhau")
    chosen: int = Field(default=0, description="Chỉ số (từ 0) phương án đã dùng làm cảnh 1")
    beats: list[Beat] = Field(description="Một nhịp cho mỗi cảnh, theo thứ tự")
    ending: EndingOut
    next_part: NextPartOut | None = Field(
        default=None, description="Chỉ khi còn đủ tư liệu cho phần sau (hoặc được yêu cầu)"
    )


# ---------- Luật cho AI ----------

PROMPT_RULES = """QUY CHẾ KỊCH BẢN (bắt buộc):
1. MỞ ĐẦU (cảnh 1) đọc trong ~3 giây (tối đa 14 từ), nêu NGAY chi tiết cụ thể, lạ nhất của nội dung
   chính. Không chào hỏi, không tự giới thiệu, không "hôm nay mình sẽ…" trước câu mở đầu.
   Tốt: "Năm 1975, chiếc xe tăng đầu tiên lại không húc đổ cổng chính."
   Dở: "Xin chào các bạn, hôm nay mình kể một chuyện lịch sử thú vị."
2. Câu mở đầu mở ra một câu hỏi; câu trả lời nằm ở nửa sau video (không trả lời ngay). Mọi điều câu
   mở đầu nói phải có trong nội dung.
3. Thân bài: cứ 8–10 giây có một thông tin mới; hai cảnh liền nhau không cùng một ý; độ căng
   tăng dần tới đỉnh; không câu độn ("nói chung là", "như đã nói").
4. KẾT theo định dạng:
   - Tập có phần sau: trả lời câu hỏi của tập này, rồi dừng ở một sự kiện / câu hỏi CỤ THỂ lấy
     từ dàn ý phần sau. Chỉ "đón xem phần sau" là KHÔNG đạt.
     Tốt: "Nhưng chiếc xe 390 đã ở đâu khi lá cờ được cắm lên?"  Dở: "Hẹn gặp lại ở phần sau nhé!"
   - Tập cuối: khép lại câu chuyện.
   - Video lẻ: trả lời đầy đủ, rồi kết bằng một câu hỏi cụ thể hoặc chi tiết gợi tò mò về chủ đề;
     không hứa phần sau không có.
5. CẤM: xin like / chia sẻ / tag / "bình luận chữ X" (câu tương tác của Meta); câu nhử xem ("xem đến
   cuối", "bạn sẽ không tin"), thổi phồng hay che giấu nội dung; câu sáo rỗng ("trong thế giới hiện
   đại", "hãy cùng mình tìm hiểu", "bạn có bao giờ tự hỏi"). "Link ở bình luận" và dòng công
   khai tiếp thị liên kết vẫn được dùng.
6. Lịch sử, kiến thức, sản phẩm: độ căng chỉ từ sự thật có trong nguồn; không bịa con số, tên, sự
   kiện; không giật gân về cái chết.
7. Khai báo trong "plan": 3 phương án mở đầu (kiểu, câu hỏi mở ra, cảnh trả lời + trích nguyên văn),
   một nhịp cho mỗi cảnh (kiểu, thông tin mới, độ căng 1–5), kiểu kết + trích nguyên văn câu kết."""


def format_note(fmt: Format, next_outline: str = "", next_part: NextPart = "no") -> str:
    """Dòng nói rõ định dạng kết cho prompt."""
    if fmt == "episode":
        return (
            "ĐỊNH DẠNG: tập có phần sau. Dàn ý phần sau: "
            f"{next_outline or '(tự đề xuất trong next_part)'}"
        )
    if fmt == "final":
        return "ĐỊNH DẠNG: tập cuối, khép lại câu chuyện."
    if next_part == "yes":
        return (
            "ĐỊNH DẠNG: video này có phần sau. Giữ lại một phần tư liệu cho phần sau, điền "
            "next_part (tên + dàn ý), câu kết dẫn vào sự kiện / câu hỏi cụ thể của phần sau."
        )
    if next_part == "auto":
        return (
            "ĐỊNH DẠNG: tự quyết. Nếu tư liệu còn đủ cho một phần sau thì giữ lại, điền "
            "next_part và "
            "kết dẫn vào phần sau; nếu không thì làm video lẻ (next_part để trống)."
        )
    return "ĐỊNH DẠNG: video lẻ (không có phần sau)."


def rules_for(fmt: Format = "standalone", next_outline: str = "", next_part: NextPart = "no"):
    return f"{PROMPT_RULES}\n{format_note(fmt, next_outline, next_part)}"


def rules_short() -> str:
    """Bản rút gọn cho các lời gọi không trả khai báo (phương án kịch bản của ý tưởng)."""
    return (
        "QUY CHẾ KỊCH BẢN: câu đầu là câu mở đầu đọc trong ~3 giây, nêu chi tiết cụ thể nhất, "
        "không chào / tự giới thiệu / “hôm nay mình sẽ” trước nó; mỗi câu một ý mới, không lặp; "
        "lời hứa ở câu mở đầu phải được trả lời ở nửa sau; kết bằng một câu hỏi cụ thể về chủ đề "
        "hoặc chi tiết gợi tò mò (không hứa phần sau không có). Cấm: xin like / share / tag / "
        "“bình luận chữ…”, giật tít, nhử xem, câu sáo rỗng, bịa số liệu, giật gân về cái chết."
    )


# ---------- Tiện ích chữ ----------


def fold(text: str) -> str:
    s = unicodedata.normalize("NFD", (text or "").lower().replace("đ", "d"))
    return "".join(ch for ch in s if unicodedata.category(ch) != "Mn")


_WORD = re.compile(r"[^\W_]+", re.UNICODE)
_STOP = set(
    fold(
        "và là của có không được một những các cho với này đó thì mà như để từ trong ra vào lên "
        "xuống rồi cũng đã đang sẽ rất lại nữa nhưng nên vì khi nào gì ai bạn mình tôi chúng ta "
        "họ nó ông bà anh chị em người cái chiếc con việc điều thế sao vậy đây kia nhé nha nè ạ "
        "à ơi hết cả mọi năm ngày lúc sau trước hơn nhất thật biết xem làm đi nói chuyện"
    ).split()
)


_GENERIC = set(
    fold(
        "thú vị hay đặc biệt bất ngờ nghe kể câu điều chút ít ai mới lạ cực siêu quá tốt xấu "
        "nhiều ít luôn đều bao giờ thứ cách"
    ).split()
)


def words(text: str) -> list[str]:
    return _WORD.findall(text or "")


def content_words(text: str) -> set[str]:
    return {w for w in (fold(x) for x in words(text)) if len(w) > 1 and w not in _STOP}


def seconds(text: str) -> float:
    return len(words(text)) / SPEECH_RATE


_NUM = re.compile(r"\d+(?:[.,]\d+)*")


def numbers(text: str) -> set[str]:
    return {re.sub(r"[.,]", "", n) for n in _NUM.findall(text or "")}


def proper_nouns(text: str) -> set[str]:
    """Từ viết hoa không đứng đầu câu (tên riêng)."""
    out = set()
    for sent in re.split(r"(?<=[.!?…])\s+|[\n:—–]", text or ""):
        ws = words(sent)
        for w in ws[1:]:
            if w[:1].isupper() and not w.isupper() or (len(w) > 1 and w.isupper()):
                out.add(fold(w))
    return out


# ---------- Mẫu câu ----------

_GREETING = re.compile(
    r"^\s*(xin chao|chao (cac|ca|moi)|chao mung|hello|\bhi\b|alo|minh la|toi la|em la|"
    r"hom nay (minh|toi|chung ta|chung minh|em|ta)\b|trong video (nay|hom nay)|"
    r"video (nay|hom nay)|cac ban oi|ca nha oi)"
)
_SELF_INTRO = re.compile(r"^\s*[^.!?]{0,24}\b(day|ne|day roi|toi day|den roi)\s*[!.,]")
_BAIT = re.compile(
    r"(hay |nho |dung quen |bam |nhan |tha )?(like|tha tim|nhan thich|bam thich)\b|"
    r"\b(share|chia se) (video|bai|clip|ngay|cho (ban|nguoi))|"
    r"\b(tag|gan the) (ban|nguoi|ngay|1|mot|ai)|"
    r"\b(binh luan|comment|cmt|go) (chu|so|tu)\b|\b(binh luan|comment) [\"“'‘]|"
    r"\bbinh chon\b"
)
_WATCHBAIT = re.compile(
    r"xem (den|het|toi) (cuoi|het)|den cuoi video|xem het video|ban se khong tin|"
    r"khong the tin noi|cuc soc|soc nang|dieu thu \w+ se khien|99% (nguoi|moi nguoi)|"
    r"bi mat (ma )?khong ai (noi|biet)|khong ai noi cho ban"
)
_CLICHE = re.compile(
    r"trong the gioi hien dai|ngay nay khi ma|hay cung (minh|toi|chung ta|vet) (tim hieu|kham pha)|"
    r"ban co bao gio tu hoi|chac han ai cung|dung bo lo|khong phai ai cung biet"
)
_FILLER = re.compile(r"\b(noi chung la|nhu da noi|nhu minh da noi|thi la|kieu nhu la|vay thoi)\b")
_TEASER = re.compile(
    r"(don xem|hen gap|cho xem|xem tiep|theo doi|nho xem|cung xem)[^.!?]{0,30}"
    r"(phan|tap|ky) (sau|toi|tiep|2|hai|ke)|(phan|tap) (sau|tiep theo|toi) (se|nhe|nha)"
)
_NEXT_MENTION = re.compile(r"\b(phan|tap|ky) (sau|tiep|toi|2|hai|ke)\b")
_GENERIC_Q = re.compile(
    r"^(con )?(ban|cac ban|moi nguoi) (thay|nghi) (sao|the nao)|^ban co biet khong|"
    r"^con ban thi sao|^ban da biet chua"
)
_CTA_TAIL = re.compile(
    r"link|binh luan dau|gio hang|theo doi|follow|tiep thi lien ket|hoa hong|xem them nha|"
    r"xem them nhe"
)
_SENSATIONAL = re.compile(
    r"kinh hoang|run ron|mau me|chet tham|tham khoc nhat|ghe ron|khiep so|chet chong"
)
_PROMISE = re.compile(r"\?|vi sao|tai sao|ly do|bi mat|su that|ai ngo|hoa ra|thuc ra|bi an")


# ---------- Kết quả ----------


@dataclass
class Problem:
    part: str
    reason: str
    index: int | None = None  # cảnh (đếm từ 0)
    line: str = ""
    gate: bool = True


@dataclass
class Verdict:
    ok: bool
    problems: list[Problem] = field(default_factory=list)
    warnings: list[Problem] = field(default_factory=list)
    hook_type: str = ""
    fmt: str = "standalone"
    with_plan: bool = False

    def out(self) -> dict:
        return {
            "ok": self.ok,
            "label": "Đạt quy chế" if self.ok else "Chưa đạt quy chế",
            "problems": [asdict(p) | {"part_label": PART_LABEL[p.part]} for p in self.problems],
            "warnings": [asdict(p) | {"part_label": PART_LABEL[p.part]} for p in self.warnings],
            "hook_type": self.hook_type,
            "fmt": self.fmt,
            "with_plan": self.with_plan,
        }

    def summary(self) -> str:
        return "; ".join(
            f"{PART_LABEL[p.part]}"
            + (f" (cảnh {p.index + 1})" if p.index is not None else "")
            + f": {p.reason}"
            for p in self.problems
        )


def is_tail(line: str) -> bool:
    """Câu đuôi được phép sau câu kết (link ở bình luận, công khai, mời theo dõi trang)."""
    if line.rstrip().endswith("?"):  # câu hỏi cho người xem là câu kết, không phải câu đuôi
        return False
    f = fold(line)
    return bool(_CTA_TAIL.search(f)) and len(words(line)) <= 16


def ending_index(lines: list[str]) -> int | None:
    for i in range(len(lines) - 1, -1, -1):
        if lines[i].strip() and not is_tail(lines[i]):
            return i
    return None


def _norm(text: str) -> str:
    return " ".join(fold(w) for w in words(text))


def strip_greeting(text: str, names: tuple[str, ...] = ()) -> str:
    """Bỏ phần chào / tự xưng ở đầu câu ("Que đây! Lịch sử…" → "Lịch sử…")."""
    out = text.strip()
    for _ in range(2):
        m = re.match(r"^\s*([^.!?]{0,40}?)([.!?…]+)\s+", out)
        if not m:
            break
        head = m.group(1)
        f = fold(head)
        named = any(fold(n) and fold(n) in f for n in names)
        if (
            _GREETING.search(f + " ")
            or (named and len(words(head)) <= 5)
            or (_SELF_INTRO.match(f + "!") and len(words(head)) <= 4)
        ):
            out = out[m.end() :].strip()
            continue
        break
    return out[:1].upper() + out[1:] if out else out


def arrange(lines: list[str], opening: str = "") -> list[str]:
    """Câu mở đầu luôn đứng đầu; câu quen thuộc của kênh (nếu có) đặt NGAY SAU câu mở đầu."""
    body = [x for x in lines if x and x.strip()]
    if not opening:
        return body
    low = opening.lower().strip()
    body = [x for x in body if x.lower().strip() != low]
    if not body:
        return [opening]
    return [body[0], opening, *body[1:]]


# ---------- Kiểm tra ----------


def check(
    lines: list[str],
    *,
    plan: ScriptPlan | dict | None = None,
    fmt: Format = "standalone",
    next_outline: str = "",
    topic: str = "",
    source: str = "",
    names: tuple[str, ...] = (),
    greetings: tuple[str, ...] = (),
    serious: bool = False,
    durations: list[float] | None = None,
    recent_hook_types: tuple[str, ...] = (),
) -> Verdict:
    """Kiểm kịch bản theo quy chế. `source` = dữ liệu thật (mô tả sản phẩm, lời video mẫu, ghi chú):
    có nguồn thì con số / tên riêng trong câu mở đầu phải có trong nguồn hoặc nội dung."""
    if isinstance(plan, dict):
        try:
            plan = ScriptPlan(**plan)
        except Exception:  # noqa: BLE001 — khai báo hỏng = như không có
            plan = None
    lines = [str(x).strip() for x in lines if str(x or "").strip()]
    v = Verdict(ok=True, fmt=fmt, with_plan=plan is not None)
    if not lines:
        v.problems.append(Problem("hook", "Kịch bản trống"))
        v.ok = False
        return v
    n = len(lines)
    end_i = ending_index(lines)

    def fail(part, reason, i=None, gate=True):
        p = Problem(part, reason, i, lines[i] if i is not None and 0 <= i < n else "", gate)
        (v.problems if gate else v.warnings).append(p)

    # --- câu bị cấm (mọi câu) ---
    for i, line in enumerate(lines):
        f = fold(line)
        if _BAIT.search(f):
            fail(
                "banned", "Câu xin like / chia sẻ / tag / bình luận theo mẫu (Meta hạ phân phối)", i
            )
        if _WATCHBAIT.search(f):
            fail("banned", "Câu nhử xem / thổi phồng nội dung", i)
        if _CLICHE.search(f):
            fail("banned", "Câu sáo rỗng", i)
        if serious and _SENSATIONAL.search(f):
            fail("facts", "Giật gân về cái chết / thảm hoạ", i)

    # --- mở đầu ---
    hook = lines[0]
    hf = fold(hook)
    greet_words = tuple(fold(g) for g in greetings if g)
    named_intro = any(
        fold(nm) and hf.startswith(fold(nm)) and _SELF_INTRO.match(hf + "!") for nm in names
    )
    if (
        _GREETING.search(hf + " ")
        or named_intro
        or any(g and hf.startswith(g[: max(6, len(g) - 2)]) for g in greet_words)
    ):
        fail("hook", "Mở đầu bằng lời chào / tự giới thiệu; đưa chi tiết chính lên trước", 0)
    # câu mở đầu = câu đầu tiên của cảnh 1 (cảnh 1 có thể nói tiếp sau đó)
    first = re.split(r"(?<=[.?!…])\s+", hook.strip(), maxsplit=1)[0]
    if durations and durations[0]:
        dur = durations[0] * len(words(first)) / max(1, len(words(hook)))
    else:
        dur = seconds(first)
    if dur > HOOK_MAX_S:
        how = "đo từ giọng đọc" if durations else "ước tính"
        fail("hook", f"Câu mở đầu dài ~{dur:.1f} giây ({how}); cần đọc trong ~3 giây", 0)
    rest_words = content_words(" ".join(lines[1:]) + " " + topic + " " + source)
    shared = (content_words(hook) - _GENERIC) & rest_words
    concrete = bool(numbers(hook)) or bool(proper_nouns(hook)) or len(shared) >= 2
    if not concrete:
        fail("hook", "Câu mở đầu chung chung, chưa nêu chi tiết cụ thể của nội dung", 0)
    if source:  # có nguồn thật: số và tên riêng ở câu mở đầu phải có trong nguồn / nội dung
        ref_numbers = numbers(" ".join(lines[1:]) + " " + source + " " + topic)
        missing = [x for x in numbers(hook) if x not in ref_numbers]
        if missing:
            fail(
                "hook", f"Câu mở đầu nói số {', '.join(missing)} nhưng nội dung / nguồn không có", 0
            )
        ref_names = proper_nouns(f"{' '.join(lines[1:])} {source} {topic}") | content_words(
            f"{' '.join(lines[1:])} {source} {topic}"
        )
        made_up = [x for x in proper_nouns(hook) if x not in ref_names]
        if made_up and not missing:
            fail("hook", f"Câu mở đầu nêu “{made_up[0]}” nhưng nội dung / nguồn không có", 0)

    # --- khai báo của AI ---
    if plan is not None and plan.hooks:
        chosen = plan.hooks[min(max(plan.chosen, 0), len(plan.hooks) - 1)]
        v.hook_type = chosen.type
        k = chosen.payoff_scene - 1
        if not 0 <= k < n:
            fail("payoff", f"AI khai cảnh trả lời là {chosen.payoff_scene}, video không có cảnh đó")
        else:
            if _norm(chosen.payoff_quote) and _norm(chosen.payoff_quote) not in _norm(lines[k]):
                fail("payoff", "Câu trích của cảnh trả lời không có trong cảnh đó", k)
            if n >= 4 and k < n // 2:
                fail("payoff", "Câu trả lời đến quá sớm (nửa đầu video)", k)
        if recent_hook_types and chosen.type == recent_hook_types[0]:
            fail(
                "hook",
                f"Cùng kiểu mở đầu ({HOOK_LABEL[chosen.type]}) với video trước; nên đổi kiểu",
                0,
                gate=False,
            )
        if plan.ending and _norm(plan.ending.line):
            tail_txt = _norm(" ".join(lines[-3:]))
            if _norm(plan.ending.line) not in tail_txt:
                fail("ending", "Câu kết AI khai báo không có ở cuối kịch bản", end_i)
        tensions = [b.tension for b in plan.beats]
        if len(tensions) >= 4 and tensions.index(max(tensions)) < len(tensions) // 2:
            fail("middle", "Độ căng đạt đỉnh ở nửa đầu, nửa sau chùng xuống", gate=False)
        seen: set[str] = set()
        for b in plan.beats:
            key = _norm(b.new_info)
            if b.type not in ("hook", "ending") and (not key or key in seen):
                fail("middle", "Cảnh không có thông tin mới", b.scene - 1, gate=False)
            seen.add(key)
    else:
        v.hook_type = guess_hook_type(hook)
        if recent_hook_types and v.hook_type == recent_hook_types[0]:
            fail(
                "hook",
                f"Cùng kiểu mở đầu ({HOOK_LABEL[v.hook_type]}) với video trước; nên đổi kiểu",
                0,
                gate=False,
            )
        if _PROMISE.search(hf) and n >= 4:
            hook_words = content_words(hook)
            later = [i for i in range(n // 2, n) if content_words(lines[i]) & hook_words]
            if hook_words and not later:
                fail("payoff", "Câu hỏi mở đầu chưa được trả lời ở nửa sau", 0)

    # --- thân bài ---
    for i in range(1, n):
        a, b = content_words(lines[i - 1]), content_words(lines[i])
        if a and b and len(a & b) / len(a | b) >= 0.6:
            fail("middle", "Hai cảnh liền nhau cùng một ý", i, gate=False)
        if _FILLER.search(fold(lines[i])):
            fail("middle", "Câu độn", i, gate=False)
        d = durations[i] if durations and i < len(durations) else seconds(lines[i])
        if d > LINE_MAX_S:
            fail(
                "middle",
                f"Cảnh dài ~{d:.0f} giây chỉ một ý; tách hoặc thêm thông tin mới",
                i,
                False,
            )

    # --- kết ---
    if end_i is None or end_i == 0:
        fail("ending", "Thiếu câu kết sau phần nội dung")
    else:
        last = lines[end_i]
        lf = fold(last)
        if fmt == "episode":
            nxt = content_words(next_outline)
            if not next_outline.strip():
                fail("ending", "Tập có phần sau nhưng chưa có dàn ý phần sau", end_i)
            elif _TEASER.search(lf) and not (content_words(last) & nxt):
                fail("ending", "Chỉ hẹn “phần sau”, chưa nêu sự kiện / câu hỏi cụ thể", end_i)
            elif not (content_words(last) & nxt):
                fail("ending", "Câu kết chưa dẫn vào sự kiện / câu hỏi của phần sau", end_i)
        else:
            mention = any(
                _NEXT_MENTION.search(fold(x)) or _TEASER.search(fold(x)) for x in lines[end_i:]
            )
            if mention:
                what = "Tập cuối" if fmt == "final" else "Video lẻ"
                fail("ending", f"{what} nhưng câu kết hứa phần sau", end_i)
            elif fmt == "standalone":
                before = " ".join(lines[:end_i])
                own = content_words(last) & content_words(f"{before} {topic}")
                question = "?" in last
                generic = bool(_GENERIC_Q.search(lf)) and len(content_words(last)) <= 2
                intriguing = bool(numbers(last) or proper_nouns(last)) and own
                if generic or not ((question and own) or intriguing or (own and len(own) >= 2)):
                    fail(
                        "ending",
                        "Kết chưa đủ mở: thêm một câu hỏi cụ thể hoặc chi tiết gợi tò mò về chủ đề",
                        end_i,
                    )
    # --- đúng chủ đề: từ chính của kịch bản phải gặp từ chính của chủ đề / nguồn ---
    drift = topic_drift(lines, topic, source, names)
    if drift:
        fail("topic", drift[1], drift[0])
    v.ok = not any(p.gate and p.part in GATE_PARTS for p in v.problems)
    return v


# Lạc chủ đề: so âm tiết GIỮ DẤU. Bỏ dấu thì "hại" = "hai", "dân" = "dần", "cười" = "cuối",
# "thi" = "thì": trùng giả làm kịch bản lạc đề vẫn qua, còn chủ đề "ôn thi" thì mất chữ "thi".
DRIFT_RATIO = 0.1  # dưới 10% từ chính của kịch bản có trong chủ đề / nguồn
DRIFT_MIN_HITS = 4  # và ít hơn 4 từ chung
DRIFT_SOURCE_WORDS = 15  # nguồn đủ dài để so (lời video mẫu, mô tả sản phẩm)
_DRIFT_STOP = set(
    (
        "và là của có không được một những các cho với này đó thì mà như để từ trong ra vào lên "
        "xuống rồi cũng đã đang sẽ rất lại nữa nhưng nên vì khi nào gì ai bạn mình tôi chúng ta "
        "họ nó ông bà anh chị em người cái chiếc con việc điều thế sao vậy đây kia nhé nha nè ạ "
        "à ơi hết cả mọi năm ngày lúc sau trước hơn nhất thật biết xem làm đi nói chuyện bằng "
        "thứ hai ba bốn năm cuối cùng đầu tiên mỗi nhiều ít quá lắm hay hoặc nếu thì là theo dõi "
        "thêm nhỏ lớn mới cũ khác giờ còn chỉ đều luôn vẫn đó ấy kìa thôi nhỉ chứ "
        "thú vị đặc biệt bất ngờ nghe kể câu chút lạ cực siêu tốt xấu bao cách"
    ).split()
)


def _syllables(text: str) -> list[str]:
    t = unicodedata.normalize("NFC", (text or "").lower())
    return [w for w in words(t) if len(w) > 1 and not w.isdigit() and w not in _DRIFT_STOP]


def topic_drift(
    lines: list[str], topic: str = "", source: str = "", names: tuple[str, ...] = ()
) -> tuple[int, str] | None:
    """Kịch bản có lạc khỏi chủ đề / nguồn không. Trả (cảnh đầu tiên lạc, lý do) hoặc None.
    Chỉ bắt khi gần như không có từ chung — viết lại góc khác, đổi ví dụ vẫn qua."""
    from collections import Counter

    skip = {w for n in names for w in _syllables(n)}
    body = [x for x in lines if not is_tail(x)] or lines
    script = [w for w in _syllables(" ".join(body)) if w not in skip]
    mine = set(script)
    topic_w = set(_syllables(topic)) - skip
    src_w = set(_syllables(source)) - skip
    ref = topic_w | src_w
    if len(mine) < 6 or len(ref) < 2:
        return None
    hits = mine & ref
    ratio = len(hits) / len(mine)
    if len(src_w) >= DRIFT_SOURCE_WORDS:
        drifted = ratio < DRIFT_RATIO and len(hits) < DRIFT_MIN_HITS
        what = "nguồn"
    else:  # chỉ có chủ đề: lạc khi không câu nào nhắc tới chủ đề
        drifted = len(topic_w) >= 2 and not (hits & topic_w) and ratio < DRIFT_RATIO
        what = "chủ đề"
    if not drifted:
        return None
    top = [w for w, _ in Counter(w for w in script if w not in ref).most_common(4)]
    want = [
        w for w, _ in Counter(w for w in _syllables(f"{topic} {source}") if w in ref).most_common(4)
    ]
    first = next((i for i, x in enumerate(lines) if not (set(_syllables(x)) & ref)), 0)
    return first, (
        f"Lạc chủ đề: kịch bản nói về “{', '.join(top)}” nhưng {what} nói về "
        f"“{', '.join(want)}” ({len(hits)}/{len(mine)} từ chung)"
    )


def rewrite_prompt(lines: list[str], verdict: Verdict) -> str:
    """Yêu cầu AI viết lại CHỈ các câu chưa đạt (một lần)."""
    rows = [f"{i + 1}. {x}" for i, x in enumerate(lines)]
    bad = "\n".join(
        f"- Cảnh {p.index + 1 if p.index is not None else '?'} ({PART_LABEL[p.part]}): {p.reason}"
        for p in verdict.problems
    )
    return (
        "Kịch bản hiện tại (mỗi dòng một cảnh):\n"
        + "\n".join(rows)
        + "\n\nCác chỗ chưa đạt quy chế:\n"
        f"{bad}\n\nChỉ viết lại các cảnh được nêu; giữ nguyên các cảnh khác (trả về nguyên văn). "
        "Trả về đủ lời đọc theo thứ tự trong narration và khai báo plan mới."
    )


def merge_fixed(old: list[str], new: list[str], verdict: Verdict) -> list[str]:
    """Chỉ nhận câu mới ở các cảnh chưa đạt; cảnh khác giữ nguyên lời cũ."""
    bad = {p.index for p in verdict.problems if p.index is not None}
    if any(p.index is None for p in verdict.problems) or len(new) != len(old):
        return [x for x in new if x.strip()] or old
    return [new[i] if i in bad and new[i].strip() else old[i] for i in range(len(old))]


def rules_fix(lines: list[str], names: tuple[str, ...] = (), opening: str = "") -> list[str]:
    """Sửa được bằng code (không AI): bỏ lời chào ở đầu, chuyển câu quen thuộc ra sau câu mở đầu,
    bỏ câu xin like / nhử xem / sáo rỗng."""
    out = []
    for line in lines:
        f = fold(line)
        if _BAIT.search(f) or _WATCHBAIT.search(f) or _CLICHE.search(f):
            continue
        out.append(line)
    if out:
        first = strip_greeting(out[0], names)
        greet = opening and fold(out[0]).startswith(fold(opening)[:8])
        if not first or greet and fold(first) == fold(out[0]):
            out = out[1:]
        else:
            out[0] = first
    return arrange(out, opening) if opening else out


_CONTRAST = re.compile(r"\b(nhung|tuong|hoa ra|thuc ra|khong phai)\b")
_CONFLICT = re.compile(r"\b(tranh cai|tranh luan|doi dau|xung dot|chong lai|cai nhau)\b")
_MYSTERY = re.compile(r"\b(bi an|bi mat|khong ai biet|it ai biet|chua ai)\b")


def guess_hook_type(hook: str) -> str:
    """Đoán kiểu mở đầu khi AI không khai báo (mẫu dự phòng, lời bạn tự viết)."""
    f = fold(hook)
    if _MYSTERY.search(f):
        return "mystery"
    if _CONTRAST.search(f):
        return "contrast"
    if _CONFLICT.search(f):
        return "conflict"
    if hook.rstrip().endswith("?"):
        return "question"
    if numbers(hook):
        return "number"
    return "story_open"


def recent_hook_types(session, user_id: int, limit: int = 3) -> tuple[str, ...]:
    """Kiểu mở đầu của các video gần nhất (mới nhất trước) — để video sau đổi kiểu."""
    from sqlmodel import select

    from reelaff.models import Video

    rows = session.exec(
        select(Video.hook_type)
        .where(Video.user_id == user_id, Video.hook_type != "")
        .order_by(Video.id.desc())
        .limit(limit)
    ).all()
    return tuple(rows)
