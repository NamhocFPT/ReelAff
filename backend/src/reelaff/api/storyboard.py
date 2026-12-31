"""Phân cảnh: tạo video từ kịch bản, sửa / sắp xếp cảnh, tạo từng cảnh, thử lại, ghép video."""

import dataclasses
import json
import re
import shutil
import unicodedata
from dataclasses import replace as dc_replace
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, field_validator
from sqlmodel import Session, select

from reelaff.api.deps import AppContext, ai_client, claude_client, ctx, current_user, get_session
from reelaff.characters import (
    SPECIES,
    apply_series,
    apply_series_look,
    characters_of,
    default_host,
    owned_character,
    owned_series,
    rig_props,
    series_guest_id,
    stickman_host,
)
from reelaff.editor_tools import TextStyle, pacing_changes
from reelaff.freeform import (
    FREE_TEMPLATES,
    PRODUCT_ONLY,
    SETTINGS,
    free_template,
    has_affiliate,
    split_free,
)
from reelaff.ideas.content import SLOT
from reelaff.jobs.queue import JobQueue
from reelaff.models import (
    AssetMeta,
    BrandKit,
    Character,
    Idea,
    MascotPose,
    Product,
    Reference,
    Scene,
    SceneAsset,
    SceneRole,
    SceneStatus,
    SceneTemplate,
    StockAsset,
    User,
    Video,
    VideoStatus,
    utcnow,
)
from reelaff.products.images import image_url, images_of
from reelaff.storyboard import acting as acting_mod
from reelaff.storyboard.host_names import find_other, swap_name
from reelaff.storyboard.pipeline import (
    ASSEMBLE_JOB,
    BUSY,
    SAFE_NAME,
    SCENE_TAIL_SECONDS,
    _tight_tail,
    effective_duration,
    ordered_scenes,
    queue_scene,
    scene_acting,
    scene_bullets,
    scene_stickers,
    transition,
)
from reelaff.storyboard.sfx import LOOKS
from reelaff.storyboard.split import (
    DEFAULT_POSE,
    MAX_SCENE_SECONDS,
    MIN_SCENE_SECONDS,
    MIN_SCENES,
    SceneDraft,
    clean_bullets,
    estimate_duration,
    scene_cap,
    split_by_beats,
    split_script,
    strip_links,
)
from reelaff.storyboard.style_pick import (
    PACING_LABEL,
    StylePick,
    classify,
    music_has_mood,
    pick_style,
    style_line,
)
from reelaff.tts.engine import PRESET_VOICES

router = APIRouter(prefix="/api", tags=["storyboard"])

ASPECTS = ("9:16", "1:1", "16:9")
IDEAL_RANGE = (15, 20)
ALLOWED_RANGE = (15, 45)


# ---------- Schema ----------


class CreateVideoIn(BaseModel):
    product_id: int | None = None  # None = video nội dung tự do (không cần sản phẩm)
    topic: str = Field(default="", max_length=120)
    setting: str = "studio"
    use_friend: bool = False
    friend_voice: str | None = None
    script: str = Field(min_length=20, max_length=4000)
    voice: str | None = None
    aspect: str = "9:16"
    title: str | None = Field(default=None, max_length=120)
    idea_id: int | None = None  # tạo từ ý tưởng "Vẹt lên ý tưởng"
    caption: str | None = Field(default=None, max_length=1000)  # caption nháp (không link)
    # Thư viện nhân vật / chuỗi: None = người dẫn mặc định, không thuộc chuỗi nào
    host_id: int | None = None
    guest_id: int | None = None
    series_id: int | None = None
    # Mẫu phong cách: "stickman_story" = Người que kể chuyện (bảng trắng vẽ tay + âm thanh,
    # mọi cảnh đều có hoạt cảnh)
    # "auto" = tự chọn phong cách + người dẫn theo nội dung (storyboard/style_pick.py)
    preset: Literal["", "stickman_story", "auto"] = ""
    # Nhạc nền khi tự chọn phong cách: auto = chọn từ Thư viện nhạc theo nội dung, off = không nhạc
    music: Literal["auto", "off"] = "auto"
    # loại nội dung AI đã ghi kèm lúc viết kịch bản (chỉ dùng khi từ khoá không chắc)
    content_kind: str = Field(default="", max_length=12)
    # Quy chế kịch bản: kiểu mở đầu (video sau đổi kiểu), kết quả kiểm, phần sau (tạo ý tưởng)
    hook_type: str = Field(default="", max_length=20)
    rules: dict | None = None
    next_part: dict | None = None  # {title, outline}
    # Theo video mẫu: tách đúng nhịp câu/cảnh gốc (tối đa 24 cảnh) và đọc nhanh rõ
    reference_id: int | None = None
    preserve_beats: bool = False
    speech_rate: float | None = Field(default=None, ge=0.5, le=2.0)

    @field_validator("script")
    @classmethod
    def _no_slots(cls, v: str) -> str:
        if SLOT.search(v):
            raise ValueError(
                "Kịch bản còn chỗ [trong ngoặc vuông]: điền trải nghiệm thật của bạn "
                "hoặc bỏ các chỗ đó trước khi chia cảnh"
            )
        return v

    @field_validator("aspect")
    @classmethod
    def _aspect(cls, v: str) -> str:
        if v not in ASPECTS:
            raise ValueError("Tỉ lệ khung hình chỉ nhận 9:16, 1:1 hoặc 16:9")
        return v

    @field_validator("setting")
    @classmethod
    def _setting(cls, v: str) -> str:
        if v not in SETTINGS:
            raise ValueError("Bối cảnh không hợp lệ")
        return v


class ResplitIn(BaseModel):
    script: str = Field(min_length=20, max_length=4000)


class StickerIn(BaseModel):
    text: str = Field(min_length=1, max_length=40)
    x: float = Field(default=50, ge=0, le=100)
    y: float = Field(default=30, ge=0, le=100)
    size: float = Field(default=1, ge=0.5, le=3)


class SceneIn(BaseModel):
    narration: str | None = Field(default=None, max_length=400)
    caption: str | None = Field(default=None, max_length=80)
    visual: str | None = Field(default=None, max_length=300)
    asset: SceneAsset | None = None
    icon: str | None = Field(default=None, max_length=8)
    image: str | None = Field(default=None, max_length=40)  # "" = dùng ảnh chính
    duration: float | None = Field(default=None, ge=1.0, le=12.0)
    template: SceneTemplate | None = None
    pose: MascotPose | None = None
    bullets: list[str] | None = Field(default=None, max_length=3)
    speaker: str | None = Field(default=None, pattern="^(mascot|friend|narrator|c[0-9]+)$")
    stickers: list[StickerIn] | None = Field(default=None, max_length=4)
    acting: dict | None = None  # hoạt cảnh; null = tắt (đứng nói)
    transition: str | None = Field(default=None, pattern="^(cut|fade|slide|zoom|wipe)$")
    text_style: TextStyle | None = None
    approved: bool | None = None

    @field_validator("bullets")
    @classmethod
    def _bullets(cls, v: list[str] | None) -> list[str] | None:
        if v is None:
            return v
        if any(len(b) > 80 for b in v):
            raise ValueError("Mỗi gạch đầu dòng tối đa 80 ký tự")
        return list(clean_bullets(v))

    @field_validator("narration")
    @classmethod
    def _narration(cls, v: str | None) -> str | None:
        if v is not None and not v.strip():
            raise ValueError("Lời đọc không được để trống")
        return v.strip() if v else v


class AddSceneIn(BaseModel):
    after_id: int | None = None
    narration: str = Field(default="Câu thoại mới.", min_length=1, max_length=400)


class ReorderIn(BaseModel):
    scene_ids: list[int]


class VideoSettingsIn(BaseModel):
    voice: str | None = None
    aspect: str | None = None
    setting: str | None = None
    use_friend: bool | None = None
    friend_voice: str | None = None
    host_id: int | None = None
    product_id: int | None = None  # gắn sản phẩm -> dòng công khai + lời mời xem link quay lại
    detach_product: bool = False  # bỏ sản phẩm -> thành video nội dung tự do
    look: str | None = None  # color | mono | whiteboard | paint
    sfx: bool | None = None
    speech_rate: float | None = Field(default=None, ge=0.5, le=2.0)


# ---------- Truy cập ----------


def owned_video(session: Session, user: User, video_id: int) -> tuple[Video, Product | None]:
    """Video của tài khoản: qua chủ sản phẩm, hoặc user_id (video nội dung tự do)."""
    video = session.get(Video, video_id)
    product = session.get(Product, video.product_id) if video and video.product_id else None
    owner = product.user_id if product else (video.user_id if video else None)
    if video is None or owner != user.id or video.deleted_at is not None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy video")
    return video, product


def owned_scene(session: Session, user: User, scene_id: int) -> tuple[Scene, Video]:
    scene = session.get(Scene, scene_id)
    if scene is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy cảnh")
    video, _ = owned_video(session, user, scene.video_id)
    return scene, video


def _conflict(msg: str) -> HTTPException:
    return HTTPException(status.HTTP_409_CONFLICT, msg)


def ensure_editable(session: Session, video: Video) -> list[Scene]:
    """Không sửa cấu trúc khi đang tạo cảnh hoặc dựng video cuối."""
    scenes = ordered_scenes(session, video.id)
    if video.status == VideoStatus.RENDERING:
        raise _conflict("Video đang được dựng, đợi xong rồi sửa")
    if any(s.status in BUSY for s in scenes):
        raise _conflict("Có cảnh đang được tạo, đợi xong rồi sửa")
    if video.status not in (
        VideoStatus.DRAFT,
        VideoStatus.FAILED,
        VideoStatus.PENDING_REVIEW,
        VideoStatus.REJECTED,
    ):
        raise _conflict(f"Video đã ở trạng thái {video.status}, không sửa phân cảnh được nữa")
    return scenes


def _renumber(session: Session, scenes: list[Scene]) -> None:
    for i, s in enumerate(scenes):
        s.position = i
        session.add(s)


def _reset_outputs(scene: Scene) -> None:
    """Nội dung cảnh đổi -> kết quả cũ không còn đúng: về bản nháp, cần duyệt lại."""
    if scene.status in (SceneStatus.DONE, SceneStatus.FAILED):
        transition(scene, SceneStatus.DRAFT)
    scene.audio_path = scene.audio_duration = scene.timing_json = scene.preview_path = None
    scene.timing_source = None
    scene.error = None
    scene.approved = False


def _reset_preview(scene: Scene) -> None:
    """Chỉ đổi phần hình: giữ giọng đọc + phụ đề, cần dựng lại ảnh xem trước và duyệt lại."""
    if scene.status in (SceneStatus.DONE, SceneStatus.FAILED):
        transition(scene, SceneStatus.DRAFT)
    scene.preview_path = None
    scene.error = None
    scene.approved = False


def _back_to_draft(video: Video) -> None:
    if video.status in (VideoStatus.PENDING_REVIEW, VideoStatus.FAILED, VideoStatus.REJECTED):
        video.status = VideoStatus.DRAFT
        video.render_path = None


def plan_drafts(
    drafts: list[SceneDraft], has_product: bool, topic: str = "", recent: tuple[str, ...] = ()
) -> list[tuple[dict | None, str]]:
    """Hoạt cảnh (chỉ hình mà lời gọi tên) + chuyển cảnh theo mạch cho các cảnh vừa chia."""
    actings = direct_drafts(drafts, has_product, topic, recent)
    rows = [{"narration": d.narration, "caption": d.caption, "role": d.role} for d in drafts]
    return list(zip(actings, acting_mod.plan_transitions(rows, actings), strict=True))


def recent_actions(session: Session, user_id: int, exclude: int | None = None) -> tuple[str, ...]:
    """Hành động của video gần nhất (khác video đang làm) — để video sau không lặp bộ cũ."""
    q = select(Video.id).where(Video.user_id == user_id, Video.deleted_at.is_(None))  # type: ignore[union-attr]
    if exclude:
        q = q.where(Video.id != exclude)
    last = session.exec(q.order_by(Video.id.desc()).limit(1)).first()  # type: ignore[union-attr]
    if last is None:
        return ()
    out: list[str] = []
    for raw in session.exec(select(Scene.acting_json).where(Scene.video_id == last)).all():
        try:
            a = json.loads(raw or "null")
        except ValueError:
            continue
        if isinstance(a, dict) and a.get("action"):
            out.append(str(a["action"]))
    return tuple(dict.fromkeys(out))


def direct_drafts(
    drafts: list[SceneDraft], has_product: bool, topic: str = "", recent: tuple[str, ...] = ()
) -> list[dict | None]:
    """Chọn hoạt cảnh cho các cảnh vừa chia (AI gợi ý + luật từ khoá + chống lặp)."""
    rows = [
        {
            "narration": d.narration,
            "caption": d.caption,
            "visual": d.visual,
            "role": d.role,
            "template": d.template or SceneTemplate.SAN_PHAM,
            "asset": d.asset,
            "acting": d.acting,
        }
        for d in drafts
    ]
    return acting_mod.direct(rows, has_product, topic, recent)


def _scene_from_draft(
    video_id: int, i: int, d: SceneDraft, acting: dict | None = None, transition: str = "cut"
) -> Scene:
    return Scene(
        video_id=video_id,
        position=i,
        role=d.role,
        narration=d.narration,
        caption=d.caption,
        visual=d.visual,
        asset=d.asset,
        icon=d.icon,
        duration=d.duration,
        template=d.template or SceneTemplate.SAN_PHAM,
        # Tư thế trùng mặc định của mẫu -> để trống, đổi mẫu sau này tự đổi tư thế theo
        pose=d.pose if d.pose != DEFAULT_POSE[d.template or SceneTemplate.SAN_PHAM] else None,
        bullets_json=json.dumps(list(d.bullets), ensure_ascii=False),
        speaker=d.speaker,
        acting_json=json.dumps(acting, ensure_ascii=False) if acting else None,
        transition=transition,
    )


# ---------- Kết quả ----------


def media_url(video_id: int, name: str | None) -> str | None:
    return f"/api/videos/{video_id}/media/{name}" if name else None


def download_url(video: Video) -> str | None:
    return f"/api/videos/{video.id}/download" if video.render_path else None


def ascii_slug(text: str, limit: int = 50) -> str:
    """Tên file không dấu cho Content-Disposition: "Bình giữ nhiệt" -> "binh-giu-nhiet"."""
    text = text.replace("đ", "d").replace("Đ", "D")
    text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")[:limit].strip("-") or "video"


def background_out(session: Session | None, s: Scene) -> dict | None:
    asset = session.get(StockAsset, s.background_id) if session and s.background_id else None
    if asset is None:
        return None
    return {
        "id": asset.id,
        "provider": asset.provider,
        "kind": asset.kind,
        "url": f"/api/stock/files/{asset.file_name}",
        "author": asset.author,
        "author_url": asset.author_url,
        "page_url": asset.page_url,
        "license": asset.license,
    }


def scene_out(s: Scene, session: Session | None = None, tail: float = SCENE_TAIL_SECONDS) -> dict:
    elapsed = None
    if s.started_at:
        end = s.finished_at or utcnow()
        start = s.started_at if s.started_at.tzinfo else s.started_at.replace(tzinfo=end.tzinfo)
        end = end if end.tzinfo else end.replace(tzinfo=start.tzinfo)
        elapsed = round((end - start).total_seconds(), 1)
    return {
        "id": s.id,
        "position": s.position,
        "role": s.role,
        "narration": s.narration,
        "caption": s.caption,
        "visual": s.visual,
        "asset": s.asset,
        "icon": s.icon,
        "image": s.image,
        "duration": s.duration,
        "template": s.template,
        "pose": s.pose or DEFAULT_POSE[s.template],
        "pose_is_default": s.pose is None,
        "bullets": scene_bullets(s),
        "stickers": scene_stickers(s),
        "acting": scene_acting(s),
        "transition": s.transition or "cut",
        "text_style": json.loads(s.text_style_json) if s.text_style_json else None,
        "words": json.loads(s.timing_json) if s.timing_json else [],
        "speaker": s.speaker,
        "background": background_out(session, s),
        "effective_duration": effective_duration(s, tail),
        "approved": s.approved,
        "status": s.status,
        "error": s.error,
        "attempts": s.attempts,
        "audio_url": media_url(s.video_id, s.audio_path),
        "audio_duration": s.audio_duration,
        "timing_source": s.timing_source,
        "preview_url": media_url(s.video_id, s.preview_path),
        "elapsed_seconds": elapsed,
        "updated_at": s.updated_at,
    }


def _with_flags(rows: list[dict], vis: dict) -> list[dict]:
    """Gắn lỗi "khớp nội dung" vào đúng cảnh (Cần sửa chỉ ở cảnh đó)."""
    for r in rows:
        r["visual_flags"] = []
    for p in vis["problems"]:
        i = p.get("index")
        if i is not None and i < len(rows):
            rows[i]["visual_flags"].append(p["reason"])
    return rows


def summarize(
    scenes: list[Scene], video: Video | None = None, tail: float = SCENE_TAIL_SECONDS
) -> dict:
    total = round(sum(effective_duration(s, tail) for s in scenes), 1)
    cap = scene_cap(scenes, video)
    warnings = []
    if not MIN_SCENES <= len(scenes) <= cap:
        warnings.append(f"Nên có {MIN_SCENES}–{cap} cảnh (hiện có {len(scenes)}).")
    if total < ALLOWED_RANGE[0]:
        warnings.append(f"Video hơi ngắn ({total:g} giây), nên từ {ALLOWED_RANGE[0]} giây.")
    elif total > ALLOWED_RANGE[1]:
        warnings.append(f"Video dài {total:g} giây, nên rút gọn dưới {ALLOWED_RANGE[1]} giây.")
    elif total > IDEAL_RANGE[1]:
        warnings.append(
            f"Video dài {total:g} giây. Reels {IDEAL_RANGE[0]}–{IDEAL_RANGE[1]} giây thường "
            "được xem hết nhiều hơn."
        )
    counts = {st.value: 0 for st in SceneStatus}
    for s in scenes:
        counts[s.status.value] += 1
    return {
        "total_duration": total,
        "scene_count": len(scenes),
        "done": counts["done"],
        "failed": counts["failed"],
        "busy": sum(counts[b.value] for b in BUSY),
        "approved": sum(1 for s in scenes if s.approved),
        "status_counts": counts,
        "warnings": warnings,
        "ideal_range": IDEAL_RANGE,
    }


def allowed_templates(affiliate: bool) -> list[str]:
    """Video tự do không dùng mẫu Sản phẩm / Kêu gọi xem link."""
    return [
        t.value
        for t in SceneTemplate
        if t != SceneTemplate.CLASSIC and (affiliate or t not in PRODUCT_ONLY)
    ]


def other_names(session: Session, user_or_id, host, guest, kit) -> list[str]:
    """Tên các nhân vật KHÁC người dẫn (và bạn diễn) mà lời đọc không nên tự xưng."""
    uid = user_or_id if isinstance(user_or_id, int) else user_or_id.id
    chars = session.exec(select(Character).where(Character.user_id == uid)).all()
    skip = {
        host.name if host else "",
        guest.name if guest else "",
        (kit.friend_name if kit else ""),
    }
    names = {ch.name for ch in chars} | {kit.mascot_name if kit else "", "Vẹt"}
    return sorted({n for n in names if n and n not in skip}, key=len, reverse=True)


def _story_cast_out(session: Session, video: Video) -> list[dict]:
    """Truyện: ai nói được trong cảnh, kèm giọng cố định của từng người."""
    from reelaff.storyboard.pipeline import story_cast

    cast, voices = story_cast(session, video)
    return [{"key": m["key"], "name": m["name"], "voice": voices.get(m["key"], "")} for m in cast]


def name_hints(session: Session, video: Video, scenes: list[Scene]) -> dict:
    """Cảnh có lời đọc nhắc tên nhân vật khác người dẫn -> gợi ý câu thay (không gọi AI)."""
    host = session.get(Character, video.host_id) if video.host_id else None
    if host is None or video.split_source == "story":  # truyện: nhiều nhân vật gọi tên nhau
        return {}
    guest = session.get(Character, video.guest_id) if video.guest_id else None
    kit = session.exec(select(BrandKit).where(BrandKit.user_id == video.user_id)).first()
    others = other_names(session, video.user_id, host, guest, kit)
    page = (kit.page_name if kit else "") or ""
    from reelaff.ideas.script_rules import strip_greeting

    out = {}
    first = min((sc.position for sc in scenes), default=0)
    for sc in scenes:
        if sc.speaker == "friend":
            continue
        found = find_other(sc.narration, host.name, others, page)
        if found:
            suggestion = swap_name(sc.narration, host.name, others, page)
            if sc.position == first:
                # cảnh mở đầu: bỏ lời chào / tự xưng, mở thẳng vào nội dung (quy chế kịch bản)
                suggestion = strip_greeting(suggestion, (host.name, *others)) or suggestion
            out[str(sc.id)] = {"found": found, "host": host.name, "suggestion": suggestion}
    return out


def script_check(session: Session, video: Video, product: Product | None) -> dict:
    """Kiểm quy chế kịch bản cho bản nháp (bằng code, miễn phí). Không sửa gì."""
    from reelaff.ideas.ideator import product_facts
    from reelaff.ideas.script_rules import check
    from reelaff.storyboard.acting import is_serious

    scenes = [sc for sc in ordered_scenes(session, video.id) if sc.narration.strip()]
    lines = [sc.narration for sc in scenes]
    if len(lines) < 2:
        return {"ok": False, "problems": [], "warnings": [], "summary": "Chưa đủ cảnh để kiểm"}
    host = session.get(Character, video.host_id) if video.host_id else None
    kit = session.exec(select(BrandKit).where(BrandKit.user_id == video.user_id)).first()
    durs = [sc.audio_duration or 0.0 for sc in scenes]
    v = check(
        lines,
        topic=video.topic or video.title,
        source=product_facts(product) if product is not None else "",
        names=tuple(
            x for x in ((host.name if host else ""), (kit.mascot_name if kit else "")) if x
        ),
        greetings=tuple(x for x in ((kit.opening if kit else ""),) if x),
        serious=is_serious(f"{video.topic} {video.title} {' '.join(lines)}"),
        durations=durs if all(durs) else None,
    )
    out = v.out()
    # Khớp nội dung: đạo cụ / bối cảnh / trang phục phải có trong lời cảnh; lỗi chỉ ở cảnh đó
    vis = visual_check(video, scenes)
    out["problems"] = out["problems"] + vis["problems"]
    out["warnings"] = out["warnings"] + vis["warnings"]
    if vis["problems"]:
        out["ok"] = False
        out["label"] = "Chưa đạt quy chế"
    for p in out["problems"] + out["warnings"]:
        i = p.get("index")
        p["scene_id"] = scenes[i].id if i is not None and i < len(scenes) else None
    summary = v.summary()
    if vis["problems"]:
        summary = f"{summary} · {len(vis['problems'])} lỗi khớp nội dung"
    return {**out, "summary": summary}


def visual_check(video: Video, scenes: list[Scene]) -> dict:
    """Kiểm miễn phí "khớp nội dung" + nhịp cảnh (xem storyboard/visual_match)."""
    from reelaff.storyboard import visual_match

    rows = [
        {
            "narration": acting_mod.scene_text(
                {"narration": sc.narration, "caption": sc.caption, "visual": sc.visual}
            ),
            # Cảnh truyện (cả dàn nhân vật) không vẽ đạo cụ / bối cảnh của hoạt cảnh
            "acting": scene_acting(sc) if sc.template != SceneTemplate.CAST else None,
            "template": sc.template,
            "transition": sc.transition or "cut",
            "speaker": sc.speaker,
        }
        for sc in scenes
    ]
    return visual_match.check(rows, f"{video.topic} {video.title}", acting_mod.ACTIONS)


def _host_out(session: Session, video: Video) -> dict:
    host = session.get(Character, video.host_id) if video.host_id else None
    return {
        "host_id": video.host_id,
        "host_name": host.name if host else "",
        "host_species": host.species if host else "",
        "host_rig": rig_props(host) if host else None,
        "style_mismatch": style_mismatch(session, video),
    }


def storyboard_out(session: Session, video: Video, product: Product | None) -> dict:
    scenes = ordered_scenes(session, video.id)
    affiliate = has_affiliate(video, product)
    owner_user = session.get(User, product.user_id if product else video.user_id)
    chars = characters_of(session, owner_user) if owner_user else []
    kit = session.exec(select(BrandKit).where(BrandKit.user_id == video.user_id)).first()
    return {
        "video": {
            "id": video.id,
            "title": video.title,
            "kind": "product" if product else "free",
            "affiliate": affiliate,
            "topic": video.topic,
            "setting": video.setting,
            "use_friend": video.use_friend,
            "friend_voice": video.friend_voice,
            "friend_name": kit.friend_name if kit else "Mây",
            "product_id": product.id if product else None,
            "product_name": product.name if product else "",
            "product_image": product.image_url if product else None,
            "product_images": [
                {"name": n, "url": image_url(product.id, n)} for n in images_of(product)
            ]
            if product
            else [],
            "voice": video.voice,
            "aspect": video.aspect,
            "template": video.template,
            "look": video.look,
            "sfx": video.sfx,
            "pacing": video.pacing,
            "speech_rate": getattr(video, "speech_rate", 1.0),
            "preserve_beats": getattr(video, "preserve_beats", False),
            "style_reason": video.style_reason,
            **_host_out(session, video),
            "status": video.status,
            "script_text": video.script_text,
            "split_source": video.split_source,
            "story_cast": _story_cast_out(session, video),
            "render_url": media_url(video.id, video.render_path),
            "download_url": download_url(video),
            "render_error": video.render_error,
            "music_name": video.music_name if video.music_path else "",
            "music_url": media_url(video.id, video.music_path),
            "music_volume": video.music_volume,
            "music_track_id": video.music_track_id if video.music_path else None,
            "music_credit": video.music_credit,
            "rebuild_pending": video.rebuild_pending,
        },
        "scenes": _with_flags(
            [scene_out(s, session, _tight_tail(video)) for s in scenes],
            visual_check(video, scenes),
        ),
        "summary": summarize(scenes, video, _tight_tail(video)),
        "name_hints": name_hints(session, video, scenes),
        "voices": list(PRESET_VOICES),
        "settings": [{"id": k, "label": v} for k, v in SETTINGS.items()],
        "hosts": [
            {
                "id": ch.id,
                "name": ch.name,
                "species": ch.species,
                "species_label": SPECIES.get(ch.species, ("?", ""))[0],
            }
            for ch in chars
        ],
        "templates": allowed_templates(affiliate),
    }


def _splitter(c: AppContext, session: Session, user: User):
    # AI theo lựa chọn ở Cài đặt (Gemini hoặc Claude), không chỉ Claude
    if not c.splitter_factory:
        return None
    return c.splitter_factory(ai_client(session, c, user) or claude_client(session, c, user))


def _free_drafts(
    session, c, user, script: str, friend: str, use_friend: bool, page: str, host_name: str = ""
):
    """Video tự do: chia theo câu (giữ nguyên lời bạn); AI chọn hoạt cảnh khi có khoá.
    Nguồn: "rules" hoặc "rules+gemini" / "rules+claude" — tiêu đề Phân cảnh nói đúng cái đã dùng."""
    from reelaff.storyboard.acting_ai import ai_acting

    drafts = split_free(script, friend, use_friend, page, host_name)
    llm = ai_client(session, c, user)
    acts = ai_acting(llm, [d.narration for d in drafts]) if llm is not None else None
    if not acts:
        return drafts, "rules"
    drafts = [dataclasses.replace(d, acting=a) for d, a in zip(drafts, acts, strict=True)]
    return drafts, f"rules+{getattr(llm, 'provider', 'ai')}"


def _split_for(session, c, user, video: Video, product: Product | None, script: str):
    if product is not None:
        return split_script(script, product.name, _splitter(c, session, user))
    kit = session.exec(select(BrandKit).where(BrandKit.user_id == user.id)).first()
    friend = (kit.friend_name if kit else "") or "Mây"
    page = (kit.page_name if kit else "") or "Vẹt Biết Hết"
    host = session.get(Character, video.host_id) if video.host_id else None
    guest = session.get(Character, video.guest_id) if video.guest_id else None
    friend = guest.name if guest else friend
    return _free_drafts(
        session, c, user, script, friend, video.use_friend, page, host.name if host else ""
    )


# ---------- Tạo / chia lại ----------


@router.post("/videos", status_code=status.HTTP_201_CREATED)
def create_video(
    body: CreateVideoIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    video, product = build_video(session, c, user, body)
    return storyboard_out(session, video, product)


def recent_looks(session: Session, user: User, n: int = 2) -> list[str]:
    """Phong cách của các video tự chọn gần nhất (mới nhất trước) để không lặp quá nhiều."""
    rows = session.exec(
        select(Video.look)
        .where(Video.user_id == user.id, Video.style_reason != "")
        .order_by(Video.id.desc())  # type: ignore[union-attr]
        .limit(n)
    ).all()
    return list(rows)


def build_video(
    session: Session,
    c: AppContext,
    user: User,
    body: CreateVideoIn,
    pick: StylePick | None = None,
) -> tuple[Video, Product | None]:
    """Tạo video + phân cảnh (dùng cho tạo tay và "Tự động tạo video")."""
    product = None
    if body.product_id is not None:
        product = session.get(Product, body.product_id)
        if product is None or product.user_id != user.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy sản phẩm đã lưu")
    idea = session.get(Idea, body.idea_id) if body.idea_id else None
    if body.idea_id:
        owner = (
            product.user_id
            if product and idea and idea.product_id == product.id
            else idea.user_id
            if idea and idea.product_id is None and product is None
            else None
        )
        if owner != user.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy ý tưởng này")
    kit = session.exec(select(BrandKit).where(BrandKit.user_id == user.id)).first()
    series = owned_series(session, user, body.series_id)
    if body.series_id is not None and series is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy chuỗi video")
    if series is not None and series.kind == "story":
        # Chuyện nhiều tập: tập được viết, duyệt và dựng trong chuỗi (giữ dàn ý + trí nhớ truyện)
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Tập của chuyện nhiều tập làm trong Nhân vật & chuỗi → Chuỗi video.",
        )
    host = owned_character(session, user, body.host_id or (series.host_id if series else None))
    if body.preset == "auto" and pick is None:
        pick = pick_style(
            body.script,
            product is not None,
            recent_looks(session, user),
            body.content_kind,
            topic=body.topic,
        )
    # Người que khi: chọn mẫu Người que, hoặc máy chọn người que (trừ khi chuỗi / bạn đã chọn
    # người dẫn, hoặc video sản phẩm vẫn để người dẫn của kênh)
    want_stick = body.preset == "stickman_story" or (
        body.preset == "auto"
        and pick is not None
        and pick.stickman
        and product is None
        and not body.host_id
        and not (series and series.host_id)
    )
    if want_stick and (host is None or host.species != "stickman"):
        host = stickman_host(session, user)
    host = host or default_host(session, user)
    guest = owned_character(session, user, body.guest_id or series_guest_id(series))
    if guest is not None and guest.id == host.id:
        guest = None
    voice = (
        body.voice or host.voice or (kit.default_voice if kit else "") or c.settings.default_voice
    )
    if guest is not None and not body.friend_voice and guest.voice:
        body.friend_voice = guest.voice
    if voice not in PRESET_VOICES or (body.friend_voice and body.friend_voice not in PRESET_VOICES):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Chỉ dùng giọng preset VieNeu")
    ref = session.get(Reference, body.reference_id) if body.reference_id else None
    if body.reference_id is not None and (ref is None or ref.user_id != user.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy video mẫu")
    ref_segs = None
    ref_wps = None
    if ref is not None:
        ref_segs = json.loads(ref.analysis_json or "{}").get("segments") or None
        if ref.duration_s and ref.duration_s > 0 and ref.transcript.strip():
            ref_wps = len(ref.transcript.split()) / ref.duration_s
    speed = body.speech_rate
    if speed is None and body.preserve_beats:
        speed = round(min(1.35, max(1.15, (ref_wps or 3.3) / 2.8)), 2)

    friend_name = (kit.friend_name if kit else "") or "Mây"
    if body.preserve_beats:
        from reelaff.storyboard.acting_ai import ai_acting

        drafts = split_by_beats(
            body.script,
            affiliate=product is not None,
            segments=ref_segs,
            target_wps=ref_wps or (2.8 * (speed or 1.18)),
        )
        source = "beats"
        if product is None and (llm := ai_client(session, c, user)) is not None:
            if acts := ai_acting(llm, [d.narration for d in drafts]):
                drafts = [
                    dataclasses.replace(d, acting=a) for d, a in zip(drafts, acts, strict=True)
                ]
                source = f"beats+{getattr(llm, 'provider', 'ai')}"
        title = (
            body.title
            or (f"Review {product.name}" if product is not None else body.topic.strip())
            or "Video theo mẫu"
        )
    elif product is not None:
        drafts, source = split_script(body.script, product.name, _splitter(c, session, user))
        title = body.title or f"Review {product.name}"
    else:
        page = (kit.page_name if kit else "") or "Vẹt Biết Hết"
        friend_name = guest.name if guest else friend_name
        drafts, source = _free_drafts(
            session,
            c,
            user,
            body.script,
            friend_name,
            body.use_friend or bool(guest),
            page,
            host.name,
        )
        title = body.title or body.topic.strip() or "Video nội dung tự do"
    use_friend = (body.use_friend or guest is not None) and product is None
    # Người dẫn được chọn sau khi kịch bản đã viết: câu tự xưng gọi đúng tên người dẫn
    if not (body.host_id or (series and series.host_id)):
        others = other_names(session, user, host, guest, kit)
        page_name = (kit.page_name if kit else "") or ""
        drafts = [
            dc_replace(d, narration=swap_name(d.narration, host.name, others, page_name))
            for d in drafts
        ]
        body.script = swap_name(body.script, host.name, others, page_name)
    if not drafts:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Kịch bản chưa có câu nào")
    video = Video(
        product_id=product.id if product else None,
        user_id=user.id,
        kind="product" if product else "free",
        topic=body.topic.strip(),
        setting=body.setting,
        use_friend=use_friend,
        host_id=host.id,
        guest_id=guest.id if guest else None,
        friend_voice=body.friend_voice or None,
        title=title[:120],
        voice=voice,
        aspect=body.aspect,
        speech_rate=float(speed or 1.0),
        preserve_beats=bool(body.preserve_beats),
        script_text=body.script,
        split_source=source,
        idea_id=idea.id if idea else None,
        # bỏ link từng dòng nhưng giữ xuống dòng (caption + hashtag)
        caption="\n".join(strip_links(x) for x in (body.caption or "").split("\n")).strip(),
    )
    if idea:
        idea.status = "used"
        idea.script_json = json.dumps(
            [x for x in body.script.splitlines() if x.strip()], ensure_ascii=False
        )
        session.add(idea)
    video.hook_type = body.hook_type
    if body.rules:
        video.rules_json = json.dumps(body.rules, ensure_ascii=False)[:20000]
    nxt = body.next_part or {}
    if str(nxt.get("title") or "").strip():
        # Phần sau: lưu thành ý tưởng ở Xưởng sản xuất, câu kết của video này dẫn vào nó
        session.add(
            Idea(
                product_id=product.id if product else None,
                user_id=user.id,
                topic=body.topic.strip()[:120],
                hook=strip_links(str(nxt["title"]))[:200],
                angle=strip_links(str(nxt.get("outline") or ""))[:600],
                why=f"Phần sau của “{title[:80]}”",
                script_json="[]",
                source="ai",
            )
        )
    apply_series(video, series, session)
    if body.preset == "auto" and pick is not None:
        video.look, video.sfx = pick.look, pick.sfx
    stick_host = host.species == "stickman"
    if body.preset == "stickman_story" or stick_host:
        if body.preset == "stickman_story" or (
            stick_host and video.look not in ("whiteboard", "mono")
        ):
            video.look, video.sfx = "whiteboard", True
        # mọi cảnh đều là hoạt cảnh của người que (không cảnh chữ riêng)
        drafts = [
            d
            if d.template in acting_mod.ACTING_TEMPLATES
            else dataclasses.replace(d, template=SceneTemplate.CLASSIC)
            for d in drafts
        ]
    apply_series_look(video, series)
    session.add(video)
    session.flush()  # lấy id, video và cảnh lưu cùng một lần: lỗi giữa chừng không để video rỗng
    topic = f"{video.topic} {video.title}"
    recent = recent_actions(session, video.user_id, video.id)
    for i, (d, (a, tr)) in enumerate(
        zip(drafts, plan_drafts(drafts, product is not None, topic, recent), strict=True)
    ):
        session.add(_scene_from_draft(video.id, i, d, a, "cut" if body.preserve_beats else tr))
    if body.preserve_beats and not video.pacing:
        session.flush()
        apply_pacing(session, video, "nhip_nhanh", cut_only=True)
    if body.preset == "auto" and pick is not None:
        session.flush()
        chosen = bool(body.host_id or (series and series.host_id))
        parts = [style_line(video.look, host.name, chosen)]
        if not video.pacing:  # chuỗi / bạn chưa đặt nhịp -> áp mẫu nhịp theo loại nội dung
            apply_pacing(session, video, pick.pacing)
            parts.append(f"nhịp {PACING_LABEL[pick.pacing].lower()}")
        serious = acting_mod.is_serious(
            " ".join([video.title, video.topic or "", *(d.narration for d in drafts)])
        )
        off = body.music == "off" or (kit is not None and not kit.auto_music)
        parts.append(auto_music(session, c, user, video, pick, serious, off))
        video.style_reason = f"Tự chọn: {', '.join(parts)} – {pick.reason}"
        session.add(video)
    elif body.music == "auto" and (kit is None or kit.auto_music):
        # Phong cách bạn tự chọn (Người que / mặc định): nhạc nền vẫn tự chọn theo nội dung
        session.flush()
        text = " ".join([video.title, video.topic or "", *(d.narration for d in drafts)])
        kind = classify(text, product is not None)
        music_pick = StylePick(kind=kind, look=video.look, sfx=video.sfx, stickman=False, reason="")
        line = auto_music(session, c, user, video, music_pick, acting_mod.is_serious(text))
        if video.music_path and line.startswith("nhạc") and not video.style_reason:
            video.style_reason = f"Nhạc tự chọn: {line.removeprefix('nhạc ')}"
        session.add(video)
    session.commit()
    session.refresh(video)
    return video, product


def apply_pacing(session: Session, video: Video, preset: str, *, cut_only: bool = False) -> None:
    """Chuyển cảnh + kiểu chữ theo mẫu nhịp. Không đụng thời lượng: cảnh luôn dài ít nhất bằng
    giọng đọc (effective_duration), phần thừa theo mẫu được áp khi bấm lại mẫu nhịp sau khi đọc."""
    scenes = session.exec(
        select(Scene).where(Scene.video_id == video.id).order_by(Scene.position)
    ).all()
    for ch in pacing_changes(preset, list(scenes), cut_only=cut_only):
        s = next(x for x in scenes if x.id == ch["scene_id"])
        s.transition = ch["changes"]["transition"]
        s.text_style_json = json.dumps(ch["changes"]["text_style"], ensure_ascii=False)
        if "duration" in ch["changes"]:
            s.duration = ch["changes"]["duration"]
        session.add(s)
    video.pacing = preset


def auto_music(
    session: Session,
    c: AppContext,
    user: User,
    video: Video,
    pick: StylePick,
    serious: bool = False,
    off: bool = False,
) -> str:
    """Chọn nhạc nền từ Thư viện nhạc theo loại nội dung (chuyện nghiêm túc không bao giờ vui
    nhộn), tránh bài vừa dùng. Trả về phần mô tả cho dòng lý do, nêu đúng tên bài."""
    from reelaff.music.library import LISTS, attach, pick_track

    if video.music_path:
        return "giữ nhạc bạn đã chọn"
    if off:
        return "không nhạc (bạn đã tắt nhạc nền)"
    own = _own_tagged_music(session, c, user, video, pick.moods, serious)
    if own:
        return own
    track, list_id = pick_track(session, user, pick.kind, serious, c.pipeline.media_root)
    if track is None:
        return "không nhạc (thư viện nhạc chưa có bài hợp)"
    attach(session, user, video, track, c.pipeline.media_root, c.pipeline.media_dir(video.id))
    return f"nhạc “{track.title}” ({LISTS[list_id].split(' (')[0].lower()})"


def _own_tagged_music(
    session: Session, c: AppContext, user: User, video: Video, moods, serious: bool
) -> str:
    """Nhạc bạn tự tải lên ở Kho tài nguyên và gắn nhãn tâm trạng: ưu tiên trước thư viện."""
    metas = session.exec(
        select(AssetMeta).where(AssetMeta.user_id == user.id, AssetMeta.kind == "music")
    ).all()
    for mood in moods:
        if serious and music_has_mood(["vui"], mood):
            continue  # chuyện nghiêm túc không dùng nhạc vui
        cands = [m for m in metas if music_has_mood(json.loads(m.tags_json or "[]"), mood)]
        cands.sort(key=lambda m: (m.last_used_at is not None, m.last_used_at or m.updated_at))
        for m in cands:  # bản ít dùng gần đây trước, để các video không trùng nhạc
            src = session.get(Video, int(m.ref)) if m.ref.isdigit() else None
            if src is None or src.user_id != user.id or not src.music_path or src.id == video.id:
                continue
            file = c.pipeline.media_dir(src.id) / src.music_path
            if not file.is_file():
                continue
            folder = c.pipeline.media_dir(video.id)
            folder.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(file, folder / src.music_path)
            video.music_path, video.music_name = src.music_path, src.music_name
            video.music_volume = min(src.music_volume, 0.15)
            m.use_count += 1
            m.last_used_at = utcnow()
            session.add(m)
            return f"nhạc “{src.music_name or src.music_path}” ({mood})"
    return ""


@router.post("/videos/{video_id}/resplit")
def resplit(
    video_id: int,
    body: ResplitIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    video, product = owned_video(session, user, video_id)
    for s in ensure_editable(session, video):
        session.delete(s)
    keep_beats = bool(getattr(video, "preserve_beats", False))
    if keep_beats:
        drafts, source = split_by_beats(body.script, affiliate=product is not None), "beats"
    else:
        drafts, source = _split_for(session, c, user, video, product, body.script)
    topic = f"{video.topic} {video.title}"
    recent = recent_actions(session, video.user_id, video.id)
    for i, (d, (a, tr)) in enumerate(
        zip(drafts, plan_drafts(drafts, product is not None, topic, recent), strict=True)
    ):
        session.add(_scene_from_draft(video.id, i, d, a, "cut" if keep_beats else tr))
    if keep_beats and not video.pacing:
        session.flush()
        apply_pacing(session, video, "nhip_nhanh", cut_only=True)
    video.script_text, video.split_source = body.script, source
    _back_to_draft(video)
    session.add(video)
    session.commit()
    return storyboard_out(session, video, product)


@router.get("/videos/{video_id}/script-check")
def get_script_check(
    video_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    """Nút "Kiểm tra quy chế" ở Phân cảnh: miễn phí, không gọi AI, không đổi bản nháp."""
    video, product = owned_video(session, user, video_id)
    return script_check(session, video, product)


@router.get("/videos/{video_id}/storyboard")
def get_storyboard(
    video_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    video, product = owned_video(session, user, video_id)
    return storyboard_out(session, video, product)


@router.patch("/videos/{video_id}")
def update_video(
    video_id: int,
    body: VideoSettingsIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    video, product = owned_video(session, user, video_id)
    scenes = ensure_editable(session, video)
    if body.setting is not None:
        if body.setting not in SETTINGS:
            raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Bối cảnh không hợp lệ")
        if body.setting != video.setting:
            video.setting = body.setting
            for s in scenes:
                _reset_preview(s)
                session.add(s)
    if body.use_friend is not None:
        video.use_friend = body.use_friend
    if body.friend_voice is not None:
        if body.friend_voice and body.friend_voice not in PRESET_VOICES:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT, "Chỉ dùng giọng preset VieNeu"
            )
        if (body.friend_voice or None) != video.friend_voice:
            video.friend_voice = body.friend_voice or None
            for s in scenes:
                if s.speaker == "friend":
                    _reset_outputs(s)
                    session.add(s)
    if body.product_id is not None:
        attached = session.get(Product, body.product_id)
        if attached is None or attached.user_id != user.id:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy sản phẩm đã lưu")
        video.product_id, video.kind, product = attached.id, "product", attached
    elif body.detach_product and product is not None:
        video.product_id, video.kind, product = None, "free", None
        for s in scenes:  # mẫu cần sản phẩm -> mẫu tự do; ảnh sản phẩm riêng bỏ đi
            new = free_template(s.template)
            if new != s.template or s.image:
                s.template, s.image, s.pose = new, None, None
                _reset_preview(s)
                session.add(s)
    if body.host_id is not None:
        new_host = owned_character(session, user, body.host_id)
        if new_host is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy nhân vật")
        if new_host.id != video.host_id:
            video.host_id = new_host.id
            if body.look is None:
                if new_host.species == "stickman" and video.look == "color":
                    video.look = "whiteboard"
                    video.sfx = True
                elif new_host.species != "stickman" and video.look in PLAIN_LOOKS:
                    video.look = "color"
            for s in scenes:
                _reset_preview(s)
                session.add(s)
    if body.look is not None:
        if body.look not in LOOKS:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT, "Phong cách hình không hợp lệ"
            )
        if body.look != video.look:
            video.style_reason = ""  # bạn đã chọn tay -> bỏ lý do tự chọn
        video.look = body.look
    if body.sfx is not None:
        video.sfx = body.sfx
    if body.speech_rate is not None and abs(body.speech_rate - video.speech_rate) > 1e-3:
        video.speech_rate = round(body.speech_rate, 2)
        for s in scenes:  # đổi tốc độ -> cần đọc lại ở lần tạo cảnh tới
            was_approved = s.approved
            _reset_outputs(s)
            s.approved = was_approved
            session.add(s)
    if body.aspect is not None:
        if body.aspect not in ASPECTS:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT, "Tỉ lệ khung hình không hợp lệ"
            )
        video.aspect = body.aspect
    if body.voice is not None and body.voice != video.voice:
        if body.voice not in PRESET_VOICES:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT, "Chỉ dùng giọng preset VieNeu"
            )
        video.voice = body.voice
        for s in scenes:  # đổi giọng -> mọi cảnh phải đọc lại (nội dung vẫn giữ duyệt)
            was_approved = s.approved
            _reset_outputs(s)
            s.approved = was_approved
            session.add(s)
    _back_to_draft(video)
    session.add(video)
    session.commit()
    return storyboard_out(session, video, product)


# ---------- Hoạt cảnh ----------


@router.get("/acting/catalog")
def acting_catalog(user: User = Depends(current_user)) -> dict:
    return acting_mod.catalog_out()


@router.post("/scenes/{scene_id}/acting/suggest")
def suggest_scene_acting(
    scene_id: int,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    """Nút "Gợi ý lại": đổi sang hoạt cảnh khác hợp lời đọc, khác cảnh kề bên (chưa lưu)."""
    scene, video = owned_scene(session, user, scene_id)
    product = owned_video(session, user, video.id)[1]
    scenes = session.exec(
        select(Scene).where(Scene.video_id == video.id).order_by(Scene.position)
    ).all()
    idx = next(i for i, s in enumerate(scenes) if s.id == scene.id)
    neighbours = [
        a["action"]
        for j in (idx - 1, idx + 1)
        if 0 <= j < len(scenes) and (a := scene_acting(scenes[j]))
    ]
    current = (scene_acting(scene) or {}).get("action")
    row = {
        "narration": scene.narration,
        "caption": scene.caption,
        "visual": scene.visual,
        "role": scene.role,
        "template": scene.template,
        "asset": scene.asset,
    }
    serious = acting_mod.is_serious(" ".join(s.narration for s in scenes) + " " + video.title)
    return acting_mod.suggest_again(row, neighbours, product is not None, current, serious)


# ---------- Sửa cảnh ----------


@router.patch("/scenes/{scene_id}")
def update_scene(
    scene_id: int,
    body: SceneIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    scene, video = owned_scene(session, user, scene_id)
    ensure_editable(session, video)
    changes = body.model_dump(exclude_unset=True)
    product = owned_video(session, user, video.id)[1]
    if (
        "duration" in changes
        and changes["duration"] is not None
        and not getattr(video, "preserve_beats", False)
        and not (MIN_SCENE_SECONDS <= changes["duration"] <= MAX_SCENE_SECONDS)
    ):
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            f"Thời lượng cảnh từ {MIN_SCENE_SECONDS:g} đến {MAX_SCENE_SECONDS:g} giây",
        )
    if changes.get("template") in PRODUCT_ONLY and product is None:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            "Mẫu này cần sản phẩm. Video nội dung tự do dùng các mẫu: "
            + ", ".join(t.value for t in FREE_TEMPLATES),
        )
    if changes.get("speaker") is None:
        changes.pop("speaker", None)
    elif changes["speaker"] not in ("mascot", "friend"):
        from reelaff.storyboard.pipeline import story_cast

        if changes["speaker"] not in story_cast(session, video)[1]:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT, "Người nói không có trong dàn nhân vật"
            )
    if "image" in changes:
        changes["image"] = changes["image"] or None
        if changes["image"] and (product is None or changes["image"] not in images_of(product)):
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT, "Ảnh không thuộc sản phẩm này"
            )
    if "bullets" in changes:
        changes["bullets_json"] = json.dumps(changes.pop("bullets") or [], ensure_ascii=False)
    if "stickers" in changes:
        changes["stickers_json"] = json.dumps(changes.pop("stickers") or [], ensure_ascii=False)
    if "text_style" in changes:
        ts = changes.pop("text_style")
        changes["text_style_json"] = json.dumps(ts, ensure_ascii=False) if ts else None
    if "acting" in changes:
        raw = changes.pop("acting")
        clean = acting_mod.valid_acting(raw)
        if raw and clean is None:
            raise HTTPException(
                status.HTTP_422_UNPROCESSABLE_CONTENT, "Hoạt cảnh không có trong danh mục"
            )
        changes["acting_json"] = json.dumps(clean, ensure_ascii=False) if clean else None
    # Đổi lời đọc -> tạo lại giọng; chỉ đổi phần hình -> giữ giọng, dựng lại ảnh xem trước.
    visual_fields = {
        "caption",
        "visual",
        "asset",
        "icon",
        "image",
        "duration",
        "template",
        "pose",
        "bullets_json",
        "stickers_json",
        "acting_json",
        "transition",
        "text_style_json",
    }
    changed = {k for k in changes if k != "approved" and changes[k] != getattr(scene, k)}
    if "narration" in changed or "speaker" in changed:  # lời / người nói đổi -> đọc lại
        _reset_outputs(scene)
    elif changed & visual_fields:
        _reset_preview(scene)
    if changed - {"approved"}:
        _back_to_draft(video)
        session.add(video)
    for key, value in changes.items():
        if key != "approved":
            setattr(scene, key, value)
    if "approved" in changes:
        scene.approved = bool(changes["approved"])
    scene.updated_at = utcnow()
    session.add(scene)
    session.commit()
    return storyboard_out(session, video, owned_video(session, user, video.id)[1])


@router.post("/videos/{video_id}/scenes", status_code=status.HTTP_201_CREATED)
def add_scene(
    video_id: int,
    body: AddSceneIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    video, product = owned_video(session, user, video_id)
    scenes = ensure_editable(session, video)
    if len(scenes) >= scene_cap(scenes, video):
        raise _conflict(f"Tối đa {scene_cap(scenes, video)} cảnh")
    index = next((i + 1 for i, s in enumerate(scenes) if s.id == body.after_id), len(scenes))
    new = Scene(
        video_id=video.id,
        role=SceneRole.PRODUCT,
        narration=body.narration.strip(),
        caption="",
        visual="Ảnh sản phẩm" if product else "",
        asset=SceneAsset.PRODUCT if product else SceneAsset.MASCOT,
        duration=estimate_duration(body.narration),
        template=SceneTemplate.SAN_PHAM if product else SceneTemplate.STORY,
    )
    scenes.insert(index, new)
    _renumber(session, scenes)
    _back_to_draft(video)
    session.add(video)
    session.commit()
    return storyboard_out(session, video, product)


@router.delete("/scenes/{scene_id}")
def delete_scene(
    scene_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    scene, video = owned_scene(session, user, scene_id)
    scenes = ensure_editable(session, video)
    if len(scenes) <= 1:
        raise _conflict("Video cần ít nhất 1 cảnh")
    session.delete(scene)
    _renumber(session, [s for s in scenes if s.id != scene.id])
    _back_to_draft(video)
    session.add(video)
    session.commit()
    return storyboard_out(session, video, owned_video(session, user, video.id)[1])


@router.post("/videos/{video_id}/reorder")
def reorder(
    video_id: int,
    body: ReorderIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    video, product = owned_video(session, user, video_id)
    scenes = ensure_editable(session, video)
    by_id = {s.id: s for s in scenes}
    if sorted(body.scene_ids) != sorted(by_id):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Danh sách cảnh không khớp")
    _renumber(session, [by_id[i] for i in body.scene_ids])
    _back_to_draft(video)  # thứ tự đổi -> video cuối cũ không còn đúng
    session.add(video)
    session.commit()
    return storyboard_out(session, video, product)


def split_text(text: str) -> tuple[str, str]:
    """Tách lời đọc tại ranh giới câu (hoặc dấu phẩy) gần giữa nhất."""
    cuts = [m.end() for m in re.finditer(r"[.!?…]\s+|,\s+", text)]
    words = text.split()
    if not cuts:
        if len(words) < 2:
            raise ValueError("Lời đọc quá ngắn để tách")
        half = len(words) // 2
        return " ".join(words[:half]), " ".join(words[half:])
    mid = len(text) / 2
    cut = min(cuts, key=lambda c: abs(c - mid))
    return text[:cut].strip(), text[cut:].strip()


@router.post("/scenes/{scene_id}/split")
def split_scene(
    scene_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    scene, video = owned_scene(session, user, scene_id)
    scenes = ensure_editable(session, video)
    if len(scenes) >= scene_cap(scenes, video):
        raise _conflict(f"Tối đa {scene_cap(scenes, video)} cảnh")
    try:
        first, second = split_text(scene.narration)
    except ValueError as e:
        raise _conflict(str(e)) from e
    if not first or not second:
        raise _conflict("Lời đọc quá ngắn để tách")
    _reset_outputs(scene)
    scene.narration, scene.duration = first, estimate_duration(first)
    new = Scene(
        video_id=video.id,
        role=scene.role,
        narration=second,
        caption="",
        visual=scene.visual,
        asset=scene.asset,
        icon=scene.icon,
        duration=estimate_duration(second),
        template=scene.template,
        pose=scene.pose,
        bullets_json=scene.bullets_json,
        acting_json=scene.acting_json,
    )
    # Mở đầu giữ ở nửa đầu, Kêu gọi giữ ở nửa sau; nửa còn lại thành cảnh Sản phẩm.
    if scene.template == SceneTemplate.HOOK:
        new.template, new.pose, new.bullets_json = SceneTemplate.SAN_PHAM, None, "[]"
    elif scene.template == SceneTemplate.CTA:
        scene.template, scene.pose = SceneTemplate.SAN_PHAM, None
    i = next(i for i, s in enumerate(scenes) if s.id == scene.id)
    scenes.insert(i + 1, new)
    _renumber(session, scenes)
    _back_to_draft(video)
    session.add_all([scene, video])
    session.commit()
    return storyboard_out(session, video, owned_video(session, user, video.id)[1])


@router.post("/scenes/{scene_id}/merge-next")
def merge_next(
    scene_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    scene, video = owned_scene(session, user, scene_id)
    scenes = ensure_editable(session, video)
    i = next(i for i, s in enumerate(scenes) if s.id == scene.id)
    if i == len(scenes) - 1:
        raise _conflict("Đây là cảnh cuối, không có cảnh sau để gộp")
    other = scenes[i + 1]
    _reset_outputs(scene)
    scene.narration = f"{scene.narration} {other.narration}".strip()
    scene.caption = scene.caption or other.caption
    scene.duration = min(MAX_SCENE_SECONDS, estimate_duration(scene.narration))
    if other.role.value == "cta":
        scene.role = other.role
    session.delete(other)
    _renumber(session, [s for s in scenes if s.id != other.id])
    _back_to_draft(video)
    session.add_all([scene, video])
    session.commit()
    return storyboard_out(session, video, owned_video(session, user, video.id)[1])


@router.post("/videos/{video_id}/approve-all")
def approve_all(
    video_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    video, product = owned_video(session, user, video_id)
    for s in ensure_editable(session, video):
        s.approved = True
        session.add(s)
    session.commit()
    return storyboard_out(session, video, product)


# ---------- Tạo cảnh / thử lại / ghép ----------


@router.post("/videos/{video_id}/generate")
def generate(
    video_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    """Đưa mọi cảnh chưa xong (bản nháp / lỗi) vào hàng đợi. Cảnh đã xong giữ nguyên."""
    video, product = owned_video(session, user, video_id)
    scenes = ensure_editable(session, video)
    pending = [s for s in scenes if not s.approved]
    if pending:
        raise _conflict(f"Còn {len(pending)} cảnh chưa duyệt. Bấm “Duyệt tất cả” trước.")
    todo = [s for s in scenes if s.status in (SceneStatus.DRAFT, SceneStatus.FAILED)]
    if not todo:
        raise _conflict("Mọi cảnh đã tạo xong")
    for s in todo:
        queue_scene(session, s)
    return storyboard_out(session, video, product)


def _requeue(session: Session, user: User, scene_id: int, only_failed: bool) -> dict:
    scene, video = owned_scene(session, user, scene_id)
    if video.status == VideoStatus.RENDERING:
        raise _conflict("Video đang được dựng, đợi xong rồi tạo lại")
    if scene.status in BUSY:
        raise _conflict("Cảnh đang được tạo")
    if only_failed and scene.status != SceneStatus.FAILED:
        raise _conflict("Chỉ thử lại được cảnh bị lỗi")
    if not scene.approved:
        raise _conflict("Cảnh chưa được duyệt")
    _back_to_draft(video)
    session.add(video)
    if not only_failed:  # "Tạo lại cảnh này" = đọc lại giọng mới, không dùng bản cũ
        scene.audio_path = scene.audio_duration = scene.timing_json = None
        scene.timing_source = None
    queue_scene(session, scene)
    return storyboard_out(session, video, owned_video(session, user, video.id)[1])


@router.post("/scenes/{scene_id}/retry")
def retry_scene(
    scene_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    return _requeue(session, user, scene_id, only_failed=True)


@router.post("/scenes/{scene_id}/regenerate")
def regenerate_scene(
    scene_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    """Tạo lại riêng cảnh này; kết quả của các cảnh khác giữ nguyên."""
    return _requeue(session, user, scene_id, only_failed=False)


@router.post("/videos/{video_id}/assemble")
def assemble(
    video_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    video, product = owned_video(session, user, video_id)
    scenes = ensure_editable(session, video)
    not_done = [s for s in scenes if s.status != SceneStatus.DONE]
    if not scenes or not_done:
        raise _conflict(f"Còn {len(not_done)} cảnh chưa tạo xong")
    video.status = VideoStatus.RENDERING
    video.render_error = None
    session.add(video)
    session.commit()
    JobQueue(session).enqueue(ASSEMBLE_JOB, {"video_id": video.id}, max_attempts=1)
    return storyboard_out(session, video, product)


@router.get("/videos/{video_id}/media/{name}")
def media(
    video_id: int,
    name: str,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
):
    owned_video(session, user, video_id)
    if not SAFE_NAME.match(name):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy file")
    path = c.pipeline.media_root / "videos" / str(video_id) / name
    if not path.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy file")
    return FileResponse(path, headers={"Cache-Control": "private, max-age=86400"})


@router.get("/videos/{video_id}/download")
def download(
    video_id: int,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
):
    """Tải video cuối về máy (chỉ chủ sản phẩm)."""
    video, product = owned_video(session, user, video_id)
    path = (
        c.pipeline.media_root / "videos" / str(video.id) / video.render_path
        if video.render_path
        else None
    )
    if path is None or not path.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Video chưa được dựng")
    stamp = (video.created_at or utcnow()).strftime("%Y%m%d")
    filename = f"{ascii_slug(product.name if product else video.title)}-{stamp}-v{video.id}.mp4"
    return FileResponse(path, media_type="video/mp4", filename=filename)


# ---------- Phong cách & người dẫn khớp nhau ----------

PLAIN_LOOKS = ("whiteboard", "mono")


def restyle_reason(reason: str, line: str) -> str:
    """Thay phần "phong cách, người dẫn" ở đầu dòng lý do, giữ nhịp / nhạc / vì sao."""
    import re as _re

    if not reason.startswith("Tự chọn"):
        return f"Tự chọn: {line}"
    return _re.sub(
        r"^Tự chọn: .*?(?=, (?:nhịp|không nhạc|nhạc|giữ nhạc)| – |$)",
        f"Tự chọn: {line}",
        reason,
        count=1,
    )[:500]


def style_mismatch(session: Session, video: Video) -> str:
    """Lý do phong cách nói một đằng, cảnh dùng một nẻo (vd "Tự chọn: Người que" mà người dẫn
    là Vẹt). Rỗng = khớp."""
    host = session.get(Character, video.host_id) if video.host_id else None
    if video.look in PLAIN_LOOKS and host is not None and host.species != "stickman":
        if (video.style_reason or "").startswith("Tự chọn"):
            return f"Phong cách bảng trắng / tối giản nhưng người dẫn đang là {host.name}"
    return ""


@router.post("/videos/{video_id}/apply-style")
def apply_style(
    video_id: int,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    """ "Áp dụng người dẫn này cho mọi cảnh": đưa người dẫn, hoạt cảnh và cảnh nền về đúng phong
    cách đã chọn. Lưu một phiên bản trước; giữ lời đọc, chữ trên màn hình, giọng."""
    from reelaff.editor_tools import snapshot_of
    from reelaff.models import StockAsset, VideoVersion
    from reelaff.storyboard.pipeline import scene_acting

    video, product = owned_video(session, user, video_id)
    scenes = ensure_editable(session, video)  # đã duyệt / đã lên lịch / đang dựng -> 409
    old_host = session.get(Character, video.host_id) if video.host_id else None
    session.add(
        VideoVersion(
            video_id=video.id,
            label=f"Trước khi áp phong cách (người dẫn cũ: {old_host.name if old_host else '—'})"[
                :60
            ],
            snapshot_json=snapshot_of(scenes),
        )
    )
    changed = {"host": False, "acting": 0, "backgrounds": 0}
    if video.look in PLAIN_LOOKS and (old_host is None or old_host.species != "stickman"):
        video.host_id = stickman_host(session, user).id
        changed["host"] = True
    serious = acting_mod.is_serious(" ".join(s.narration for s in scenes) + " " + video.title)
    rows = [
        {
            "narration": s.narration,
            "caption": s.caption,
            "visual": s.visual,
            "role": s.role,
            "template": s.template,
            "asset": s.asset,
        }
        for s in scenes
    ]
    fresh = acting_mod.direct(rows, product is not None, f"{video.topic} {video.title}")
    for s, new in zip(scenes, fresh, strict=True):
        cur = scene_acting(s)
        bad = cur is not None and serious and cur["action"] not in acting_mod.SERIOUS_OK
        if new is not None and (cur is None or bad):
            keep = {k: v for k, v in (cur or {}).items() if k == "camera"}
            s.acting_json = json.dumps({**new, **keep}, ensure_ascii=False)
            changed["acting"] += 1
        if video.look in PLAIN_LOOKS and s.background_id:
            asset = session.get(StockAsset, s.background_id)
            if asset is not None:  # nền video / ảnh kho làm vỡ phong cách bảng trắng
                s.background_id = None
                changed["backgrounds"] += 1
        session.add(s)
    host = session.get(Character, video.host_id)
    video.style_reason = restyle_reason(
        video.style_reason, style_line(video.look, host.name, False)
    )
    _back_to_draft(video)
    session.add(video)
    session.commit()
    return {"changed": changed, "storyboard": storyboard_out(session, video, product)}
