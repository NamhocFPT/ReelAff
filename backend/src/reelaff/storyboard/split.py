"""Chia kịch bản thành 4–8 cảnh (mỗi cảnh 3–8 giây).

Hai cách: Claude (structured output) khi có khoá API, hoặc luật cố định (không cần mạng).
Cả hai đều đi qua `enforce_rules` để giữ các quy tắc cứng của dự án:
- Không có link trong lời đọc / chữ trên màn hình (link aff chỉ ở bình luận đầu tiên).
- Không dùng logo Shopee trong hình.
- Kết bằng lời kêu gọi xem link ở bình luận đầu tiên.
"""

import math
import re
from dataclasses import dataclass, replace
from typing import Protocol

from pydantic import BaseModel, Field

from reelaff.models import MascotPose, SceneAsset, SceneRole, SceneTemplate
from reelaff.storyboard.acting import ActingAction, ActingStage

MIN_SCENES, MAX_SCENES = 4, 8
STORY_MAX_SCENES = 24  # truyện: mỗi câu thoại một cảnh (một người nói, một giọng)


def scene_cap(scenes, video=None) -> int:
    """Số cảnh tối đa: truyện (mẫu Cả dàn nhân vật) hoặc video theo nhịp mẫu được tới 24 cảnh."""
    if getattr(video, "preserve_beats", False) or len(scenes) > MAX_SCENES:
        return STORY_MAX_SCENES
    return (
        STORY_MAX_SCENES
        if any(str(getattr(x, "template", "")) == "cast" for x in scenes)
        else MAX_SCENES
    )


MIN_SCENE_SECONDS, MAX_SCENE_SECONDS = 3.0, 8.0
WORDS_PER_SECOND = 2.8  # tốc độ đọc tiếng Việt của VieNeu (ước lượng)
DISCLOSURE = "Video có chứa link tiếp thị liên kết Shopee"
CTA_NARRATION = "Link sản phẩm mình để ở bình luận đầu tiên nhé!"
CTA_CAPTION = "Link ở bình luận đầu tiên 👇"

_URL = re.compile(r"(https?://\S+|www\.\S+|\b\S+\.(?:vn|com|me|ly)/\S*)", re.IGNORECASE)
_SHOPEE_LOGO = re.compile(r"logo\s+(của\s+)?shopee|shopee\s+logo", re.IGNORECASE)
_CTA_HINT = re.compile(r"bình luận|comment|link|giỏ hàng|đặt mua", re.IGNORECASE)


@dataclass(frozen=True)
class SceneDraft:
    role: SceneRole
    narration: str
    caption: str
    visual: str
    asset: SceneAsset = SceneAsset.PRODUCT
    icon: str | None = None
    duration: float = 4.0
    template: SceneTemplate | None = None  # None -> tự chọn theo nội dung
    pose: MascotPose | None = None
    bullets: tuple[str, ...] = ()
    speaker: str = "mascot"  # mascot | friend (cảnh thoại của video tự do)
    acting: dict | None = None  # hoạt cảnh AI gợi ý (storyboard/acting.py làm sạch + bổ sung)


# ---------- Tiện ích ----------


def word_count(text: str) -> int:
    return len(text.split())


def estimate_duration(text: str) -> float:
    """Thời lượng đọc ước lượng, làm tròn 0.5 giây, kẹp trong 3–8 giây."""
    raw = word_count(text) / WORDS_PER_SECOND + 0.4
    return clamp_duration(math.ceil(raw * 2) / 2)


def clamp_duration(seconds: float) -> float:
    return max(MIN_SCENE_SECONDS, min(MAX_SCENE_SECONDS, round(seconds * 2) / 2))


def strip_links(text: str) -> str:
    return re.sub(r"\s{2,}", " ", _URL.sub("", text)).strip(" ,;:-")


def sentences(script: str) -> list[str]:
    text = strip_links(script.replace("\r", ""))
    parts = re.split(r"(?<=[.!?…])\s+|\n+", text)
    return [p.strip(" -•\t") for p in parts if p.strip(" -•\t")]


def short_caption(text: str, max_words: int = 6) -> str:
    words = text.rstrip(".!?…").split()
    if len(words) <= max_words:
        return " ".join(words)
    return " ".join(words[:max_words]) + "…"


# ---------- Quy tắc cứng ----------


def enforce_rules(drafts: list[SceneDraft]) -> list[SceneDraft]:
    """Làm sạch link, logo Shopee, kẹp thời lượng, giới hạn số cảnh, bảo đảm có cảnh CTA."""
    cleaned: list[SceneDraft] = []
    for d in drafts:
        narration = strip_links(d.narration)
        if not narration:
            continue
        visual = _SHOPEE_LOGO.sub("ảnh sản phẩm", d.visual).strip()
        cleaned.append(
            replace(
                d,
                narration=narration,
                caption=strip_links(d.caption),
                visual=visual,
                icon=(d.icon or None) if d.asset == SceneAsset.ICON else None,
                duration=clamp_duration(d.duration),
                bullets=clean_bullets(d.bullets),
            )
        )
    cleaned = merge_to_max(cleaned, MAX_SCENES)
    if cleaned and not _CTA_HINT.search(cleaned[-1].narration):
        cta = SceneDraft(
            role=SceneRole.CTA,
            narration=CTA_NARRATION,
            caption=CTA_CAPTION,
            visual="Ảnh sản phẩm thu nhỏ, mũi tên chỉ xuống phần bình luận",
            duration=estimate_duration(CTA_NARRATION),
        )
        cleaned = merge_to_max([*cleaned, cta], MAX_SCENES, keep_last=True)
    if cleaned:
        cleaned[-1] = replace(cleaned[-1], role=SceneRole.CTA)
    return assign_templates(cleaned)


# ---------- Mẫu cảnh + tư thế linh vật ----------

DEFAULT_POSE: dict[SceneTemplate, MascotPose] = {
    SceneTemplate.CLASSIC: MascotPose.IDLE,
    SceneTemplate.HOOK: MascotPose.SURPRISED,
    SceneTemplate.VAN_DE: MascotPose.THINKING,
    SceneTemplate.SAN_PHAM: MascotPose.POINT_LEFT,
    SceneTemplate.SO_SANH: MascotPose.POINT_RIGHT,
    SceneTemplate.DIEM_NOI_BAT: MascotPose.WING_UP,
    SceneTemplate.CTA: MascotPose.POINT_DOWN,
    SceneTemplate.TALK: MascotPose.WAVE,
    SceneTemplate.DIALOGUE: MascotPose.IDLE,
    SceneTemplate.LIST_TIPS: MascotPose.WING_UP,
    SceneTemplate.FACT_CARD: MascotPose.POINT_LEFT,
    SceneTemplate.QANDA: MascotPose.THINKING,
    SceneTemplate.STORY: MascotPose.IDLE,
    SceneTemplate.CAST: MascotPose.IDLE,
}
MAX_BULLETS, MAX_BULLET_CHARS = 3, 80
_COMPARE = re.compile(
    r"\b(trước (đây|kia)?|so với|thay vì|còn (bây )?giờ|giờ thì|ngày xưa)\b", re.IGNORECASE
)
_PROBLEM = re.compile(
    r"\b(mệt|khổ|ngán|bực|chán|sợ|lo|hết|hỏng|nóng|bẩn|rối|mất công|không còn)\b", re.IGNORECASE
)


def clean_bullets(items) -> tuple[str, ...]:
    out = []
    for b in items or ():
        text = strip_links(str(b)).strip(" .,;")
        if text:
            out.append((text[:1].upper() + text[1:])[:MAX_BULLET_CHARS])  # "nắp khoá" -> "Nắp khoá"
    return tuple(out[:MAX_BULLETS])


def list_items(text: str) -> list[str]:
    """ "Gọn, nắp khoá chặt, rửa dễ." -> 3 ý ngắn (nếu câu là một danh sách)."""
    parts = [p.strip(" .!?…") for p in re.split(r",|;| và ", text) if p.strip(" .!?…")]
    if len(parts) >= 3 and all(word_count(p) <= 6 for p in parts):
        return parts[:MAX_BULLETS]
    return []


def compare_sides(text: str) -> list[str]:
    """ "Trước thì nước nóng, giờ vẫn còn đá" -> ["nước nóng", "vẫn còn đá"]."""
    parts = [p.strip(" .!?…") for p in re.split(r",|;| nhưng | còn ", text, maxsplit=1)]
    if len(parts) == 2 and all(parts):
        strip = re.compile(r"^(trước( đây| kia)?|ngày xưa|bây giờ|giờ)( thì)?\s*", re.I)
        return [short_caption(strip.sub("", p), 6) for p in parts]
    return []


def pick_template(d: SceneDraft, index: int, count: int) -> tuple[SceneTemplate, tuple[str, ...]]:
    if index == 0:
        return SceneTemplate.HOOK, ()
    if index == count - 1:
        return SceneTemplate.CTA, ()
    if _COMPARE.search(d.narration) and (sides := compare_sides(d.narration)):
        return SceneTemplate.SO_SANH, tuple(sides)
    if items := list_items(d.narration):
        return SceneTemplate.DIEM_NOI_BAT, tuple(items)
    if d.role == SceneRole.PROBLEM or (d.asset == SceneAsset.ICON and _PROBLEM.search(d.narration)):
        return SceneTemplate.VAN_DE, ()
    return SceneTemplate.SAN_PHAM, ()


def assign_templates(drafts: list[SceneDraft]) -> list[SceneDraft]:
    """Cảnh đầu = Mở đầu, cảnh cuối = Kêu gọi, cảnh giữa theo nội dung. Giữ lựa chọn sẵn có
    (của Claude) cho cảnh giữa nếu hợp lệ; luôn gán tư thế vẹt mặc định nếu chưa có."""
    out = []
    n = len(drafts)
    for i, d in enumerate(drafts):
        auto, bullets = pick_template(d, i, n)
        if i in (0, n - 1) or d.template in (None, SceneTemplate.HOOK, SceneTemplate.CTA):
            template = auto
        else:
            template = d.template
        if template not in (SceneTemplate.SO_SANH, SceneTemplate.DIEM_NOI_BAT):
            bullets = ()
        elif d.bullets:  # ý do Claude / người dùng viết được ưu tiên
            bullets = d.bullets
        icon = d.icon
        asset = d.asset
        if template == SceneTemplate.VAN_DE and not icon:
            asset, icon = SceneAsset.ICON, "😩"
        out.append(
            replace(
                d,
                template=template,
                pose=d.pose or DEFAULT_POSE[template],
                bullets=clean_bullets(bullets),
                asset=asset,
                icon=icon,
            )
        )
    return out


def merge_scenes(a: SceneDraft, b: SceneDraft) -> SceneDraft:
    narration = f"{a.narration} {b.narration}".strip()
    return replace(
        a,
        narration=narration,
        caption=a.caption or b.caption,
        visual="; ".join(v for v in (a.visual, b.visual) if v),
        duration=estimate_duration(narration),
    )


def merge_to_max(drafts: list[SceneDraft], limit: int, keep_last: bool = False) -> list[SceneDraft]:
    """Gộp cặp cảnh liền kề ngắn nhất tới khi còn tối đa `limit` cảnh."""
    items = list(drafts)
    while len(items) > limit:
        last = len(items) - 2 if not keep_last else len(items) - 3
        candidates = range(0, max(1, last + 1))
        i = min(
            candidates,
            key=lambda k: word_count(items[k].narration) + word_count(items[k + 1].narration),
        )
        items[i : i + 2] = [merge_scenes(items[i], items[i + 1])]
    return items


# ---------- Chia bằng luật (không cần mạng) ----------

_ROLE_VISUAL = {
    SceneRole.HOOK: (
        "Ảnh sản phẩm phóng to, chữ hook nảy lên giữa màn hình",
        SceneAsset.PRODUCT,
        None,
    ),
    SceneRole.PROBLEM: ("Biểu tượng cảm xúc lớn thể hiện nỗi khó chịu", SceneAsset.ICON, "😩"),
    SceneRole.PRODUCT: ("Ảnh sản phẩm xoay nhẹ, làm nổi bật chi tiết", SceneAsset.PRODUCT, None),
    SceneRole.PROOF: ("Ảnh sản phẩm kèm dấu tích xác nhận", SceneAsset.ICON, "✅"),
    SceneRole.CTA: ("Ảnh sản phẩm thu nhỏ, mũi tên chỉ xuống bình luận", SceneAsset.PRODUCT, None),
}


def _roles(n: int) -> list[SceneRole]:
    if n == 1:
        return [SceneRole.CTA]
    middle = [SceneRole.PROBLEM] if n >= 4 else []
    rest = n - 2 - len(middle)
    body = [SceneRole.PRODUCT if i % 2 == 0 else SceneRole.PROOF for i in range(rest)]
    return [SceneRole.HOOK, *middle, *body, SceneRole.CTA]


def split_long(parts: list[str], target: int) -> list[str]:
    """Tách câu dài nhất tại dấu phẩy cho tới khi đủ `target` phần (nếu còn tách được)."""
    items = list(parts)
    while len(items) < target:
        splittable = [
            (word_count(p), i) for i, p in enumerate(items) if "," in p and word_count(p) >= 8
        ]
        if not splittable:
            break
        _, i = max(splittable)
        head, tail = items[i].split(",", 1)
        items[i : i + 1] = [head.strip() + ",", tail.strip()]
    return items


def split_by_rules(script: str) -> list[SceneDraft]:
    parts = split_long(sentences(script), MIN_SCENES)
    drafts = []
    for role, text in zip(_roles(len(parts)), parts, strict=True):
        visual, asset, icon = _ROLE_VISUAL[role]
        caption = CTA_CAPTION if role == SceneRole.CTA else short_caption(text)
        drafts.append(SceneDraft(role, text, caption, visual, asset, icon, estimate_duration(text)))
    return enforce_rules(drafts)


def _split_phrase(text: str, max_words: int = 16) -> list[str]:
    """Ngắt câu quá dài tại dấu phẩy / dấu nối để giữ nhịp cắt nhanh, gọn."""
    items = [text]
    while any(word_count(x) > max_words and re.search(r"[,;—–]", x) for x in items):
        next_items: list[str] = []
        changed = False
        for x in items:
            if word_count(x) > max_words and (m := re.search(r"[,;—–]\s+", x)):
                left, right = x[: m.start()].strip(), x[m.end() :].strip()
                if word_count(left) >= 3 and word_count(right) >= 3:
                    next_items.extend([left, right])
                    changed = True
                    continue
            next_items.append(x)
        items = next_items
        if not changed:
            break
    return items


def _beat_duration(text: str, wps: float = 3.3, seg: dict | None = None) -> float:
    seg_dur = None
    if isinstance(seg, dict):
        d = seg.get("duration")
        if isinstance(d, int | float) and d > 0.6:
            seg_dur = float(d)
        elif (
            isinstance(seg.get("start"), int | float)
            and isinstance(seg.get("end"), int | float)
            and float(seg["end"]) > float(seg["start"]) + 0.6
        ):
            seg_dur = float(seg["end"]) - float(seg["start"])
    if seg_dur is not None:
        return round(min(12.0, max(1.0, seg_dur)), 2)
    raw = word_count(text) / max(2.8, wps) + 0.12
    return round(min(12.0, max(1.0, raw)), 2)


def split_by_beats(
    script: str,
    affiliate: bool = False,
    segments: list[dict] | None = None,
    target_wps: float | None = None,
) -> list[SceneDraft]:
    """Tách đúng từng nhịp video mẫu (giữ nguyên các dòng, tối đa 24 cảnh, không gộp 8 cảnh)."""
    raw_lines = [ln.strip(" -•\t") for ln in script.replace("\r", "").splitlines() if ln.strip()]
    if len(raw_lines) >= 2:
        units = raw_lines
    else:
        units = []
        for s in sentences(script):
            units.extend(_split_phrase(s))
    parts = [strip_links(u) for u in units if strip_links(u)]
    wps = max(2.8, min(4.8, float(target_wps or 3.3)))
    segs = segments or []
    drafts: list[SceneDraft] = []
    n = len(parts)
    for i, text in enumerate(parts):
        seg = segs[i] if i < len(segs) else None
        dur = _beat_duration(text, wps, seg)
        if affiliate:
            role = (
                SceneRole.HOOK
                if i == 0
                else SceneRole.CTA
                if i == n - 1
                else SceneRole.PRODUCT
                if i % 2 == 1
                else SceneRole.PROOF
            )
            tpl = (
                SceneTemplate.HOOK
                if i == 0
                else SceneTemplate.CTA
                if i == n - 1
                else SceneTemplate.SAN_PHAM
            )
            asset = SceneAsset.PRODUCT
        else:
            role = SceneRole.HOOK if i == 0 else SceneRole.CTA if i == n - 1 else SceneRole.PROOF
            tpl = SceneTemplate.TALK if i in (0, n - 1) else SceneTemplate.STORY
            asset = SceneAsset.MASCOT
        drafts.append(
            SceneDraft(
                role=role,
                narration=text,
                caption=short_caption(text),
                visual="",
                asset=asset,
                duration=dur,
                template=tpl,
                pose=DEFAULT_POSE[tpl],
            )
        )
    if len(drafts) > STORY_MAX_SCENES:
        drafts = merge_to_max(drafts, STORY_MAX_SCENES)
    return drafts


# ---------- Chia bằng Claude ----------

SPLIT_SYSTEM_PROMPT = f"""Bạn chia kịch bản Reels review sản phẩm Shopee thành các cảnh
để dựng video dọc. Viết bằng tiếng Việt, giữ nguyên ý và lời của kịch bản
(được sửa câu cho tự nhiên khi đọc bằng TTS).
- {MIN_SCENES}–{MAX_SCENES} cảnh, mỗi cảnh {MIN_SCENE_SECONDS:g}–{MAX_SCENE_SECONDS:g} giây;
  cả video nên 15–25 giây.
- Cảnh đầu là hook; cảnh cuối kêu gọi xem link ở bình luận đầu tiên.
- Không đưa link, mã giảm giá hay giá tiền chưa chắc chắn vào lời đọc hoặc chữ trên màn hình.
- Không bịa tính năng không có trong kịch bản; không nhắc tên người thật.
- caption: chữ to trên màn hình, tối đa 6 từ.
- visual: mô tả ngắn hình ảnh. Chỉ dùng ảnh sản phẩm, biểu tượng emoji hoặc nhân vật 2D;
  không dùng logo Shopee, không dùng hình người thật.
- asset: "product" (ảnh sản phẩm), "icon" (kèm 1 emoji ở trường icon) hoặc "mascot".
- template: cảnh đầu "hook", cảnh cuối "cta"; cảnh giữa chọn "van_de" (nỗi khó chịu),
  "san_pham" (giới thiệu sản phẩm), "so_sanh" (trước / sau, bullets = 2 vế ngắn) hoặc
  "diem_noi_bat" (bullets = tối đa 3 ý ngắn, mỗi ý ≤ 6 từ, lấy từ kịch bản).
- acting (MỌI cảnh classic / hook / van_de / san_pham / talk / story): nhân vật diễn đúng điều
  đang nói để video không chỉ đứng nói, ví dụ "phơi nắng" -> sunbathe (bãi biển), "tập tạ" -> lift,
  "ngủ" -> sleep, "mở hộp" -> unbox. Cảnh san_pham có ảnh sản phẩm dùng point_product /
  hold_product / unbox. Ưu tiên hành động vẽ được việc / đồ vật trong câu; think / tell / explain
  chỉ khi câu không có gì cụ thể, mỗi loại tối đa 2 lần một video. Chọn cả setting hợp nội dung
  (lớp học cho chuyện thi cử, bếp cho nấu ăn…), đổi bối cảnh khi câu chuyện đổi nơi.
  Hai cảnh liền nhau không cùng hành động; mẫu so_sanh / diem_noi_bat / cta để trống."""


class ActingOut(BaseModel):
    action: ActingAction = Field(
        description="Hành động nhân vật diễn đúng điều đang nói, ví dụ phơi nắng -> sunbathe"
    )
    setting: ActingStage | None = Field(default=None, description="Bối cảnh hợp hành động")
    emotion: str | None = Field(
        default=None, description="happy|neutral|surprised|sad|excited|sleepy"
    )


class SceneOut(BaseModel):
    role: SceneRole
    narration: str = Field(description="Lời đọc của cảnh")
    caption: str = Field(description="Chữ to trên màn hình, tối đa 6 từ")
    visual: str = Field(description="Mô tả hình ảnh của cảnh")
    asset: SceneAsset
    icon: str | None = Field(default=None, description="Một emoji khi asset là icon")
    duration: float = Field(description="Thời lượng cảnh tính bằng giây")
    template: SceneTemplate = Field(description="Mẫu cảnh")
    bullets: list[str] = Field(
        default_factory=list,
        description="diem_noi_bat: 3 ý ngắn; so_sanh: [trước, sau]; mẫu khác: để trống",
    )
    acting: ActingOut | None = Field(
        default=None,
        description="Hoạt cảnh minh hoạ lời đọc; mẫu có chữ riêng để trống",
    )


class StoryboardOut(BaseModel):
    scenes: list[SceneOut]


class SceneSplitter(Protocol):
    def split(self, script: str, product_name: str) -> list[SceneDraft]: ...


class SceneSplitError(RuntimeError):
    pass


class ClaudeSceneSplitter:
    """Chia cảnh bằng AI (Claude hoặc Gemini, reelaff.ai.llm). Client Claude thô vẫn dùng được."""

    def __init__(self, api_key: str | None = None, model: str = "claude-opus-5-5", client=None):
        from reelaff.ai.llm import ClaudeLLM, is_llm

        if client is None:
            import anthropic

            client = anthropic.Anthropic(api_key=api_key) if api_key else anthropic.Anthropic()
        self.llm = client if is_llm(client) else ClaudeLLM(client, model)
        self.provider = self.llm.provider

    def split(self, script: str, product_name: str) -> list[SceneDraft]:
        from reelaff.ai.llm import AIError

        try:
            out = self.llm.parse(
                SPLIT_SYSTEM_PROMPT,
                f"Sản phẩm: {product_name}\n\nKịch bản:\n{script}",
                StoryboardOut,
                "medium",
            )
        except AIError as e:
            raise SceneSplitError(str(e)) from e
        drafts = [
            SceneDraft(
                s.role,
                s.narration,
                s.caption,
                s.visual,
                s.asset,
                s.icon,
                s.duration,
                template=s.template,
                bullets=tuple(s.bullets),
                acting=s.acting.model_dump(mode="json") if s.acting else None,
            )
            for s in out.scenes
        ]
        return enforce_rules(drafts)


def split_script(
    script: str, product_name: str, splitter: SceneSplitter | None
) -> tuple[list[SceneDraft], str]:
    """Thử Claude trước (nếu có), lỗi thì dùng luật. Trả về (cảnh, nguồn)."""
    if splitter is not None:
        try:
            drafts = splitter.split(script, product_name)
            if drafts:
                return drafts, getattr(splitter, "provider", "claude")
        except Exception:  # noqa: BLE001 — mọi lỗi Claude đều quay về cách chia bằng luật
            pass
    return split_by_rules(script), "rules"
