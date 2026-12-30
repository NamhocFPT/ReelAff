"""Hoạt cảnh: chọn hành động / bối cảnh / đạo cụ cho từng cảnh để nhân vật diễn theo lời nói
(ví dụ "phơi nắng" → Vẹt nằm phơi nắng ở bãi biển), thay vì chỉ đứng nói.

Danh mục dùng chung với bộ dựng video: video/src/acting/catalog.json (một nguồn duy nhất).
AI (Gemini / Claude) gợi ý khi chia cảnh; luật từ khoá tiếng Việt lấp chỗ trống; cuối cùng
một lượt "chống nhàm" để hai cảnh liền nhau không cùng hành động và video có ≥3 hành động.
"""

from __future__ import annotations

import json
import re
import unicodedata
from enum import StrEnum
from pathlib import Path

from reelaff.models import SceneRole, SceneTemplate
from reelaff.storyboard import visual_match as vm

_CATALOG_PATH = Path(__file__).resolve().parents[4] / "video" / "src" / "acting" / "catalog.json"


def _load() -> dict:
    try:
        return json.loads(_CATALOG_PATH.read_text(encoding="utf-8"))
    except (OSError, ValueError):  # thiếu thư mục video: tắt hoạt cảnh, mọi thứ khác vẫn chạy
        return {"actions": [], "stages": [], "props": [], "emotions": [], "cameras": []}


CATALOG = _load()
ACTIONS: dict[str, dict] = {a["id"]: a for a in CATALOG["actions"]}
STAGES: dict[str, str] = {s["id"]: s["label"] for s in CATALOG["stages"]}
PROPS: tuple[str, ...] = tuple(CATALOG["props"])
EMOTIONS: tuple[str, ...] = tuple(CATALOG["emotions"])
CAMERAS: tuple[str, ...] = tuple(CATALOG["cameras"])
PRODUCT_ACTIONS = tuple(a for a, spec in ACTIONS.items() if spec.get("product"))

# Enum cho đầu ra có cấu trúc của AI (chỉ chọn được trong danh mục).
ActingAction = StrEnum("ActingAction", {k: k for k in ACTIONS} or {"think": "think"})
ActingStage = StrEnum("ActingStage", {k: k for k in STAGES} or {"studio": "studio"})

# Mẫu cảnh có nội dung chữ riêng (gạch đầu dòng, so sánh, mẹo, thoại 2 người, kêu gọi) giữ nguyên;
# hoạt cảnh dành cho cảnh "nói" để hình động thay cho đứng nói.
ACTING_TEMPLATES = {
    SceneTemplate.CLASSIC,
    SceneTemplate.HOOK,
    SceneTemplate.VAN_DE,
    SceneTemplate.SAN_PHAM,
    SceneTemplate.TALK,
    SceneTemplate.STORY,
}


def _fold(text: str) -> str:
    """Bỏ dấu + chữ thường để so khớp ổn định ("Phơi nắng" ~ "phoi nang")."""
    s = unicodedata.normalize("NFD", text.lower().replace("đ", "d"))
    return "".join(ch for ch in s if unicodedata.category(ch) != "Mn")


# Luật từ khoá (đã bỏ dấu). Thứ tự = ưu tiên khi nhiều từ cùng khớp.
_KEYWORDS: list[tuple[str, str]] = [
    ("gate_fall", r"hu[ct] (sap|do|tung) cong|cong (chinh |phu )?(do|sap)|pha cong"),
    ("vehicle_arrive", r"xe tang|xe boc thep|lao toi|tien vao|doan xe|thiet giap"),
    ("raise_flag", r"cam co|keo co|la co|treo co"),
    ("point_map", r"ban do|chien dich|mat tran|vi tri|toa do|tien quan"),
    (
        "sunbathe",
        r"phoi nang|tam nang|nang som|vitamin d|bai bien|di bien|kem chong nang|chong nang",
    ),
    ("sleep", r"\bngu\b|giac ngu|buon ngu|mat ngu|thuc khuya|di ngu|ngu som"),
    ("late", r"tre gio|di muon|den muon|voi vang|chay voi|tre hen|bao thuc"),
    ("jog", r"chay bo|di bo|the duc|cardio|van dong|chay quanh"),
    (
        "lift",
        r"tap ta|\bgym\b|ta tay|co bap|tap luyen|tap the hinh|hiep|muc ta|nang ta|qua ta|"
        r"cuc ta|ta don|soi co|tang co|len co",
    ),
    ("umbrella", r"troi mua|con mua|mua to|uot sung|cai o\b|cai du|ao mua"),
    ("cook", r"nau an|nau|\bchien\b|\bluoc\b|cong thuc|vao bep|xao|\bninh\b|\bham xuong|nuoc dung"),
    ("eat", r"\b(bua sang|bua trua|bua toi|mon an|do an|an vat|ngon mieng)\b"),
    ("drink", r"\buong\b(?! thuoc)|nuoc loc|khat|binh nuoc|giu nhiet|ca phe|tra sua|hai lit"),
    # "tắm" so trên chữ còn dấu ở _RAW ("tám", "tâm" bỏ dấu cũng thành "tam")
    ("bath", r"goi dau|xa phong|sua tam|duong da|cham soc da|rua mat"),
    (
        "clean",
        r"don dep|lau nha|quet nha|(?<!di )(?<!nha )(?<!phong )ve sinh|giat do|lau chui|sach se",
    ),
    ("study", r"hoc bai|kien thuc|ghi nho|hoc sinh|sinh vien|tu vung"),
    ("work", r"lam viec|van phong|may tinh|laptop|deadline|cong viec|hop hanh"),
    ("read", r"doc sach|cuon sach|doc truyen|\bsach\b"),
    ("phone", r"dien thoai|\bapp\b|ung dung|nhan tin|luot|mang xa hoi|zalo|facebook"),
    (
        "save_money",
        r"tiet kiem|giam gia|uu dai|khuyen mai|\d+k\b|"
        r"(?:\d|nghin|ngan|trieu|ty|tram|chuc|muoi) dong\b|dong (?:tien|xu|bac)\b",
    ),
    ("shopping", r"mua sam|di cho|sieu thi|gio hang|dat hang|san sale|\bmua\b"),
    ("unbox", r"mo hop|unbox|dap hop|nhan hang|giao hang|hop qua"),
    ("compare", r"so sanh|khac nhau|loai nao|hay la|chon cai nao|hon han"),
    ("sad", r"\bbuon\b|chan nan|that vong|met moi|\bmet\b|kho chiu|\bte\b|dau dau"),
    ("surprised", r"bat ngo|khong ngo|\bwow\b|co biet|ai ngo"),
    ("celebrate", r"tuyet voi|thanh cong|chuc mung|an mung|\byeah\b|qua da|xong roi"),
    ("laugh", r"\bcuoi\b|haha|\bhai\b|vui nhon|buon cuoi"),
    ("think", r"tai sao|vi sao|lieu|co nen|suy nghi|\?"),
]
_KW = [(a, re.compile(p)) for a, p in _KEYWORDS if a in ACTIONS]
_AN = re.compile(r"(?<!\w)ăn(?!\w)")
# Từ chỉ đúng khi có dấu (bỏ dấu thì trùng từ khác): "đỉnh" ≠ "đình", "sốc" ≠ "sóc"
_ACCENTED = [
    ("celebrate", re.compile(r"(?<!\w)đỉnh(?!\w)")),
    ("surprised", re.compile(r"(?<!\w)(sốc|thật sự)(?!\w)")),
]

# Không khớp từ khoá: chọn theo vai trò cảnh, xoay vòng để không đơn điệu.
_BY_ROLE: dict[SceneRole, tuple[str, ...]] = {
    SceneRole.HOOK: ("surprised", "think", "laugh"),
    SceneRole.PROBLEM: ("sad", "think", "late"),
    SceneRole.PRODUCT: ("point_product", "hold_product", "unbox"),
    SceneRole.PROOF: ("celebrate", "point_product", "laugh"),
    SceneRole.CTA: ("celebrate", "phone", "laugh"),
}
_ROTATION = ("think", "laugh", "celebrate", "phone", "read", "surprised")
# Nội dung kể chuyện / kiến thức (không có sản phẩm): mặc định là kể, chỉ, nghĩ, đọc — không
# "ăn mừng" hay "cười" khi lời đọc không nói tới (chỉ dùng khi từ khoá khớp).
_STORY_ROTATION = ("tell", "think", "explain", "point_map", "read", "surprised", "study")
_STORY_BY_ROLE: dict[SceneRole, tuple[str, ...]] = {
    SceneRole.HOOK: ("surprised", "tell", "think"),
    SceneRole.PROBLEM: ("think", "sad", "tell"),
    SceneRole.PROOF: ("point_map", "read", "tell"),
    SceneRole.CTA: ("tell", "point_map", "think"),
}

# Chuyện chiến tranh, cái chết, thảm hoạ, lịch sử / sự kiện quốc gia: không cười đùa, ăn uống,
# phơi nắng — chỉ hành động trung tính / nghiêm túc.
_SERIOUS = re.compile(
    r"chien tranh|chien dich|chien si|nguoi linh|bo doi|xe tang|hy sinh|tu tran|tu vong|"
    r"\bchet\b|qua doi|xu tu|tham hoa|dong dat|song than|lu lut|bao lu|tai nan|tham sat|"
    r"khung bo|giai phong|thong nhat|khang chien|30/4|30 thang 4|quoc gia|lich su|"
    r"tuong niem|liet si|nan nhan|bom|dan duoc"
)
SERIOUS_OK = tuple(a for a, spec in ACTIONS.items() if spec.get("serious")) + (
    "think",
    "read",
    "surprised",
    "sad",
)
_SERIOUS_ROTATION = ("tell", "point_map", "think", "explain", "read", "surprised")


def is_serious(text: str) -> bool:
    return bool(_SERIOUS.search(_fold(text)))


_RAW = {
    k: re.compile(rf"(?<!\w)({p})(?!\w)")
    for k, p in {
        "harvest": r"gặt|gặt lúa|thu hoạch|cắt lúa|hái lúa|mùa gặt",
        "plant": r"cấy|cấy lúa|gieo|gieo mạ|trồng lúa|trồng cây|gieo hạt",
        "dig": r"cuốc đất|đào đất|xới đất|cày ruộng|cày bừa|đào|cuốc",
        "carry": r"gánh|gánh hàng|quang gánh|khiêng|vác",
        "bath": r"tắm(?! nắng| biển| mưa)",
        # "thi" (thi cử) phải đúng dấu: bỏ dấu thì trùng "thì"
        "study": r"ôn thi|thi",
        # tiền / giá / rẻ: bỏ dấu thì trùng "tiếng", "đầu tiên", "gia đình", "rẽ"
        "save_money": r"tiền|giá|rẻ",
        "checkup": r"khám bệnh|đi khám|bác sĩ|khám sức khoẻ|khám sức khỏe|y tá|ống nghe",
        "medicine": r"uống thuốc|viên thuốc|thuốc(?! lá)|vitamin|kháng sinh",
        "sick": r"bị ốm|ốm|sốt|cảm cúm|nằm viện|nhập viện|bị bệnh|đau ốm",
        "stretch": r"vươn vai|giãn cơ|yoga|thể dục|đứng dậy|đi lại|mỏi lưng|đau lưng|mỏi cổ",
        # Tiền bạc ("lương" ~ "lượng", "hũ" ~ "hư", "đầu tư" ~ "dấu từ" khi bỏ dấu)
        "count_money": r"đếm tiền|tiền lương|lương|thu nhập|tiền mặt|xấp tiền|cọc tiền",
        "pay": r"trả tiền|thanh toán|đi chợ|mặc cả|trả giá|mua bán",
        "budget": r"chia lương|chia tiền|ngân sách|phần trăm cho|để dành|quỹ khẩn cấp|hũ|"
        r"kế hoạch chi tiêu",
        "invest": r"đầu tư|cổ phiếu|lãi suất|sinh lời|lãi kép|chứng khoán",
        "piggy": r"ống heo|heo đất|bỏ ống",
        # "vi khuẩn" thôi chưa đủ (vi khuẩn trong cơ thể); cần việc / đồ của phòng thí nghiệm
        "experiment": r"thí nghiệm|nhà khoa học|kính hiển vi|ống nghiệm|hoá chất|hóa chất",
    }.items()
}

# Hành động gắn với nội dung riêng (nhà vua, phiên toà, nhà vệ sinh, lon nước, giấy tờ): dùng
# cùng bộ từ khoá với kiểm "khớp nội dung" để hình và lời luôn đi cùng nhau.
_CONTENT_ACTIONS: list[tuple[str, object]] = [
    ("judge", lambda t: vm.stage_ok("courtroom", t)),
    ("rule", lambda t: vm.costume_ok("crown", t)),
    ("toilet", lambda t: vm.prop_ok("toilet", t)),
    ("open_can", lambda t: vm.prop_ok("can", t)),
    ("decree", lambda t: vm.prop_ok("scroll", t)),
    # Nông nghiệp & lịch sử (gặt, cấy, cuốc, gánh: xem _RAW, so theo vị trí trong câu)
    ("forge", lambda t: vm.prop_ok("anvil", t)),
    ("exhibit", lambda t: vm.stage_ok("museum", t)),
]


def keyword_actions(text: str) -> list[str]:
    """Các hành động khớp lời đọc / mô tả, theo vị trí xuất hiện sớm nhất."""
    folded = _fold(text)
    # Việc đang làm (xử án, đi vệ sinh, bật lon) đứng trước "nhà vua" (nhân vật) khi cùng một câu
    hits = [
        (-1 if a == "rule" else -2, a)
        for a, ok in _CONTENT_ACTIONS
        if a in ACTIONS and ok(text)  # type: ignore[operator]
    ]
    for action, rx in _KW:
        m = rx.search(folded)
        if m:
            hits.append((m.start(), action))
    # "ăn" phải có dấu: bỏ dấu thì trùng "an" (an toàn, bình an...)
    m = _AN.search(text.lower())
    if m and "eat" in ACTIONS and all(a != "eat" for _, a in hits):
        hits.append((m.start(), "eat"))
    for action, rx in [*_ACCENTED, *_RAW.items()]:
        m = rx.search(text.lower())
        if m and action in ACTIONS and all(a != action for _, a in hits):
            hits.append((m.start(), action))
    return [a for _, a in sorted(hits)]


def valid_acting(raw: dict | None) -> dict | None:
    """Làm sạch một hoạt cảnh (từ AI, người dùng hay DB): bỏ giá trị ngoài danh mục."""
    if not raw or raw.get("action") not in ACTIONS:
        return None
    out: dict = {"action": raw["action"]}
    if raw.get("setting") in STAGES:
        out["setting"] = raw["setting"]
    props = [p for p in (raw.get("props") or []) if p in PROPS]
    if props:
        out["props"] = list(dict.fromkeys(props))[:4]
    elif isinstance(raw.get("props"), list) and not raw["props"]:
        out["props"] = []  # cố ý không đạo cụ
    if raw.get("costume") in vm.COSTUME_WORDS:
        out["costume"] = raw["costume"]
    if raw.get("emotion") in EMOTIONS:
        out["emotion"] = raw["emotion"]
    if raw.get("camera") in CAMERAS:
        out["camera"] = raw["camera"]
    if raw.get("caption_position") in ("top", "bottom"):
        out["caption_position"] = raw["caption_position"]
    return out


# Hành động "chung" (không vẽ điều gì cụ thể): mỗi video dùng tối đa 2 lần mỗi loại
GENERIC = frozenset({"think", "tell", "explain", "laugh", "surprised", "celebrate", "sad"})
GENERIC_MAX = 2


def _candidates(
    text: str, role: SceneRole, product_hero: bool, ai: dict | None, story: bool = False
) -> list[str]:
    cands: list[str] = []
    found = keyword_actions(text)
    # Câu có động từ / đồ vật cụ thể ("Vì sao trẻ hay sốt"): hành động đó đứng trước hành động
    # chung, dù là từ khoá ("vì sao" -> nghĩ) hay AI chọn
    concrete = [a for a in found if a not in GENERIC]
    found = concrete + [a for a in found if a in GENERIC]
    if ai and ai["action"] in GENERIC and concrete:
        cands += concrete
    if ai:
        cands.append(ai["action"])
    if product_hero:
        # Cảnh sản phẩm: ảnh thật là trung tâm, Vẹt làm động tác với sản phẩm.
        cands += [a for a in found if a in PRODUCT_ACTIONS] + list(PRODUCT_ACTIONS)
    elif story:
        cands += [a for a in found if a not in PRODUCT_ACTIONS]
        cands += list(_STORY_BY_ROLE.get(role, ())) + list(_STORY_ROTATION)
    else:
        cands += [a for a in found if a not in PRODUCT_ACTIONS]
        cands += [a for a in _BY_ROLE.get(role, ()) if a not in PRODUCT_ACTIONS]
        cands += list(_ROTATION)
    return [a for a in dict.fromkeys(cands) if a in ACTIONS]


def _more(serious: bool, story: bool) -> list[str]:
    """Hành động chung dự phòng khi các lựa chọn của cảnh đã dùng đủ 2 lần (không cần đạo cụ)."""
    pool = _SERIOUS_ROTATION if serious else _STORY_ROTATION if story else _ROTATION
    extra = ("tell", "think", "explain", "surprised", "sad") if serious else tuple(GENERIC)
    return [
        a for a in dict.fromkeys([*pool, *extra]) if a in ACTIONS and not ACTIONS[a].get("props")
    ]


def _serious_only(cands: list[str]) -> list[str]:
    keep = [a for a in cands if a in SERIOUS_OK]
    return keep + [a for a in _SERIOUS_ROTATION if a in ACTIONS and a not in keep]


def _fits(action: str, text: str) -> bool:
    """Hành động dự phòng (lời không gọi tên) chỉ được dùng khi mọi đạo cụ của nó có trong lời."""
    return all(vm.prop_ok(p, text) for p in ACTIONS[action].get("props", []))


def direct(
    scenes: list[dict], has_product: bool, topic: str = "", recent: tuple[str, ...] = ()
) -> list[dict | None]:
    """Chọn hoạt cảnh cho cả video.

    `scenes`: [{narration, caption, visual, role, template, asset, acting?}] theo thứ tự.
    `recent`: hành động của video vừa làm trước đó — hành động chung đã dùng ở đó xếp xuống
    cuối (video sau không lặp bộ hành động của video trước).
    Trả về hoạt cảnh (hoặc None cho mẫu cảnh có nội dung chữ riêng) cho từng cảnh.
    """
    if not ACTIONS:
        return [None] * len(scenes)
    serious = is_serious(" ".join(str(s.get("narration") or "") for s in scenes))
    story = not has_product
    out: list[dict | None] = []
    candidates: list[list[str]] = []
    prev: str | None = None
    used: set[str] = set()
    count: dict[str, int] = {}
    stale = {a for a in recent if a in GENERIC}
    for s in scenes:
        template = SceneTemplate(s.get("template") or SceneTemplate.CLASSIC)
        if template not in ACTING_TEMPLATES:
            out.append(None)
            candidates.append([])
            prev = None
            continue
        ai = valid_acting(s.get("acting"))
        hero = (
            has_product and str(s.get("asset")) == "product" and template == SceneTemplate.SAN_PHAM
        )
        text = " ".join(str(s.get(k) or "") for k in ("narration", "caption", "visual"))
        cands = _candidates(text, SceneRole(s.get("role") or SceneRole.PRODUCT), hero, ai, story)
        if serious:
            cands = _serious_only(cands)
        # Không bịa đạo cụ: hành động lời không gọi tên phải là hành động không cần đạo cụ lạ
        wanted = set(([ai["action"]] if ai else []) + keyword_actions(text))
        cands = [a for a in cands if a in wanted or hero or _fits(a, text)] or ["tell"]
        # Dự phòng (lời không gọi tên): hành động chung của video trước xếp sau
        if stale:
            cands = [a for a in cands if a in wanted or a not in stale] + [
                a for a in cands if a not in wanted and a in stale
            ]
        candidates.append(cands)
        # Lời đọc nói tới hành động (từ khoá / AI chọn) thì được lặp lại; còn lại không lặp
        # hành động đã dùng trong video khi còn lựa chọn khác. Hành động chung tối đa 2 lần.
        asked = ([ai["action"]] if ai else []) + keyword_actions(text)

        def full(a: str) -> bool:
            return a in GENERIC and count.get(a, 0) >= GENERIC_MAX

        action = next(
            (a for a in cands if a != prev and (a not in used or a in asked) and not full(a)),
            next(
                (a for a in cands if a != prev and not full(a)),
                next(
                    (a for a in [*cands, *_more(serious, story)] if a != prev and not full(a)),
                    next((a for a in cands if a != prev), cands[0]),
                ),
            ),
        )
        used.add(action)
        count[action] = count.get(action, 0) + 1
        chosen = dict(ai) if ai and ai["action"] == action else {"action": action}
        # Một kiểu máy quay cho cả video (đẩy nhẹ vào) để các cảnh liền mạch
        chosen.setdefault("camera", "zoom_in")
        out.append(chosen)
        prev = action
    rotation = _SERIOUS_ROTATION if serious else _STORY_ROTATION if story else _ROTATION
    out = _ensure_variety(out, candidates, rotation=rotation)
    return fit_all(scenes, out, topic)


def scene_text(s: dict) -> str:
    return " ".join(str(s.get(k) or "") for k in ("narration", "caption", "visual"))


def fit_all(scenes: list[dict], actings: list[dict | None], topic: str = "") -> list[dict | None]:
    """Đạo cụ / bối cảnh / trang phục của từng cảnh chỉ lấy từ lời cảnh đó (xem visual_match)."""
    lines = [scene_text(s) for s in scenes]
    video = f"{' '.join(lines)} {topic}"
    carry = not vm.is_list(lines)  # video liệt kê / mẹo: mỗi ý một nền, không kéo nơi chốn
    # Nền chung: nơi cả video nói tới nhiều nhất, không thì nơi mà các hành động cụ thể gợi ra
    home = vm.topic_stage(lines, topic) or vm.action_home(actings, ACTIONS)
    out: list[dict | None] = []
    for i, a in enumerate(actings):
        if a is None or a.get("action") not in ACTIONS:
            out.append(a)
            continue
        place = vm.carried_place(lines, i, carry)
        out.append(vm.fit(a, ACTIONS[a["action"]], lines[i], topic, place, video, home))
    return out


_NEW_PART = {SceneRole.PRODUCT, SceneRole.CTA}


def plan_transitions(scenes: list[dict], actings: list[dict | None]) -> list[str]:
    """Một kiểu chuyển cảnh cho mỗi ranh giới: cắt thẳng trong cùng nhịp, nhẹ hơn khi đổi
    thời gian / nơi chốn / sang phần mới (xem visual_match.transition_for)."""
    out: list[str] = []
    prev: dict | None = None
    prev_role = None
    for i, s in enumerate(scenes):
        a = actings[i] or {}
        role = s.get("role")
        cur = {"setting": a.get("setting")} if a else {}
        change = i > 0 and role != prev_role and role in _NEW_PART
        out.append(
            vm.transition_for(
                prev if i else None, cur, scene_text(s), change, i == len(scenes) - 1 and i > 1
            )
        )
        prev, prev_role = cur, role
    return out


def _ensure_variety(
    out: list[dict | None],
    candidates: list[list[str]],
    minimum: int = 3,
    rotation: tuple[str, ...] = _ROTATION,
) -> list[dict | None]:
    """Ít nhất `minimum` hành động khác nhau khi đủ cảnh; không lặp hai cảnh liền nhau."""
    idx = [i for i, a in enumerate(out) if a]
    want = min(minimum, len(idx))
    used = {out[i]["action"] for i in idx}  # type: ignore[index]
    for i in reversed(idx):
        if len(used) >= want:
            break
        current = out[i]["action"]  # type: ignore[index]
        if sum(1 for j in idx if out[j]["action"] == current) < 2:  # type: ignore[index]
            continue  # đừng bỏ hành động duy nhất
        neighbours = {out[j]["action"] for j in (i - 1, i + 1) if 0 <= j < len(out) and out[j]}  # type: ignore[index]
        alt = next(
            (
                a
                for a in candidates[i] + list(rotation)
                if a not in used and a not in neighbours and a in ACTIONS
            ),
            None,
        )
        if alt:
            out[i] = {**{k: v for k, v in out[i].items() if k == "camera"}, "action": alt}  # type: ignore[union-attr]
            used.add(alt)
    return out


def suggest_again(
    scene: dict,
    neighbours: list[str],
    has_product: bool,
    current: str | None,
    serious: bool = False,
) -> dict:
    """Nút "Gợi ý lại": hành động khác hành động hiện tại và cảnh kề bên."""
    template = SceneTemplate(scene.get("template") or SceneTemplate.CLASSIC)
    hero = (
        has_product and str(scene.get("asset")) == "product" and template == SceneTemplate.SAN_PHAM
    )
    text = " ".join(str(scene.get(k) or "") for k in ("narration", "caption", "visual"))
    cands = _candidates(text, SceneRole(scene.get("role") or SceneRole.PRODUCT), hero, None)
    pool = cands + [a for a in ACTIONS if a not in cands and (hero or a not in PRODUCT_ACTIONS)]
    if serious:
        pool = _serious_only(pool)
    nxt = next((a for a in pool if a != current and a not in neighbours), None)
    if nxt is None:
        nxt = next((a for a in pool if a != current), current or "think")
    return {"action": nxt, "camera": "zoom_in"}


def catalog_out() -> dict:
    return {
        "actions": [
            {k: a[k] for k in ("id", "label", "emoji", "stage", "props", "motion", "particles")}
            | {"product": bool(a.get("product"))}
            for a in ACTIONS.values()
        ],
        "stages": [{"id": k, "label": v} for k, v in STAGES.items()],
        "props": list(PROPS),
        "cameras": list(CAMERAS),
    }


def suggest_actions(text: str, exclude: str | None = None, limit: int = 3) -> list[str]:
    """Vài hành động khác nhau cho một lời đọc (phương án trong trình chỉnh sửa)."""
    pool = keyword_actions(text) + [a for a in _ROTATION if a in ACTIONS]
    pool += [a for a in ACTIONS if a not in PRODUCT_ACTIONS]
    out: list[str] = []
    for a in pool:
        if a != exclude and a not in out:
            out.append(a)
        if len(out) >= limit:
            break
    return out
