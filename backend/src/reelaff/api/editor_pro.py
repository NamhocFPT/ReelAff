"""Trình chỉnh sửa nâng cao: lệnh AI bằng tiếng Việt (xem trước rồi mới áp dụng), phương án cho
một cảnh, mẫu nhịp, kiểu chữ, phụ đề từng chữ, cắt đoạn giữa cảnh, lịch sử phiên bản.

Mọi thay đổi chỉ đưa video về "bản nháp"; dựng lại xong vẫn về "Chờ duyệt", không tự đăng.
"""

from __future__ import annotations

import json
import re
import secrets
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from reelaff.api.deps import AppContext, ai_client, ctx, current_user, get_session
from reelaff.api.storyboard import (
    SceneIn,
    _back_to_draft,
    _conflict,
    delete_scene,
    ensure_editable,
    owned_scene,
    owned_video,
    storyboard_out,
    update_scene,
)
from reelaff.editor_tools import (
    PACING_PRESETS,
    TEXT_PRESETS,
    TRANSITIONS,
    Word,
    clean_words,
    cut_audio,
    cut_words,
    pacing_changes,
    shorten_plan,
    snapshot_of,
)
from reelaff.ledger import estimate
from reelaff.models import Scene, SceneStatus, User, Video, VideoVersion, utcnow
from reelaff.storyboard import acting as acting_mod
from reelaff.storyboard.pipeline import effective_duration, ordered_scenes

router = APIRouter(prefix="/api", tags=["editor-pro"])
MAX_VERSIONS = 40


def _out(session: Session, user: User, video: Video) -> dict:
    return storyboard_out(session, video, owned_video(session, user, video.id)[1])


# ------------------------------------------------------------------ mẫu nhịp / kiểu chữ


@router.get("/editor/presets")
def presets() -> dict:
    return {
        "pacing": [
            {"id": k, "label": v["label"], "hint": v["hint"]} for k, v in PACING_PRESETS.items()
        ],
        "text": [
            {"id": k, "label": v["label"], "style": v["style"]} for k, v in TEXT_PRESETS.items()
        ],
        "transitions": list(TRANSITIONS),
    }


class PresetIn(BaseModel):
    preset: str


@router.post("/videos/{video_id}/preset")
def apply_preset(
    video_id: int,
    body: PresetIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    if body.preset not in PACING_PRESETS:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Không có mẫu nhịp này")
    video, _ = owned_video(session, user, video_id)
    scenes = ensure_editable(session, video)
    _apply(session, user, pacing_changes(body.preset, scenes))
    return _out(session, user, video)


# ------------------------------------------------------------------ phụ đề từng chữ / cắt đoạn


class WordsIn(BaseModel):
    words: list[Word] = Field(min_length=1, max_length=200)


@router.put("/scenes/{scene_id}/words")
def edit_words(
    scene_id: int,
    body: WordsIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    """Sửa chữ + thời điểm của phụ đề. Không đọc lại giọng (giữ file giọng đọc cũ)."""
    scene, video = owned_scene(session, user, scene_id)
    ensure_editable(session, video)
    if not scene.audio_path:
        raise _conflict("Cảnh chưa có giọng đọc, tạo giọng trước rồi sửa phụ đề")
    try:
        words = clean_words(body.words, scene.audio_duration)
    except ValueError as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(e)) from e
    scene.timing_json = json.dumps(words, ensure_ascii=False)
    scene.timing_source = "manual"
    scene.updated_at = utcnow()
    _back_to_draft(video)
    session.add_all([scene, video])
    session.commit()
    return _out(session, user, video)


class CutIn(BaseModel):
    start: float = Field(ge=0)
    end: float = Field(gt=0)


@router.post("/scenes/{scene_id}/cut")
def cut_range(
    scene_id: int,
    body: CutIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    """Cắt bỏ một đoạn ở giữa cảnh (giọng đọc + phụ đề). Lời đọc cập nhật theo chữ còn lại."""
    from reelaff.storyboard.pipeline import _ffmpeg

    scene, video = owned_scene(session, user, scene_id)
    ensure_editable(session, video)
    if not scene.audio_path or not scene.audio_duration or not scene.timing_json:
        raise _conflict("Cảnh chưa có giọng đọc để cắt")
    if body.end - body.start < 0.2:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "Đoạn cắt quá ngắn (tối thiểu 0,2s)"
        )
    if body.end > scene.audio_duration + 0.05:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Đoạn cắt vượt quá giọng đọc")
    words = cut_words(json.loads(scene.timing_json), body.start, body.end)
    if not words:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT, "Cắt hết lời của cảnh — hãy xoá cảnh thay vì cắt"
        )
    remaining = scene.audio_duration - (body.end - body.start)
    if remaining < 0.5:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "Phần còn lại quá ngắn")
    exe = _ffmpeg()
    if exe is None or c.pipeline is None:
        raise _conflict("Máy chưa có ffmpeg để cắt âm thanh")
    folder = c.pipeline.media_dir(video.id)
    src = folder / scene.audio_path
    if not src.exists():
        raise _conflict("Không thấy file giọng đọc, bấm tạo lại giọng cho cảnh này")
    name = f"scene{scene.id}-cut{secrets.token_hex(3)}.wav"
    try:
        cut_audio(src, folder / name, body.start, body.end, exe)
    except Exception as e:  # noqa: BLE001
        raise _conflict(f"Cắt âm thanh lỗi: {e}") from e
    scene.audio_path = name
    scene.audio_duration = round(remaining, 3)
    scene.timing_json = json.dumps(words, ensure_ascii=False)
    scene.timing_source = "manual"
    scene.narration = " ".join(w["text"] for w in words)[:400]
    scene.duration = round(min(8.0, max(3.0, min(scene.duration, remaining + 0.3))), 2)
    if scene.status in (SceneStatus.DONE, SceneStatus.FAILED):
        scene.status = SceneStatus.DRAFT  # dựng lại ảnh xem trước, giữ giọng đã cắt
    scene.preview_path = None
    scene.approved = False
    scene.updated_at = utcnow()
    _back_to_draft(video)
    session.add_all([scene, video])
    session.commit()
    return _out(session, user, video)


# ------------------------------------------------------------------ áp dụng danh sách thay đổi


class EditOp(BaseModel):
    scene_id: int
    delete: bool = False
    changes: dict = Field(default_factory=dict)


ALLOWED = {
    "narration",
    "caption",
    "duration",
    "transition",
    "text_style",
    "acting",
    "template",
    "pose",
}


def _apply(session: Session, user: User, ops: list[dict]) -> None:
    for op in ops:
        if op.get("delete"):
            continue
        changes = {k: v for k, v in (op.get("changes") or {}).items() if k in ALLOWED}
        if changes:
            update_scene(op["scene_id"], SceneIn(**changes), user, session)
    for op in ops:
        if op.get("delete"):
            delete_scene(op["scene_id"], user, session)


class ApplyIn(BaseModel):
    edits: list[EditOp] = Field(min_length=1, max_length=40)


@router.post("/videos/{video_id}/apply-edits")
def apply_edits(
    video_id: int,
    body: ApplyIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    """Áp dụng các thay đổi bạn đã xem trước (từ lệnh AI / phương án)."""
    video, _ = owned_video(session, user, video_id)
    scenes = ensure_editable(session, video)
    ids = {s.id for s in scenes}
    if any(e.scene_id not in ids for e in body.edits):
        raise _conflict("Phân cảnh đã thay đổi, chạy lại lệnh để xem trước bản mới")
    if sum(1 for e in body.edits if e.delete) >= len(scenes):
        raise _conflict("Không xoá hết cảnh được")
    try:
        _apply(session, user, [e.model_dump() for e in body.edits])
    except ValueError as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, str(e)) from e
    return _out(session, user, video)


# ------------------------------------------------------------------ lệnh AI


class AiCommandIn(BaseModel):
    prompt: str = Field(min_length=3, max_length=300)
    dry_run: bool = False  # chỉ ước tính chi phí


class AiSceneEdit(BaseModel):
    index: int = Field(description="Số thứ tự cảnh, bắt đầu từ 1")
    delete: bool = False
    narration: str | None = Field(default=None, max_length=400)
    caption: str | None = Field(default=None, max_length=80)
    duration: float | None = None
    transition: str | None = None
    acting_action: str | None = None


class AiEditPlan(BaseModel):
    summary: str = Field(max_length=300)
    edits: list[AiSceneEdit] = Field(default_factory=list, max_length=12)


SHORTEN = re.compile(r"(?:rút gọn|còn|ngắn lại|cắt).*?(\d{1,3})\s*(?:giây|s\b)", re.I)


def _scenes_brief(scenes: list[Scene]) -> str:
    rows = []
    for i, s in enumerate(scenes, 1):
        acting = acting_mod.valid_acting(json.loads(s.acting_json)) if s.acting_json else None
        rows.append(
            {
                "index": i,
                "narration": s.narration,
                "caption": s.caption,
                "seconds": effective_duration(s),
                "transition": s.transition,
                "acting": (acting or {}).get("action"),
            }
        )
    return json.dumps(rows, ensure_ascii=False)


def _to_ops(plan: AiEditPlan, scenes: list[Scene]) -> list[dict]:
    from reelaff.storyboard.split import strip_links

    ops = []
    for e in plan.edits:
        if not 1 <= e.index <= len(scenes):
            continue
        s = scenes[e.index - 1]
        if e.delete and 0 < e.index < len(scenes):  # giữ cảnh kết (kêu gọi / công khai)
            ops.append({"scene_id": s.id, "delete": True, "changes": {}})
            continue
        ch: dict = {}
        if e.narration and e.narration.strip() != s.narration:
            ch["narration"] = strip_links(e.narration.strip())[:400]
        if e.caption is not None and e.caption.strip() != s.caption:
            ch["caption"] = strip_links(e.caption.strip())[:80]
        if e.duration:
            ch["duration"] = round(min(8.0, max(3.0, e.duration)), 2)
        if e.transition in TRANSITIONS and e.transition != s.transition:
            ch["transition"] = e.transition
        if e.acting_action and acting_mod.valid_acting({"action": e.acting_action}):
            ch["acting"] = {"action": e.acting_action}
        if ch:
            ops.append({"scene_id": s.id, "changes": ch})
    return ops


def _diff(ops: list[dict], scenes: list[Scene]) -> list[dict]:
    """Bản xem trước dễ đọc: cảnh nào, trước / sau."""
    by = {s.id: (i + 1, s) for i, s in enumerate(scenes)}
    out = []
    for op in ops:
        i, s = by[op["scene_id"]]
        if op.get("delete"):
            out.append({"index": i, "field": "delete", "before": s.narration, "after": None})
            continue
        for k, v in op["changes"].items():
            before = {
                "narration": s.narration,
                "caption": s.caption,
                "duration": effective_duration(s),
                "transition": s.transition,
                "acting": (json.loads(s.acting_json) or {}).get("action")
                if s.acting_json
                else None,
                "text_style": None,
            }.get(k)
            after = v.get("action") if k == "acting" and isinstance(v, dict) else v
            out.append({"index": i, "field": k, "before": before, "after": after})
    return out


@router.post("/videos/{video_id}/ai-command")
def ai_command(
    video_id: int,
    body: AiCommandIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    """Lệnh tiếng Việt -> danh sách thay đổi để XEM TRƯỚC. Chưa áp dụng gì cho tới khi bạn bấm."""
    from reelaff.ai.llm import AIError
    from reelaff.api.brand import get_kit
    from reelaff.ideas.persona import persona_of
    from reelaff.ideas.script_rules import rules_short

    video, product = owned_video(session, user, video_id)
    scenes = ensure_editable(session, video)
    brief = _scenes_brief(scenes)
    llm = ai_client(session, c, user)
    provider = llm.provider if llm is not None else "none"
    est = estimate(provider, len(brief) + len(body.prompt), 1200)

    m = SHORTEN.search(body.prompt)
    if m:  # "rút gọn còn 30 giây": làm được không cần AI
        ops, note = shorten_plan(scenes, float(m.group(1)), effective_duration)
        est = estimate("rules", 0, 0)
        return {
            "summary": note,
            "edits": ops,
            "preview": _diff(ops, scenes),
            "estimate": est,
            "source": "rules",
        }
    if body.dry_run:
        return {"summary": "", "edits": [], "preview": [], "estimate": est, "source": provider}
    if llm is None:
        raise _conflict(
            "Lệnh này cần AI. Thêm khoá Gemini hoặc Claude trong Cài đặt → Kết nối. "
            "Không cần AI: “rút gọn còn 30 giây”, hoặc dùng Mẫu nhịp."
        )
    persona = persona_of(get_kit(session, user))
    catalog = ", ".join(list(acting_mod.ACTIONS)[:40])
    system = (
        f"Bạn là biên tập viên video ngắn của Fanpage “{persona.page_name}”, "
        f"người dẫn tên đúng là “{persona.mascot_name}” (không đổi tên). "
        f"Giọng văn: {persona.tone}. {persona.dna_text}\n"
        "Sửa phân cảnh theo yêu cầu, chỉ trả về những cảnh cần đổi. "
        "Trung thực: không bịa tính năng, "
        "không hứa hẹn, không chèn link. Lời đọc mỗi cảnh ngắn gọn (tối đa ~25 từ). "
        "Không xoá cảnh cuối. transition chỉ được: cut, fade, slide, zoom, wipe. "
        f"acting_action chỉ chọn trong: {catalog}.\n{rules_short()}"
    )
    prompt = (
        f"Yêu cầu: {body.prompt}\n"
        f"Sản phẩm: {product.name if product else 'video nội dung tự do'}\n"
        f"Phân cảnh hiện tại (JSON): {brief}"
    )
    try:
        plan = llm.parse(system, prompt, AiEditPlan, effort="low")
    except AIError as e:
        raise _conflict(str(e)) from e
    ops = _to_ops(plan, scenes)
    return {
        "summary": plan.summary or ("Không có gì cần đổi" if not ops else ""),
        "edits": ops,
        "preview": _diff(ops, scenes),
        "estimate": est,
        "source": provider,
    }


# ------------------------------------------------------------------ phương án cho một cảnh


class VariationIn(BaseModel):
    kind: Literal["text", "acting", "transition"] = "text"


class TextVariants(BaseModel):
    options: list[AiSceneEdit] = Field(min_length=1, max_length=3)


@router.post("/scenes/{scene_id}/variations")
def variations(
    scene_id: int,
    body: VariationIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    """2–3 phương án cho một cảnh để bạn chọn. Chưa áp dụng gì."""
    from reelaff.ai.llm import AIError
    from reelaff.api.brand import get_kit
    from reelaff.ideas.persona import persona_of
    from reelaff.ideas.script_rules import check, rules_short
    from reelaff.storyboard.acting import is_serious
    from reelaff.storyboard.split import strip_links

    scene, video = owned_scene(session, user, scene_id)
    ensure_editable(session, video)
    if body.kind == "transition":
        opts = [t for t in TRANSITIONS if t != scene.transition][:3]
        return {"options": [{"transition": t} for t in opts], "estimate": estimate("rules", 0, 0)}
    if body.kind == "acting":
        current = (json.loads(scene.acting_json) or {}).get("action") if scene.acting_json else None
        picks = acting_mod.suggest_actions(scene.narration, exclude=current, limit=3)
        return {
            "options": [{"acting": {"action": a}} for a in picks],
            "estimate": estimate("rules", 0, 0),
        }
    llm = ai_client(session, c, user)
    provider = llm.provider if llm is not None else "none"
    est = estimate(provider, len(scene.narration) + 300, 600)
    if llm is None:
        raise _conflict("Phương án lời thoại cần AI. Thêm khoá Gemini hoặc Claude trong Cài đặt.")
    persona = persona_of(get_kit(session, user))
    system = (
        f"Viết lại lời đọc + chữ trên màn hình cho một cảnh video ngắn của “{persona.page_name}”, "
        f"người dẫn tên “{persona.mascot_name}”. Giọng văn: {persona.tone}. {persona.dna_text}\n"
        "Trung thực, không link, "
        "mỗi phương án khác hẳn nhau về cách mở câu. Lời đọc ≤ 25 từ, chữ trên màn hình ≤ 8 từ.\n"
        + rules_short()
    )
    try:
        out = llm.parse(
            system,
            f"Lời đọc hiện tại: {scene.narration}\nChữ trên màn hình: {scene.caption}\n"
            "Trả về 3 phương án.",
            TextVariants,
            effort="low",
        )
    except AIError as e:
        raise _conflict(str(e)) from e
    scenes = [s for s in ordered_scenes(session, video.id) if s.narration.strip()]
    idx = next((i for i, s in enumerate(scenes) if s.id == scene.id), None)
    opts = []
    for o in out.options[:3]:
        if o.narration:
            text = strip_links(o.narration.strip())[:400]
            opt = {"narration": text, "caption": strip_links((o.caption or "").strip())[:80]}
            if idx is not None and len(scenes) >= 2:  # kiểm quy chế với cả video (bằng code)
                lines = [text if i == idx else s.narration for i, s in enumerate(scenes)]
                v = check(
                    lines,
                    topic=video.topic or video.title,
                    names=(persona.mascot_name,),
                    greetings=(persona.opening,) if persona.opening else (),
                    serious=is_serious(f"{video.topic} {' '.join(lines)}"),
                )
                mine = [p for p in v.out()["problems"] if p.get("index") == idx]
                opt["rules"] = {"ok": not mine, "problems": mine}
            opts.append(opt)
    # phương án đạt quy chế lên trước
    opts.sort(key=lambda x: not (x.get("rules") or {"ok": True})["ok"])
    return {"options": opts, "estimate": est}


# ------------------------------------------------------------------ lịch sử phiên bản


def _versions(session: Session, video_id: int) -> list[VideoVersion]:
    return list(
        session.exec(
            select(VideoVersion).where(VideoVersion.video_id == video_id).order_by(VideoVersion.id)
        ).all()
    )


def version_out(v: VideoVersion) -> dict:
    return {"id": v.id, "label": v.label, "created_at": v.created_at.isoformat()}


@router.get("/videos/{video_id}/versions")
def list_versions(
    video_id: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> list[dict]:
    owned_video(session, user, video_id)
    return [version_out(v) for v in reversed(_versions(session, video_id))]


class SnapshotIn(BaseModel):
    label: str = Field(default="Tự lưu", max_length=60)
    after_id: int | None = None  # đang ở phiên bản cũ (đã hoàn tác) -> bỏ các bản mới hơn


@router.post("/videos/{video_id}/versions")
def save_version(
    video_id: int,
    body: SnapshotIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    """Tự lưu một phiên bản (gọi sau mỗi thay đổi). Trùng bản mới nhất thì không lưu thêm."""
    video, _ = owned_video(session, user, video_id)
    snap = snapshot_of(ordered_scenes(session, video.id))
    versions = _versions(session, video.id)
    if body.after_id is not None:
        for v in versions:
            if v.id > body.after_id:
                session.delete(v)
        versions = [v for v in versions if v.id <= body.after_id]
    if versions and versions[-1].snapshot_json == snap:
        session.commit()
        return version_out(versions[-1])
    v = VideoVersion(video_id=video.id, label=body.label, snapshot_json=snap)
    session.add(v)
    for old in versions[: max(0, len(versions) + 1 - MAX_VERSIONS)]:
        session.delete(old)
    session.commit()
    return version_out(v)


@router.post("/videos/{video_id}/versions/{version_id}/restore")
def restore_version(
    video_id: int,
    version_id: int,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    """Khôi phục phân cảnh về một phiên bản (dùng cho Hoàn tác / Làm lại và Lịch sử)."""
    video, _ = owned_video(session, user, video_id)
    current = ensure_editable(session, video)
    v = session.get(VideoVersion, version_id)
    if v is None or v.video_id != video.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy phiên bản")
    rows = json.loads(v.snapshot_json)
    folder = c.pipeline.media_dir(video.id) if c.pipeline else None
    keep = {r["id"] for r in rows}
    by_id = {s.id: s for s in current}
    for s in current:
        if s.id not in keep:
            session.delete(s)
    for i, r in enumerate(rows):
        s = by_id.get(r["id"]) or Scene(video_id=video.id, narration=r["narration"])
        before = snapshot_of([s]) if s.id else None
        for f, val in r.items():
            if f in ("id", "position"):
                continue
            setattr(s, f, val)
        s.position = i
        audio_ok = bool(s.audio_path and folder and (folder / s.audio_path).exists())
        if not audio_ok:
            s.audio_path = s.audio_duration = s.timing_json = s.timing_source = None
        if before != snapshot_of([s]) or not s.id:
            if s.status in (SceneStatus.DONE, SceneStatus.FAILED) or not s.id:
                s.status = SceneStatus.DRAFT
            s.preview_path = None
            s.approved = False
        s.updated_at = utcnow()
        session.add(s)
    _back_to_draft(video)
    session.add(video)
    session.commit()
    return _out(session, user, video)
