"""Cảnh khớp nội dung: đạo cụ, bối cảnh, trang phục chỉ lấy từ lời của chính cảnh đó.

- `prop_ok / stage_ok / costume_ok(tag, text)`: lời có gọi tên thứ đó không (vd. "vua" ->
  vương miện, ngai, cung điện; "kiện", "toà" -> phòng xử án, búa, cán cân;
  "nhà vệ sinh" -> bồn cầu).
- `fit(acting, line, topic, place)`: bỏ đạo cụ / bối cảnh / trang phục mà lời không nhắc; bối cảnh
  không có căn cứ thì về bối cảnh đang dùng (sợi chỉ chung) hoặc studio.
- `check(scenes, topic)`: kiểm miễn phí "khớp nội dung" + hai cảnh liền nhau giống hệt.

Bằng code, không gọi AI. Từ khoá so khớp trên chữ đã bỏ dấu; từ nào bỏ dấu dễ trùng nghĩa khác
("vua"/"vừa", "kiện"/"kiến", "cờ"/"có") thì so trên chữ còn dấu.
"""

from __future__ import annotations

import re
import unicodedata

NEUTRAL_STAGE = "studio"


def fold(text: str) -> str:
    s = unicodedata.normalize("NFD", text.lower().replace("đ", "d"))
    return "".join(ch for ch in s if unicodedata.category(ch) != "Mn")


def _w(p: str) -> str:
    return rf"(?<!\w)(?:{p})(?!\w)"


# Nhân vật hoàng gia: "vua" phải đúng dấu (bỏ dấu thì trùng "vừa")
# Người mang vương miện (trang phục) — "triều đình", "cung điện" là nơi chốn, không phải người
_ROYAL_PERSON = (
    r"vua|nhà vua|hoàng đế|nữ hoàng|quốc vương|hoàng thượng|thiên tử|hoàng hậu|công chúa|"
    r"hoàng tử|bệ hạ|vương miện"
)
_ROYAL_RAW = _ROYAL_PERSON + r"|triều đình"
_COURT_RAW = (
    r"kiện|kiện tụng|khởi kiện|tòa|toà|tòa án|toà án|phiên tòa|phiên toà|thẩm phán|xét xử|"
    r"xử án|bị cáo|nguyên đơn|luật sư|hầu tòa|hầu toà|bồi thường"
)
_TOILET = (
    r"nha ve sinh|di ve sinh|toilet|wc|bo xi|nha xi|bon cau|di tieu|di cau|di ngoai|"
    r"giai quyet noi buon"
)
_CAN = r"nap lon|bat nap|khui lon|lon nuoc|lon bia|lon soda|lon coca|nuoc ngot dong lon"

# tag -> (mẫu trên chữ đã bỏ dấu, mẫu trên chữ còn dấu)
PROP_WORDS: dict[str, tuple[str, str]] = {
    "sun": (r"mat troi|phoi nang|tam nang|nang gat|nang som|chong nang", ""),
    "lounger": (r"ghe nam|ghe xep|bai bien|phoi nang|tam nang", ""),
    "sunglasses": (r"kinh ram|kinh mat|chong nang|phoi nang|bai bien", ""),
    "bed": (
        r"giuong|ngu|giac ngu|di ngu|nam ngu|chan goi|mat ngu|nam vien|nhap vien|benh nhan",
        "",
    ),
    "dumbbell": (r"ta tay|tap ta|qua ta|gym|ta don|tap the hinh", ""),
    "food": (r"mon an|do an|bua sang|bua trua|bua toi|an vat|com|banh|pho|bun|chao", r"ăn"),
    "water": (r"nuoc|uong|binh nuoc|ly nuoc|coc nuoc|khat|giu nhiet", ""),
    "pot": (r"noi|nau|nau an|nha bep|vao bep|chien|luoc|xao", r"bếp"),
    "book": (r"sach|nhat ky|truyen|cuon so|so tay|doc sach|vo ghi|tap vo|thu vien", ""),
    "phone": (r"dien thoai|app|ung dung|nhan tin|zalo|facebook|tin nhan|goi dien|mang xa hoi", ""),
    "bag": (r"tui|xach|ba lo|mua sam|tui xach", r"chợ"),
    "cart": (r"xe day|gio hang|sieu thi|mua sam", r"chợ"),
    "gift": (r"qua|hop qua|mo hop|unbox|giao hang|nhan hang|goi hang|kien hang", ""),
    "umbrella": (r"cai o|chiec o|cai du|chiec du|troi mua|con mua|mua to|mua rao|ao mua", r"mưa"),
    "broom": (r"choi|quet nha|quet don|don dep|lau nha|lau chui", ""),
    "towel": (r"khan tam|khan|goi dau", r"tắm"),
    "desk": (r"ban hoc|ban lam viec|ban giay|hoc bai|lam viec|van phong", r"bàn"),
    "laptop": (r"laptop|may tinh|may vi tinh|lam viec|van phong", ""),
    "coins": (
        r"tien|tiet kiem|dong xu|\d+ ?(?:k|nghin|ngan|trieu|ty)|giam gia|khuyen mai|vi tien|"
        r"tra gia",
        # "đồng" chỉ là tiền khi đi với số / tiền xu ("ra đồng", "cánh đồng" là ruộng)
        r"(?:\d|nghìn|ngàn|triệu|tỷ|trăm|chục|mươi|mười) đồng|đồng (?:tiền|xu|bạc)",
    ),
    "clock": (r"dong ho|tre gio|di muon|den muon|bao thuc|gio hen|dung gio", ""),
    "map": (r"ban do|so do|chien dich|mat tran|toa do|tien quan|duong di|lo trinh", ""),
    "vehicle": (r"xe tang|o to|xe hoi|doan xe|thiet giap|xe may|xe buyt|xe tai|xe", ""),
    "gate": (r"canh cong|hang rao", r"cổng"),
    "flag": (r"la co|cam co|keo co|treo co|quoc ky", r"cờ"),
    "throne": (r"ngai vang|ngai vua", _ROYAL_RAW + r"|ngai"),
    "gavel": (r"", _COURT_RAW),
    "scales": (r"can can|cong ly", _COURT_RAW),
    "toilet": (_TOILET, r"xí"),
    "can": (_CAN, r"lon"),
    "scroll": (
        r"chieu chi|sac lenh|thanh chi|cuon giay|ban an|don kien|giay to|hop dong|van ban|thu tay",
        "",
    ),
    # Nông nghiệp & lịch sử: nhiều từ bỏ dấu trùng nghĩa khác (lúa ~ lửa / lừa, liềm ~ liếm,
    # cuốc ~ cuộc, đe ~ đe doạ) nên so trên chữ còn dấu
    "sickle": (r"luoi hai|cai hai", r"liềm|hái lúa|gặt lúa|cắt lúa"),
    "rice": (r"bong lua|bo lua|than lua|thoc", r"lúa|gạo|mạ"),
    "hoe": (r"", r"cái cuốc|cuốc đất|cái cày|cày ruộng|cày bừa|cái bừa|xẻng|cuốc"),
    "pole": (r"don ganh|quang ganh", r"gánh|thúng|quang gánh"),
    "anvil": (r"lo ren|tho ren|ren sat|ren dao|ren liem|cai de", r"rèn"),
    "vase": (r"binh gom|do gom|co vat|hien vat|binh co|gom su", r"gốm"),
    "buffalo": (r"con trau|trau bo|chan trau|trau cay", r"trâu"),
    "stone_tool": (r"da sac|riu da|manh da|do da|thoi ky do da|dao da|cong cu bang da", ""),
    # Sức khoẻ & khoa học: "thuốc" ~ "thuộc", "sốt" ~ "sót" khi bỏ dấu, nên so chữ còn dấu
    "stethoscope": (r"ong nghe|kham benh|di kham|bac si|kham suc khoe", ""),
    "pill": (r"vitamin|khang sinh|thuoc bo", r"thuốc(?! lá)"),
    "thermometer": (r"nhiet ke|cam cum|than nhiet|phat sot", r"sốt|nhiệt độ cơ thể"),
    "mat": (r"tham tap|yoga|gian co|vuon vai|bai tap the duc|tap the duc", ""),
    "flask": (r"thi nghiem|hoa chat|ong nghiem|binh cau|dung dich|phan ung hoa hoc", ""),
    "microscope": (r"kinh hien vi|vi khuan|te bao|vi sinh|vi rut|virus", ""),
    # Tiền bạc
    "cash": (r"tien mat|xap tien|dem tien|tien luong|to tien|coc tien", r"lương|thu nhập"),
    "wallet": (r"vi tien|cai vi|chiec vi|vi da", r"trả tiền|thanh toán"),
    "jars": (r"ngan sach|quy khan cap", r"hũ|chia lương|chia tiền|phần trăm cho|để dành"),
    "chart": (r"bieu do|do thi|co phieu|chung khoan|tang truong|lai kep|sinh loi|lai suat", ""),
    "piggy": (r"ong heo|heo dat|bo ong", ""),
    "calculator": (r"may tinh tien|bam may tinh|tinh toan|tinh tien", ""),
}

STAGE_WORDS: dict[str, tuple[str, str]] = {
    "living_room": (r"phong khach|sofa|o nha|trong nha|tivi|ti vi", ""),
    "kitchen": (r"nha bep|vao bep|nau an|tu lanh|\bninh\b|nuoc dung", r"bếp"),
    "office": (r"van phong|cong ty|cong so|dong nghiep|sep|phong hop|lam viec", ""),
    "outdoor": (
        r"cong vien|ngoai troi|bai co|cay xanh|chay bo|di bo|goc bang|san truong|khu vuon|vuon|"
        r"tam nang|ra ngoai|bau troi|hoang hon|binh minh|troi xanh",
        "",
    ),
    "classroom": (
        r"lop hoc|truong hoc|thay giao|co giao|hoc sinh|bang den|hoc bai|lop|hoc tap|on thi|"
        r"phong thi|di thi|bai thi|lam bai|sinh vien|de thi|mua thi",
        r"thi|thi cử|kiểm tra",
    ),
    "shop": (r"cua hang|shop|tiem|quay hang|cua tiem", ""),
    "beach": (r"bai bien|di bien|tam bien|phoi nang|bien", ""),
    "bedroom": (r"phong ngu|giuong|di ngu|ngu", ""),
    "gym": (
        r"gym|phong tap|tap ta|muc ta|nang ta|qua ta|tap luyen|tap the hinh|len co|tang co",
        "",
    ),
    "supermarket": (r"sieu thi|mua sam|di cho", r"chợ"),
    "rain": (r"troi mua|con mua|mua to|mua rao", r"mưa"),
    "night": (r"ban dem|nua dem|khuya|dem khuya|toi muon", r"đêm|tối"),
    # "tắm nắng" / "tắm biển" là ngoài trời, không phải nhà tắm
    "bathroom": (_TOILET + r"|phong tam|nha tam", r"tắm(?! nắng| biển| mưa)|xí"),
    "street": (r"duong pho|tren duong|nga tu|via he|xe co|ra duong", r"phố"),
    "palace": (r"cung dien|hoang cung|kinh thanh|ngai vang|cung dinh", _ROYAL_RAW),
    "courtroom": (r"", _COURT_RAW),
    "rice_field": (
        r"ruong|canh dong|dong lua|nong dan|nha nong|cay lua|gat lua|mua gat|mua vu",
        r"lúa|ruộng|cánh đồng|đồng lúa",
    ),
    "village": (r"lang que|nong thon|xom lang|luy tre|san dinh|gieng lang|mai ra", r"làng|xóm|quê"),
    "museum": (r"bao tang|co vat|hien vat|khao co|di chi|trung bay|di vat", ""),
    "hospital": (
        r"benh vien|phong kham|bac si|y ta|nam vien|nhap vien|cap cuu|kham benh|di kham",
        "",
    ),
    "lab": (
        r"phong thi nghiem|thi nghiem|nha khoa hoc|kinh hien vi|hoa chat|ong nghiem",
        "",
    ),
    "bank": (
        r"ngan hang|so tiet kiem|gui tiet kiem|\batm\b|the tin dung|vay tien|lai suat|"
        r"gui tien",
        "",
    ),
    "market": (r"hang rong|sap hang|ba ban hang", r"chợ|sạp|mặc cả|trả giá"),
    "workshop": (r"lo ren|tho ren|ren sat|ren dao|ren liem", r"rèn|xưởng|lò rèn"),
}

# Đồ vật gắn với nội dung riêng: câu gọi tên là vẽ, dù hành động là gì
NAMED_PROPS: dict[str, tuple[str, str]] = {
    "sickle": PROP_WORDS["sickle"],
    "buffalo": PROP_WORDS["buffalo"],
    "stone_tool": PROP_WORDS["stone_tool"],
    "vase": (r"binh gom|co vat|binh co", r"gốm"),
    "throne": (r"ngai vang|ngai vua", r"ngai"),
    "toilet": (_TOILET, ""),
    "can": (_CAN, ""),
    "scroll": (r"chieu chi|sac lenh|thanh chi|don kien|ban an", ""),
    "map": (r"ban do|so do", ""),
}

COSTUME_WORDS: dict[str, tuple[str, str]] = {
    "crown": (r"", _ROYAL_PERSON),
    "glasses": (r"deo kinh|cap kinh|kinh can", ""),
}

PROP_LABEL = {
    "sun": "mặt trời",
    "lounger": "ghế nằm",
    "sunglasses": "kính râm",
    "bed": "giường",
    "dumbbell": "tạ",
    "food": "đồ ăn",
    "water": "nước",
    "pot": "nồi",
    "book": "sách",
    "phone": "điện thoại",
    "bag": "túi",
    "cart": "xe đẩy",
    "gift": "hộp quà",
    "umbrella": "ô",
    "broom": "chổi",
    "towel": "khăn",
    "desk": "bàn",
    "laptop": "máy tính",
    "coins": "tiền xu",
    "clock": "đồng hồ",
    "map": "bản đồ",
    "vehicle": "xe",
    "gate": "cổng",
    "flag": "cờ",
    "throne": "ngai vàng",
    "gavel": "búa xử án",
    "scales": "cán cân",
    "toilet": "bồn cầu",
    "can": "lon nước",
    "sickle": "liềm",
    "rice": "bó lúa",
    "hoe": "cuốc",
    "pole": "đòn gánh",
    "anvil": "đe rèn",
    "vase": "bình gốm",
    "buffalo": "con trâu",
    "stone_tool": "rìu đá",
    "stethoscope": "ống nghe",
    "pill": "viên thuốc",
    "thermometer": "nhiệt kế",
    "mat": "thảm tập",
    "flask": "bình thí nghiệm",
    "microscope": "kính hiển vi",
    "cash": "xấp tiền",
    "wallet": "ví tiền",
    "jars": "hũ chia tiền",
    "chart": "biểu đồ",
    "piggy": "ống heo",
    "calculator": "máy tính tiền",
    "scroll": "cuộn giấy",
}
COSTUME_LABEL = {"crown": "vương miện", "glasses": "kính"}

_CACHE: dict[str, tuple[re.Pattern | None, re.Pattern | None]] = {}


def _rx(table: dict[str, tuple[str, str]], tag: str) -> tuple[re.Pattern | None, re.Pattern | None]:
    key = f"{id(table)}:{tag}"
    if key not in _CACHE:
        folded, raw = table.get(tag, ("", ""))
        _CACHE[key] = (
            re.compile(_w(folded)) if folded else None,
            re.compile(_w(raw)) if raw else None,
        )
    return _CACHE[key]


def _hit(table: dict[str, tuple[str, str]], tag: str, text: str) -> bool:
    f, r = _rx(table, tag)
    return bool((f and f.search(fold(text))) or (r and r.search(text.lower())))


def prop_ok(tag: str, text: str) -> bool:
    return _hit(PROP_WORDS, tag, text)


def stage_ok(tag: str, text: str) -> bool:
    return tag == NEUTRAL_STAGE or _hit(STAGE_WORDS, tag, text)


def costume_ok(tag: str, text: str) -> bool:
    return _hit(COSTUME_WORDS, tag, text)


# Nơi chốn "giữ" sang câu sau chỉ khi lời nói rõ đang ở đó (nhắc vụ kiện chưa phải đang ở toà)
PLACE_WORDS: dict[str, tuple[str, str]] = {
    **STAGE_WORDS,
    "courtroom": (r"", r"tòa án|toà án|phiên tòa|phiên toà|xét xử|thẩm phán|hầu tòa|hầu toà"),
}


def named_stage(text: str) -> str | None:
    """Nơi chốn mà lời nói rõ (đầu tiên theo vị trí trong câu); không có thì None."""
    best: tuple[int, str] | None = None
    for tag in PLACE_WORDS:
        f, r = _rx(PLACE_WORDS, tag)
        for rx, src in ((f, fold(text)), (r, text.lower())):
            m = rx.search(src) if rx else None
            if m and (best is None or m.start() < best[0]):
                best = (m.start(), tag)
    return best[1] if best else None


def named_costume(text: str) -> str | None:
    return next((c for c in COSTUME_WORDS if costume_ok(c, text)), None)


def effective(acting: dict, spec: dict) -> tuple[str, list[str], str | None]:
    """Thứ thật sự hiện trên hình: bối cảnh, đạo cụ, trang phục (thiếu thì theo hành động)."""
    stage = acting.get("setting") or spec.get("stage") or NEUTRAL_STAGE
    props = acting["props"] if isinstance(acting.get("props"), list) else spec.get("props", [])
    costume = acting.get("costume") or spec.get("costume")
    return stage, list(props), costume


def fit(
    acting: dict,
    spec: dict,
    line: str,
    topic: str = "",
    place: str | None = None,
    video: str = "",
    home: str | None = None,
) -> dict:
    """Chỉ giữ thứ mà lời cảnh (hoặc chủ đề cả video) gọi tên. Ghi rõ bối cảnh và đạo cụ vào
    hoạt cảnh để video dựng đúng như vậy (danh sách đạo cụ rỗng = không đạo cụ).

    `place`: nơi gọi tên ở câu này hoặc câu trước; cảnh trung tính đứng luôn ở đó (liền mạch).
    `video`: lời cả video — nền nhẹ hợp nội dung cả video được giữ (không ép về studio).
    `home`: nền nhẹ cả video nói tới nhiều nhất, dùng cho cảnh trung tính thay cho studio trống."""
    ctx = f"{line} {topic}"
    stage, props, costume = effective(acting, spec)
    out = dict(acting)
    if not stage_allowed(stage, line, topic, place, video):
        stage = place or home or NEUTRAL_STAGE
    elif stage == NEUTRAL_STAGE:
        stage = place or home or NEUTRAL_STAGE
    out["setting"] = stage
    kept = [p for p in props if prop_ok(p, ctx)]
    # Đồ vật đặc trưng mà chính câu gọi tên thì vẽ thêm (vd. "ngồi trên ngai vàng" -> ngai)
    kept += [p for p in NAMED_PROPS if p not in kept and _hit(NAMED_PROPS, p, line)][:2]
    out["props"] = kept[:4]
    # Trang phục chỉ khi chính câu này nói tới nhân vật đó (không mặc vương miện cả video)
    costume = costume if costume and costume_ok(costume, line) else named_costume(line)
    if costume:
        out["costume"] = costume
    else:
        out.pop("costume", None)
    return out


# Bối cảnh "nặng" (cung điện, toà, nhà tắm, đêm, mưa, biển) chỉ hiện khi chính câu / câu trước nói
# tới; nền nhẹ (bếp, lớp, văn phòng, ngoài trời…) chỉ cần hợp nội dung cả video.
LOUD_STAGES = frozenset({"palace", "courtroom", "bathroom", "night", "rain", "beach"})
# Thời gian / thời tiết: chỉ ở đúng câu nói tới, không kéo sang câu sau
NO_CARRY = frozenset({"night", "rain"})
_LIST_LINE = re.compile(
    r"^\W*(thu (nhat|hai|ba|tu|nam|sau)|dau tien|tiep theo|cuoi cung|meo (so )?\d|"
    r"buoc (so )?\d|so \d|\d+[.)])"
)


def is_list(lines: list[str]) -> bool:
    """Video dạng liệt kê / mẹo: mỗi ý độc lập, nơi chốn không kéo sang ý sau."""
    return sum(1 for x in lines if _LIST_LINE.search(fold(x))) >= 2


def carried_place(lines: list[str], i: int, carry: bool = True) -> str | None:
    """Bối cảnh gần nhất được gọi tên ở câu này hoặc các câu trước (nơi chốn giữ tới khi đổi).
    `carry=False` (video liệt kê): chỉ nơi chốn của chính câu này."""
    for j in range(i, -1 if carry else i - 1, -1):
        st = named_stage(lines[j])
        if st and (j == i or st not in NO_CARRY):
            return st
        if st:
            return None
        if _TIME_SHIFT.search(fold(lines[j])[:60]):
            return None  # chuyện sang thời điểm khác: nơi chốn cũ không còn
    return None


def stage_allowed(
    stage: str,
    line: str,
    topic: str = "",
    place: str | None = None,
    video: str = "",
    home: str | None = None,
) -> bool:
    """Bối cảnh được vẽ khi: câu này (hoặc nơi đang ở) nói tới, chủ đề nói tới, là nền nhẹ hợp
    nội dung cả video (AI / hành động chọn lớp học cho bài về thi cử...), hoặc là nền chung của
    video (xem action_home)."""
    if stage == NEUTRAL_STAGE or stage_ok(stage, line) or stage_ok(stage, topic):
        return True
    if (place and stage == place) or (home and stage == home and stage not in LOUD_STAGES):
        return True
    return stage not in LOUD_STAGES and bool(video) and stage_ok(stage, video)


def action_home(actings: list[dict | None], specs: dict[str, dict]) -> str | None:
    """Nền nhẹ mà chính các hành động cụ thể của video gợi ra (đếm tiền, chia lương -> ngân hàng;
    gặt, cấy -> ruộng lúa): cần ít nhất 2 cảnh, chỉ hành động có đạo cụ (không tính nghĩ / kể),
    không lấy nền "ồn" (cung điện, toà án, đêm...) — những nền đó vẫn phải được lời gọi tên."""
    count: dict[str, int] = {}
    for a in actings:
        spec = specs.get((a or {}).get("action", ""), {})
        stage = spec.get("stage")
        if spec.get("props") and stage and stage != NEUTRAL_STAGE and stage not in LOUD_STAGES:
            count[stage] = count.get(stage, 0) + 1
    if not count:
        return None
    best = max(count, key=lambda k: count[k])
    return best if count[best] >= 2 else None


def topic_stage(lines: list[str], topic: str = "") -> str | None:
    """Nền nhẹ mà cả video nói tới nhiều nhất (cho cảnh không gọi tên nơi nào), không thì None."""
    count: dict[str, int] = {}
    for x in [topic, *lines]:
        for tag in STAGE_WORDS:
            if tag not in LOUD_STAGES and stage_ok(tag, x):
                count[tag] = count.get(tag, 0) + 1
    # ít nhất 2 câu nói tới (một câu "ngủ đủ giấc" chưa biến cả video thành phòng ngủ)
    best = max(count, key=lambda t: count[t]) if count else None
    return best if best and count[best] >= 2 else None


# ---------- Chuyển cảnh ----------

_TIME_SHIFT = re.compile(
    _w(
        r"hom sau|sang hom sau|ngay hom sau|toi hom do|dem hom do|vai ngay sau|mot thoi gian sau|"
        r"nhieu nam sau|vai nam sau|tuan sau|thang sau|nam sau|mot luc sau|sau do|trong khi do|"
        r"cung luc do|ngay xua|nam \d{3,4}|thuo ay|luc ay|den nay|ngay nay|hien nay|tro lai"
    )
)


def transition_for(prev: dict | None, cur: dict, line: str, role_change: bool, last: bool) -> str:
    """Cắt thẳng trong cùng một nhịp; nhẹ hơn chỉ khi đổi chủ đề / thời gian / nơi chốn.

    - đổi thời gian ("hôm sau", "năm 1998", "sau đó") -> mờ dần qua đen (fade)
    - đổi nơi chốn (bối cảnh khác cảnh trước) -> lướt ngang (slide)
    - vào phần mới (mở đầu -> thân bài, vào cảnh kết) -> zoom nhẹ (zoom)
    - còn lại -> cắt thẳng (cut)
    """
    if prev is None:
        return "cut"
    if _TIME_SHIFT.search(fold(line)[:60]):
        return "fade"
    if prev.get("setting") and cur.get("setting") and prev["setting"] != cur["setting"]:
        return "slide"
    if role_change or last:
        return "zoom"
    return "cut"


# ---------- Kiểm miễn phí ----------


def check(scenes: list[dict], topic: str = "", specs: dict[str, dict] | None = None) -> dict:
    """Mỗi cảnh: {narration, acting (dict|None), template, transition, speaker?}.

    problems (chặn, theo từng cảnh): đạo cụ / bối cảnh / trang phục mà lời cảnh không gọi tên.
    warnings (không chặn): hai cảnh liền nhau cùng kiểu chuyển cảnh và bố cục gần như y hệt.
    """
    specs = specs or {}
    lines = [str(s.get("narration") or "") for s in scenes]
    video = f"{' '.join(lines)} {topic}"
    carry = not is_list(lines)
    home = topic_stage(lines, topic) or action_home([s.get("acting") for s in scenes], specs)
    problems: list[dict] = []
    warnings: list[dict] = []
    for i, s in enumerate(scenes):
        acting = s.get("acting")
        if not acting:
            continue
        spec = specs.get(acting.get("action", ""), {})
        stage, props, costume = effective(acting, spec)
        line, ctx = lines[i], f"{lines[i]} {topic}"
        place = carried_place(lines, i, carry)

        def flag(kind: str, tag: str, label: str, why: str, i: int = i, line: str = line) -> None:
            problems.append(
                {
                    "part": "visual",
                    "part_label": "Khớp nội dung",
                    "reason": f'{kind} "{label}" ({tag}): {why}',
                    "index": i,
                    "line": line,
                    "gate": True,
                    "tag": tag,
                }
            )

        for p in props:
            if not prop_ok(p, ctx):
                flag("Đạo cụ", p, PROP_LABEL.get(p, p), "lời cảnh này không nhắc tới")
        if not stage_allowed(stage, line, topic, place, video, home):
            flag("Bối cảnh", stage, stage, "lời cảnh này (và các câu trước) không nói tới nơi này")
        if costume and not costume_ok(costume, line):
            flag(
                "Trang phục",
                costume,
                COSTUME_LABEL.get(costume, costume),
                "câu này không nói tới nhân vật mặc nó",
            )
    for i in range(1, len(scenes)):
        a, b = scenes[i - 1], scenes[i]
        if _layout(a, specs) == _layout(b, specs) and (a.get("transition") or "cut") == (
            b.get("transition") or "cut"
        ):
            warnings.append(
                {
                    "part": "flow",
                    "part_label": "Nhịp cảnh",
                    "reason": "Hai cảnh liền nhau cùng kiểu chuyển cảnh và bố cục gần như y hệt: "
                    "đổi hành động, góc máy hoặc chuyển cảnh",
                    "index": i,
                    "line": lines[i],
                    "gate": False,
                }
            )
    return {"problems": problems, "warnings": warnings}


def _layout(s: dict, specs: dict[str, dict]) -> tuple:
    acting = s.get("acting") or {}
    spec = specs.get(acting.get("action", ""), {})
    stage, props, costume = effective(acting, spec) if acting else (None, [], None)
    return (
        s.get("template"),
        s.get("speaker") or "",
        acting.get("action"),
        stage,
        tuple(props),
        costume,
        acting.get("camera"),
    )
