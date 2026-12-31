"""Thư viện nhân vật + chuỗi video.

Nhân vật là "vector rig" vẽ bằng code (video/src/mascot/Character.tsx): cùng loài, màu, phụ kiện,
biểu cảm -> cùng một hình ở mọi tập. Không dùng ảnh AI, không dùng nhân vật / người thật có sẵn.
"""

import json
import re
import threading
from dataclasses import replace

from sqlmodel import Session, select

from reelaff.models import BrandKit, Character, Series, User, Video, utcnow

SPECIES = {
    "parrot": ("Vẹt", "một chú vẹt hoạt hình"),
    "cat": ("Mèo", "một bé mèo hoạt hình"),
    "dog": ("Cún", "một chú cún hoạt hình"),
    "owl": ("Cú", "một bạn cú hoạt hình đeo vẻ thông thái"),
    "bear": ("Gấu", "một bạn gấu hoạt hình tròn trịa"),
    "robot": ("Robot nhỏ", "một robot nhỏ hoạt hình"),
    "cloud": ("Mây", "một đám mây nhỏ hoạt hình biết nói"),
    "rabbit": ("Thỏ", "một bạn thỏ hoạt hình tai dài"),
    "fox": ("Cáo", "một bạn cáo hoạt hình lanh lợi"),
    "chicken": ("Gà", "một bạn gà hoạt hình có mào đỏ"),
    "penguin": ("Cánh cụt", "một bạn chim cánh cụt hoạt hình"),
    "dino": ("Khủng long", "một bạn khủng long hoạt hình hiền lành"),
    "dolphin": ("Cá heo", "một bạn cá heo hoạt hình vui tính"),
    "stickman": ("Người que", "một người que vẽ tay đơn giản"),
}
HAIRS = {
    "none": "Không tóc",
    "short": "Tóc ngắn",
    "spiky": "Tóc dựng",
    "long": "Tóc dài",
    "bun": "Búi tóc",
    "curly": "Tóc xoăn",
}
ACCESSORIES = {
    "none": "Không",
    "glasses": "Kính",
    "hat": "Mũ phớt",
    "cap": "Mũ lưỡi trai",
    "scarf": "Khăn quàng",
    "bow": "Nơ",
    "headphones": "Tai nghe",
    "crown": "Vương miện",
    "bowtie": "Nơ cổ",
    "flower": "Hoa cài",
}
OUTFITS = {
    "none": "Không",
    "tshirt": "Áo thun",
    "hoodie": "Áo hoodie",
    "apron": "Tạp dề",
    "suit": "Vest",
    "sport": "Đồ thể thao",
    "raincoat": "Áo mưa",
}
EXPRESSIONS = {
    "happy": "Vui vẻ",
    "cheeky": "Tinh nghịch",
    "calm": "Điềm tĩnh",
    "excited": "Hào hứng",
}


def _kit(session: Session, user: User) -> BrandKit:
    return session.exec(select(BrandKit).where(BrandKit.user_id == user.id)).first() or BrandKit(
        user_id=user.id
    )


_DEFAULTS_LOCK = threading.Lock()


def ensure_defaults(session: Session, user: User) -> None:
    """Lần đầu: chuyển vẹt của kênh (Bộ nhận diện) và bạn diễn Mây thành 2 nhân vật đầu tiên.

    Trang gọi nhiều API cùng lúc -> khoá để không tạo trùng hai bộ nhân vật mặc định."""
    if session.exec(select(Character.id).where(Character.user_id == user.id)).first():
        return
    with _DEFAULTS_LOCK:
        session.expire_all()
        if session.exec(select(Character.id).where(Character.user_id == user.id)).first():
            return
        _create_defaults(session, user)


def _create_defaults(session: Session, user: User) -> None:
    kit = _kit(session, user)
    session.add(
        Character(
            user_id=user.id,
            name=kit.mascot_name or "Vẹt",
            species="parrot",
            color=kit.color,
            accent=kit.accent,
            personality=kit.tone,
            catchphrase=kit.opening,
            voice=kit.default_voice,
            is_host=True,
        )
    )
    session.add(
        Character(
            user_id=user.id,
            name=kit.friend_name or "Mây",
            species="cloud",
            color=kit.friend_color,
            accent="#FFFFFF",
            expression="cheeky",
            personality="Tò mò, hay hỏi lại cho rõ, nói ngắn",
        )
    )
    session.commit()


def characters_of(session: Session, user: User, include_archived: bool = False) -> list[Character]:
    ensure_defaults(session, user)
    stmt = select(Character).where(Character.user_id == user.id)
    if not include_archived:
        stmt = stmt.where(Character.archived == False)  # noqa: E712
    return list(session.exec(stmt.order_by(Character.id)).all())


def owned_character(session: Session, user: User, cid: int | None) -> Character | None:
    if cid is None:
        return None
    ch = session.get(Character, cid)
    return ch if ch and ch.user_id == user.id else None


def default_host(session: Session, user: User) -> Character:
    chars = characters_of(session, user)
    return next((c for c in chars if c.is_host), None) or chars[0]


def stickman_host(session: Session, user: User) -> Character:
    """Người que đầu tiên của tài khoản; chưa có thì tạo một nhân vật "Que" (không đổi người dẫn
    mặc định của kênh)."""
    found = next((c for c in characters_of(session, user) if c.species == "stickman"), None)
    if found is not None:
        return found
    ch = Character(
        user_id=user.id,
        name="Que",
        species="stickman",
        color="#1F2937",
        accent="#E63946",
        hair="short",
        expression="cheeky",
        personality="Kể chuyện nhanh, hài hước, hay vẽ minh hoạ lên bảng",
    )
    session.add(ch)
    session.commit()
    session.refresh(ch)
    return ch


def set_host(session: Session, user: User, ch: Character) -> None:
    for other in characters_of(session, user, include_archived=True):
        if other.is_host != (other.id == ch.id):
            other.is_host = other.id == ch.id
            other.updated_at = utcnow()
            session.add(other)
    session.commit()


def character_out(ch: Character) -> dict:
    return {
        "id": ch.id,
        "name": ch.name,
        "species": ch.species,
        "species_label": SPECIES.get(ch.species, ("?", ""))[0],
        "color": ch.color,
        "accent": ch.accent,
        "accessory": ch.accessory,
        "expression": ch.expression,
        "personality": ch.personality,
        "catchphrase": ch.catchphrase,
        "voice": ch.voice,
        "outfit": ch.outfit,
        "outfit_color": ch.outfit_color,
        "hair": ch.hair if ch.hair in HAIRS else "none",
        "is_host": ch.is_host,
        "archived": ch.archived,
    }


def rig_props(ch: Character | None, show: bool = True) -> dict | None:
    """Thông số vẽ nhân vật cho Remotion (giống nhau mọi lần -> nhất quán qua các tập)."""
    if ch is None:
        return None
    return {
        "name": ch.name[:40],
        "color": ch.color,
        "accent": ch.accent,
        "species": ch.species,
        "accessory": ch.accessory,
        "expression": ch.expression,
        "outfit": ch.outfit if ch.outfit in OUTFITS else "none",
        "outfitColor": ch.outfit_color,
        "hair": ch.hair if ch.hair in HAIRS else "none",
        "show": show,
    }


def persona_with(persona, host: Character | None):
    """Prompt AI viết theo người dẫn đang chọn (tên, loài, tính cách)."""
    if host is None:
        return persona

    def rename(text: str) -> str:
        # Câu mở/kết mặc định gọi tên vẹt của kênh -> đổi sang tên người dẫn đang chọn
        old = persona.mascot_name
        if not old or old == host.name:
            return text
        return re.sub(rf"(?<!\w){re.escape(old)}(?!\w)", host.name, text)

    return replace(
        persona,
        opening=rename(persona.opening),
        closing=rename(persona.closing),
        mascot_name=host.name,
        mascot_desc=SPECIES.get(host.species, SPECIES["parrot"])[1],
        mascot_style=" ".join(
            x
            for x in (
                host.personality,
                host.catchphrase and f"Câu cửa miệng: “{host.catchphrase}”.",
            )
            if x
        ),
    )


# ---------- Chuỗi (series) ----------


def owned_series(session: Session, user: User, sid: int | None) -> Series | None:
    if sid is None:
        return None
    s = session.get(Series, sid)
    return s if s and s.user_id == user.id else None


def series_out(session: Session, s: Series) -> dict:
    count = len(session.exec(select(Video.id).where(Video.series_id == s.id)).all())
    return {
        "id": s.id,
        "name": s.name,
        "description": s.description,
        "host_id": s.host_id,
        "guest_id": s.guest_id,
        "guest_rotation": rotation_of(s),
        "next_guest_id": series_guest_id(s),
        "setting": s.setting,
        "intro": s.intro,
        "outro": s.outro,
        "pillar": s.pillar,
        "stock_mode": s.stock_mode,
        "next_episode": s.next_episode,
        "kind": s.kind,
        # Một khái niệm Chuỗi, hai kiểu: kể chuyện liền mạch (truyện) / theo chủ đề
        "mode": "story" if s.kind == "story" else "topic",
        "cast_ids": series_cast_ids(s),
        "voices": {str(k): v for k, v in series_voices(s).items()},
        "look": s.look,
        "aspect": s.aspect,
        "episodes": count,
        "archived": s.archived,
    }


def series_voices(s: Series | None) -> dict[int, str]:
    """Giọng cố định của từng nhân vật trong chuỗi (chỉ những người đã đặt riêng)."""
    if s is None:
        return {}
    try:
        raw = json.loads(s.voices_json or "{}")
    except (TypeError, ValueError):
        return {}
    if not isinstance(raw, dict):
        return {}
    out: dict[int, str] = {}
    for k, v in raw.items():
        try:
            if isinstance(v, str) and v:
                out[int(k)] = v
        except (TypeError, ValueError):
            continue
    return out


def series_cast_ids(s: Series) -> list[int]:
    """Nhân vật của chuỗi: người dẫn, bạn diễn, danh sách luân phiên (không trùng)."""
    ids = [s.host_id, s.guest_id, *rotation_of(s)]
    if s.kind == "story":  # kể chuyện liền mạch: cả dàn nhân vật của truyện (2–4 người)
        try:
            cast = json.loads(s.story_json or "{}").get("cast") or []
        except (TypeError, ValueError, AttributeError):
            cast = []
        ids += [int(m.get("character_id") or 0) for m in cast if isinstance(m, dict)]
    return list(dict.fromkeys(i for i in ids if i))


def series_voice(s: Series | None, ch: Character | None) -> str:
    """Giọng của một nhân vật trong chuỗi: giọng chuỗi đặt riêng, không có thì giọng nhân vật."""
    if ch is None:
        return ""
    return series_voices(s).get(ch.id or 0) or ch.voice


def rotation_of(s: Series) -> list[int]:
    try:
        return [int(x) for x in json.loads(s.guest_rotation_json or "[]")]
    except (TypeError, ValueError):
        return []


def series_guest_id(s: Series | None) -> int | None:
    """Bạn diễn của tập sắp tới: luân phiên theo danh sách nếu có, không thì bạn diễn cố định."""
    if s is None:
        return None
    rot = rotation_of(s)
    if rot:
        return rot[(max(1, s.next_episode) - 1) % len(rot)]
    return s.guest_id


def take_episode(session: Session, s: Series) -> int:
    """Lấy số tập tiếp theo và tăng bộ đếm (tập mới thừa hưởng thiết lập của chuỗi)."""
    n = s.next_episode
    s.next_episode = n + 1
    session.add(s)
    return n


def apply_series(video: Video, s: Series | None, session: Session) -> None:
    if s is None:
        return
    video.series_id = s.id
    video.episode = take_episode(session, s)
    video.host_id = video.host_id or s.host_id
    video.guest_id = video.guest_id or series_guest_id(s)
    video.setting = s.setting or video.setting
    video.title = f"{s.name} · Tập {video.episode}: {video.title}"[:120]
    # Giọng cố định của chuỗi thắng giọng chọn lẻ: cùng một nhân vật đọc cùng một giọng mọi tập
    voices = series_voices(s)
    if video.host_id and voices.get(video.host_id):
        video.voice = voices[video.host_id]
    if video.guest_id and voices.get(video.guest_id):
        video.friend_voice = voices[video.guest_id]
    if s.aspect:
        video.aspect = s.aspect


def apply_series_look(video: Video, s: Series | None) -> None:
    """Phong cách hình của chuỗi (đặt sau khi máy tự chọn / mẫu Người que): mọi tập cùng kiểu."""
    if s is not None and s.look:
        video.look = s.look


# ---------- Tạo nhân vật từ mô tả ngắn ----------

_KW_SPECIES = [
    ("cánh cụt", "penguin"),
    ("khủng long", "dino"),
    ("cá heo", "dolphin"),
    ("người que", "stickman"),
    ("que diêm", "stickman"),
    ("stickman", "stickman"),
    ("rô bốt", "robot"),
    ("robot", "robot"),
    ("vẹt", "parrot"),
    ("mèo", "cat"),
    ("cún", "dog"),
    ("chó", "dog"),
    ("gấu", "bear"),
    ("thỏ", "rabbit"),
    ("cáo", "fox"),
    ("gà", "chicken"),
    ("mây", "cloud"),
    ("cú", "owl"),
]
_KW_COLOR = [
    ("xanh lá", "#2BB673"),
    ("xanh dương", "#3A86FF"),
    ("xanh biển", "#3A86FF"),
    ("xanh ngọc", "#2EC4B6"),
    ("vàng", "#FAD85D"),
    ("đỏ", "#E63946"),
    ("cam", "#F4A261"),
    ("hồng", "#FF8FA3"),
    ("tím", "#9B5DE5"),
    ("trắng", "#F1F1F1"),
    ("đen", "#2B2D42"),
    ("nâu", "#A0522D"),
    ("xám", "#9AA0A6"),
    ("xanh", "#3A86FF"),
]
_KW_OUTFIT = [
    ("tạp dề", "apron"),
    ("đầu bếp", "apron"),
    ("nấu ăn", "apron"),
    ("thể thao", "sport"),
    ("gym", "sport"),
    ("chạy bộ", "sport"),
    ("vest", "suit"),
    ("lịch lãm", "suit"),
    ("công sở", "suit"),
    ("hoodie", "hoodie"),
    ("áo mưa", "raincoat"),
    ("áo thun", "tshirt"),
]
_KW_ACC = [
    ("mũ lưỡi trai", "cap"),
    ("vương miện", "crown"),
    ("tai nghe", "headphones"),
    ("nơ cổ", "bowtie"),
    ("kính", "glasses"),
    ("khăn", "scarf"),
    ("hoa", "flower"),
    ("nơ", "bow"),
    ("mũ", "hat"),
]
_KW_EXPR = [
    ("tinh nghịch", "cheeky"),
    ("lém", "cheeky"),
    ("điềm tĩnh", "calm"),
    ("trầm", "calm"),
    ("hào hứng", "excited"),
    ("năng động", "excited"),
    ("sôi nổi", "excited"),
]


def _find(text: str, table: list[tuple[str, str]]) -> list[str]:
    """Các giá trị khớp theo thứ tự xuất hiện trong mô tả (khớp nguyên từ)."""
    hits: list[tuple[int, str]] = []
    taken: list[tuple[int, int]] = []
    for kw, val in table:  # bảng xếp cụm dài trước để "mũ lưỡi trai" thắng "mũ"
        for m in re.finditer(rf"(?<!\w){re.escape(kw)}(?!\w)", text):
            if any(a <= m.start() < b for a, b in taken):
                continue
            taken.append((m.start(), m.end()))
            hits.append((m.start(), val))
    return [v for _, v in sorted(hits)]


def _name_of(description: str) -> str:
    """Tên sau chữ “tên (là)”: các từ viết hoa liền nhau (tối đa 3), không thì 1 từ."""
    m = re.search(r"tên(?: là)?\s+(.+)", description, re.IGNORECASE)
    if not m:
        return ""
    words = [w.strip("“”\"'.,!?") for w in m.group(1).split()]
    words = [w for w in words if w]
    caps = []
    for w in words[:3]:
        if not w[0].isupper():
            break
        caps.append(w)
    return " ".join(caps) if caps else (words[0] if words else "")


def draft_from_text(description: str) -> dict:
    """Không cần AI: đọc từ khoá tiếng Việt -> thông số rig (loài, màu, đồ, phụ kiện, biểu cảm)."""
    text = description.lower()
    species = (_find(text, _KW_SPECIES) or ["parrot"])[0]
    colors = _find(text, _KW_COLOR)
    outfit = (_find(text, _KW_OUTFIT) or ["none"])[0]
    acc = (_find(text, _KW_ACC) or ["none"])[0]
    expr = (_find(text, _KW_EXPR) or ["happy"])[0]
    name = _name_of(description) or SPECIES[species][0]
    color = colors[0] if colors else "#F4A261"
    accent = colors[1] if len(colors) > 1 else ("#2A9D8F" if color != "#2A9D8F" else "#FAD85D")
    return {
        "name": name[:40],
        "species": species,
        "color": color,
        "accent": accent,
        "accessory": acc,
        "expression": expr,
        "outfit": outfit,
        "outfit_color": colors[2] if len(colors) > 2 else "#3A86FF",
        "personality": re.sub(r"https?://\S+|www\.\S+", "", description).strip()[:300],
        "catchphrase": "",
        "voice": "",
    }
