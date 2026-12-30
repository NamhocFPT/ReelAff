"""Video nội dung tự do: không cần sản phẩm. Bối cảnh vẽ sẵn, nhân vật, chủ đề, mẫu cảnh riêng.

Không có sản phẩm thì KHÔNG có dòng công khai tiếp thị và KHÔNG kêu gọi xem link ở bình luận;
gắn sản phẩm vào sau thì hai thứ đó tự quay lại (xem `has_affiliate`).
"""

import re
from dataclasses import replace

from reelaff.models import SceneAsset, SceneRole, SceneTemplate
from reelaff.storyboard.split import (
    DEFAULT_POSE,
    MAX_SCENES,
    MIN_SCENES,
    SceneDraft,
    clamp_duration,
    clean_bullets,
    estimate_duration,
    merge_to_max,
    sentences,
    short_caption,
    split_long,
    strip_links,
)

# Bối cảnh vẽ bằng code trong Remotion (video/src/templates/ReviewNhanh/settings.tsx)
SETTINGS: dict[str, str] = {
    "studio": "Studio màu thương hiệu",
    "living_room": "Phòng khách",
    "kitchen": "Bếp",
    "office": "Văn phòng",
    "outdoor": "Ngoài trời",
    "classroom": "Lớp học",
    "shop": "Cửa hàng",
}

FREE_PILLARS = (
    "Vẹt mách mẹo",
    "Vẹt giải thích",
    "Sự thật thú vị",
    "Hỏi Vẹt đáp",
    "Chuyện mua sắm thông minh",
    "Vẹt kể chuyện",
)

FREE_TEMPLATES = (
    SceneTemplate.TALK,
    SceneTemplate.DIALOGUE,
    SceneTemplate.LIST_TIPS,
    SceneTemplate.FACT_CARD,
    SceneTemplate.QANDA,
    SceneTemplate.STORY,
)
PRODUCT_ONLY = (SceneTemplate.SAN_PHAM, SceneTemplate.CTA)

CHECK_LABEL = "KIỂM TRA THÔNG TIN"
SOFT_CTA = "Theo dõi {page} để xem thêm nha!"

FREE_POSE = {t: DEFAULT_POSE[t] for t in FREE_TEMPLATES}


def make_check(claim: str) -> str:
    return f"[{CHECK_LABEL}: {claim.strip().rstrip('.')}]"


def has_affiliate(video, product) -> bool:
    """Có sản phẩm gắn kèm -> video tiếp thị: cần dòng công khai + lời mời xem link."""
    return product is not None and video.product_id is not None


def soft_cta(page_name: str) -> str:
    return SOFT_CTA.format(page=page_name or "Vẹt Biết Hết")


# ---------- Chia cảnh bằng luật cho video tự do ----------

_NUMBER = re.compile(r"\d|một nửa|gấp (đôi|ba)|phần trăm|%", re.IGNORECASE)
_TIP = re.compile(r"^(mẹo|bước|cách|thứ|số)\s*\d*|^\d+[.)]", re.IGNORECASE)
_LINK_CTA = re.compile(r"bình luận|link|giỏ hàng|đặt mua", re.IGNORECASE)


def speaker_of(line: str, friend_name: str, mascot_name: str = "Vẹt") -> tuple[str, str]:
    """ "Mây: Thật hả?" -> ("friend", "Thật hả?"). Không có tên ở đầu -> vẹt nói."""
    m = re.match(r"^\s*([^:：]{1,20})\s*[:：]\s*(.+)$", line)
    if m:
        who, text = m.group(1).strip().lower(), m.group(2).strip()
        if friend_name and who == friend_name.lower():
            return "friend", text
        if who in (mascot_name.lower(), "vẹt"):
            return "mascot", text
    return "mascot", line.strip()


def pick_free_template(text: str, i: int, n: int, dialogue: bool) -> SceneTemplate:
    if dialogue and 0 < i < n - 1:
        return SceneTemplate.DIALOGUE
    if i == 0 or i == n - 1:
        return SceneTemplate.TALK
    if text.rstrip().endswith("?"):
        return SceneTemplate.QANDA
    if _TIP.search(text):
        return SceneTemplate.LIST_TIPS
    if _NUMBER.search(text):
        return SceneTemplate.FACT_CARD
    return SceneTemplate.STORY


def fact_of(text: str) -> str:
    m = re.search(r"\d[\d.,]*\s*(%|phần trăm|giờ|phút|giây|ngày|lần|năm|tuổi|km|kg|lít)?", text)
    return m.group(0).strip() if m else ""


def split_free(
    script: str,
    friend_name: str = "",
    use_friend: bool = False,
    page_name: str = "",
    host_name: str = "",
) -> list[SceneDraft]:
    """Kịch bản -> cảnh cho video tự do. Không thêm cảnh kêu gọi xem link.
    "Tên người dẫn: …" ở đầu câu được bỏ (không đọc tên lên), như với bạn diễn."""
    raw_lines = [x for x in script.replace("\r", "").split("\n") if x.strip()]
    tagged = [
        speaker_of(x, friend_name if use_friend else "", host_name or "Vẹt") for x in raw_lines
    ]
    dialogue = use_friend and any(sp == "friend" for sp, _ in tagged)
    if dialogue:  # thoại: mỗi lượt nói một cảnh
        parts = [(sp, strip_links(t)) for sp, t in tagged if strip_links(t)]
    else:
        parts = [("mascot", p) for p in split_long(sentences(script), MIN_SCENES)]
    parts = [(sp, t) for sp, t in parts if not _LINK_CTA.search(t)]  # không mời xem link
    drafts = []
    for _sp, text in parts:
        drafts.append(
            SceneDraft(
                role=SceneRole.PROOF,
                narration=text,
                caption=short_caption(text),
                visual="",
                asset=SceneAsset.MASCOT,
                duration=estimate_duration(text),
            )
        )
    speakers = [sp for sp, _ in parts]
    if len(drafts) > MAX_SCENES:
        drafts = merge_to_max(drafts, MAX_SCENES)
        speakers = speakers[: len(drafts)]
    out = []
    n = len(drafts)
    for i, d in enumerate(drafts):
        template = pick_free_template(d.narration, i, n, dialogue)
        bullets: tuple[str, ...] = ()
        if template == SceneTemplate.FACT_CARD and (f := fact_of(d.narration)):
            bullets = (f,)
        if template == SceneTemplate.LIST_TIPS:
            bullets = (short_caption(re.sub(_TIP, "", d.narration).strip(" :,."), 8),)
        role = SceneRole.HOOK if i == 0 else SceneRole.CTA if i == n - 1 else SceneRole.PROOF
        out.append(
            replace(
                d,
                role=role,
                template=template,
                pose=FREE_POSE[template],
                bullets=clean_bullets(bullets),
                duration=clamp_duration(d.duration),
                speaker=speakers[i] if i < len(speakers) else "mascot",
            )
        )
    return out


def free_template(t: SceneTemplate) -> SceneTemplate:
    """Mẫu cần sản phẩm (Sản phẩm, Kêu gọi xem link) -> đổi sang mẫu không cần sản phẩm."""
    if t == SceneTemplate.SAN_PHAM:
        return SceneTemplate.STORY
    if t == SceneTemplate.CTA:
        return SceneTemplate.TALK
    return t
