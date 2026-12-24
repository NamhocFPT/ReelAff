"""Thư viện nhân vật + chuỗi video.

Nhân vật là "vector rig" vẽ bằng code (video/src/mascot/Character.tsx): cùng loài, màu, phụ kiện,
biểu cảm -> cùng một hình ở mọi tập. Không dùng ảnh AI, không dùng nhân vật / người thật có sẵn.
"""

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
}
ACCESSORIES = {
    "none": "Không",
    "glasses": "Kính",
    "hat": "Mũ phớt",
    "cap": "Mũ lưỡi trai",
    "scarf": "Khăn quàng",
    "bow": "Nơ",
    "headphones": "Tai nghe",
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
        "setting": s.setting,
        "intro": s.intro,
        "outro": s.outro,
        "pillar": s.pillar,
        "stock_mode": s.stock_mode,
        "next_episode": s.next_episode,
        "episodes": count,
        "archived": s.archived,
    }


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
    video.guest_id = video.guest_id or s.guest_id
    video.setting = s.setting or video.setting
    video.title = f"{s.name} · Tập {video.episode}: {video.title}"[:120]
