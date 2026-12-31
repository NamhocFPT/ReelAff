"""Truyện nhiều tập / tập lẻ trong Tạo video: dàn nhân vật -> dàn ý (duyệt) -> từng tập (quy chế
kịch bản, người duyệt từng tập) -> video có mỗi câu một giọng."""

from __future__ import annotations

import json
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from reelaff.ai.llm import AIError
from reelaff.api.deps import AppContext, ai_client, ctx, current_user, get_session
from reelaff.characters import owned_character, owned_series
from reelaff.freeform import SETTINGS
from reelaff.ideas.script_rules import fold
from reelaff.models import Scene, SceneAsset, SceneRole, SceneTemplate, Series, User, Video
from reelaff.story import (
    EMOTION_LABEL,
    MAX_CAST,
    MAX_EPISODES,
    MIN_CAST,
    NARRATOR,
    NARRATOR_NAME,
    OutlineOut,
    StoryError,
    assign_voices,
    can_write,
    cast_members,
    check_episode,
    clean_outline,
    episode_videos,
    estimate,
    fmt_of,
    load,
    memory_entry,
    normalize_lines,
    outline_prompt,
    outline_skeleton,
    planned,
    save,
    speaker_voices,
    voice_warnings,
    voices_locked,
    write_episode,
)
from reelaff.storyboard.acting import keyword_actions, valid_acting
from reelaff.storyboard.acting import plan_transitions as acting_plan_transitions
from reelaff.storyboard.split import estimate_duration, strip_links
from reelaff.tts.engine import PRESET_VOICES, voice_info

router = APIRouter(prefix="/api/stories", tags=["stories"])


def _bad(msg: str, code: int = status.HTTP_409_CONFLICT) -> HTTPException:
    return HTTPException(code, msg)


class CastIn(BaseModel):
    character_id: int
    role: str = Field(default="", max_length=60)
    gender: Literal["", "Nam", "Nữ"] = ""
    voice: str = ""


class StoryIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    mode: Literal["series", "single"] = "series"
    premise: str = Field(default="", max_length=600)
    genre: str = Field(default="", max_length=60)
    episodes_planned: int = Field(default=3, ge=1, le=MAX_EPISODES)
    seconds: int = Field(default=75, ge=30, le=120)
    narrator_on: bool = True
    narrator_voice: str = ""
    setting: str = "studio"
    cast: list[CastIn] = Field(default_factory=list)
    # Đổi giọng khi đã có tập dựng rồi: ask = hỏi trước (409), new = chỉ tập mới, all = cả tập cũ
    reapply: Literal["ask", "new", "all"] = "ask"


def owned_story(session: Session, user: User, sid: int) -> Series:
    s = owned_series(session, user, sid)
    if s is None or s.kind != "story" or s.archived:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy truyện")
    return s


def _check_body(session: Session, user: User, body: StoryIn) -> None:
    ids = [m.character_id for m in body.cast]
    if not MIN_CAST <= len(ids) <= MAX_CAST:
        raise _bad(f"Truyện cần {MIN_CAST}–{MAX_CAST} nhân vật.", 422)
    if len(set(ids)) != len(ids):
        raise _bad("Mỗi nhân vật chỉ chọn một lần.", 422)
    for cid in ids:
        if owned_character(session, user, cid) is None:
            raise _bad("Nhân vật không có trong Xưởng nhân vật của bạn.", 422)
    for v in [m.voice for m in body.cast] + [body.narrator_voice]:
        if v and v not in PRESET_VOICES:
            raise _bad(f"Không có giọng {v}.", 422)
    if body.setting not in SETTINGS:
        raise _bad("Bối cảnh không có trong danh sách.", 422)


def _revoice_plan(session: Session, data: dict, new_voices: dict[str, str]) -> list[tuple]:
    """Tập đã dựng mà giọng chốt khác giọng mới: [(số tập, video, {người nói: giọng mới})]."""
    plan = []
    for k, d in data.get("drafts", {}).items():
        v = session.get(Video, d.get("video_id") or 0)
        if v is None or v.deleted_at is not None:
            continue
        old = d.get("voices") or {}
        want = {sp: x for sp, x in new_voices.items() if x and old.get(sp) and old[sp] != x}
        if want:
            plan.append((k, v, want))
    return plan


def _voiced_story(session: Session, v: Video, speakers: set[str]) -> list[Scene]:
    scenes = session.exec(select(Scene).where(Scene.video_id == v.id)).all()
    return [sc for sc in scenes if sc.audio_path and sc.speaker in speakers]


def _revoice(session: Session, data: dict, plan: list[tuple]) -> dict:
    from reelaff.api.characters import _REVOICE_OK
    from reelaff.api.storyboard import BUSY, _back_to_draft, _reset_outputs

    changed = skipped = reset = 0
    for k, v, want in plan:
        scenes = session.exec(select(Scene).where(Scene.video_id == v.id)).all()
        if v.status not in _REVOICE_OK or any(sc.status in BUSY for sc in scenes):
            skipped += 1  # đã đăng / đang dựng: giữ nguyên
            continue
        for sc in _voiced_story(session, v, set(want)):
            approved = sc.approved
            _reset_outputs(sc)
            sc.approved = approved
            session.add(sc)
            reset += 1
        data["drafts"][k]["voices"] = {**(data["drafts"][k].get("voices") or {}), **want}
        _back_to_draft(v)
        session.add(v)
        changed += 1
    return {"changed": changed, "skipped": skipped, "scenes": reset}


def _apply(session: Session, user: User, s: Series, body: StoryIn) -> tuple[list[str], dict | None]:
    data = load(s)
    old_voices = speaker_voices(session, user.id, data)
    cast = [
        {
            "character_id": m.character_id,
            "role": m.role.strip(),
            "gender": m.gender,
            "voice": m.voice or (owned_character(session, user, m.character_id).voice or ""),  # type: ignore[union-attr]
            "name": owned_character(session, user, m.character_id).name,  # type: ignore[union-attr]
        }
        for m in body.cast
    ]
    narrator = {"on": body.narrator_on, "voice": body.narrator_voice if body.narrator_on else ""}
    warns = assign_voices(cast, narrator, voice_info())
    new_data = {
        **data,
        "mode": body.mode,
        "premise": body.premise.strip(),
        "genre": body.genre.strip(),
        "episodes_planned": 1 if body.mode == "single" else body.episodes_planned,
        "seconds": body.seconds,
        "narrator": narrator,
        "cast": [{k: m[k] for k in ("character_id", "role", "gender", "voice")} for m in cast],
    }
    revoiced = None
    if voices_locked(data):
        new_voices = speaker_voices(session, user.id, new_data)
        if set(old_voices) - set(new_voices):
            raise _bad("Đã dựng tập đầu: không bỏ nhân vật đã nói trong truyện.")
        # Đổi giọng: hỏi trước như chuỗi theo chủ đề (tập cũ giữ giọng đã chốt nếu chọn "tập mới")
        plan = _revoice_plan(session, data, new_voices)
        if plan and body.reapply == "ask":
            voiced = sum(len(_voiced_story(session, v, set(w))) for _, v, w in plan)
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                {
                    "code": "voice_reread",
                    "message": (
                        f"Đổi giọng ảnh hưởng {len(plan)} tập đã dựng, {voiced} cảnh đã có tiếng. "
                        "Chọn chỉ áp dụng cho tập mới, hoặc cả tập cũ (các cảnh đó phải đọc lại)."
                    ),
                    "episodes": len(plan),
                    "scenes": voiced,
                },
            )
        if plan and body.reapply == "all":
            revoiced = _revoice(session, new_data, plan)
    if planned(new_data) != planned(data) or new_data["mode"] != data["mode"]:
        if data.get("outline"):
            new_data["outline"] = clean_outline(data["outline"], planned(new_data))
            new_data["outline_approved"] = False
    s.name = body.name.strip()
    s.description = body.premise.strip()[:500]
    s.setting = body.setting
    s.host_id = body.cast[0].character_id
    s.guest_id = body.cast[1].character_id if len(body.cast) > 1 else None
    save(session, s, new_data)
    return warns, revoiced


def story_out(session: Session, user: User, s: Series, llm=None) -> dict:
    data = load(s)
    cast = cast_members(session, user.id, data)
    info = voice_info()
    vids = episode_videos(session, s)
    episodes = []
    eps = (data.get("outline") or {}).get("episodes", [])
    for n in range(1, planned(data) + 1):
        d = data["drafts"].get(str(n)) or {}
        v = vids.get(n)
        episodes.append(
            {
                "no": n,
                "outline": eps[n - 1] if n - 1 < len(eps) else None,
                "fmt": fmt_of(data, n),
                "state": d.get("state", "empty"),
                "lines": d.get("lines", []),
                "caption": d.get("caption", ""),
                "rules": d.get("rules"),
                "rewritten": d.get("rewritten", False),
                "accepted": d.get("accepted", False),
                "flags": d.get("flags", []),
                "by": d.get("by", ""),
                "can_write": can_write(data, n),
                "video_id": v.id if v else None,
                "video_status": v.status.value if v else None,
            }
        )
    return {
        "id": s.id,
        "name": s.name,
        "setting": s.setting,
        "mode": data["mode"],
        "premise": data["premise"],
        "genre": data["genre"],
        "episodes_planned": planned(data),
        "seconds": data["seconds"],
        "narrator": data["narrator"],
        "cast": [
            {
                "character_id": m["character_id"],
                "key": m["key"],
                "name": m["name"],
                "role": m.get("role", ""),
                "gender": m.get("gender", ""),
                "voice": m.get("voice", ""),
                "voice_info": info.get(m.get("voice", ""), {}),
            }
            for m in cast
        ],
        "voice_warnings": voice_warnings(cast, data["narrator"], info),
        "voices_locked": voices_locked(data),
        "outline": data.get("outline"),
        "outline_by": data.get("outline_by", ""),
        "outline_approved": data.get("outline_approved", False),
        "memory": data.get("memory", []),
        "episodes": episodes,
        "emotions": EMOTION_LABEL,
        "narrator_name": NARRATOR_NAME,
        "has_key": llm is not None if llm is not False else None,
    }


@router.get("")
def list_stories(user: User = Depends(current_user), session: Session = Depends(get_session)):
    rows = session.exec(
        select(Series).where(
            Series.user_id == user.id,
            Series.kind == "story",
            Series.archived.is_(False),  # type: ignore[union-attr]
        )
    ).all()
    out = []
    for s in rows:
        data = load(s)
        done = sum(1 for d in data["drafts"].values() if d.get("state") == "approved")
        out.append(
            {
                "id": s.id,
                "name": s.name,
                "mode": data["mode"],
                "episodes_planned": planned(data),
                "approved": done,
            }
        )
    return out


@router.post("", status_code=status.HTTP_201_CREATED)
def create_story(
    body: StoryIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    _check_body(session, user, body)
    s = Series(user_id=user.id, name=body.name.strip(), kind="story")
    session.add(s)
    session.flush()
    _apply(session, user, s, body)
    session.commit()
    session.refresh(s)
    return story_out(session, user, s, ai_client(session, c, user))


@router.get("/{sid}")
def get_story(
    sid: int,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    return story_out(session, user, owned_story(session, user, sid), ai_client(session, c, user))


@router.put("/{sid}")
def update_story(
    sid: int,
    body: StoryIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    s = owned_story(session, user, sid)
    _check_body(session, user, body)
    _, revoiced = _apply(session, user, s, body)
    session.commit()
    out = story_out(session, user, s, ai_client(session, c, user))
    if revoiced is not None:
        out["revoiced"] = revoiced
    return out


@router.get("/{sid}/estimate")
def estimate_step(
    sid: int,
    step: Literal["outline", "episode"],
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    """Trước mỗi bước: tối đa bao nhiêu lần gọi AI, tốn tối đa bao nhiêu (ước tính)."""
    owned_story(session, user, sid)
    return estimate(ai_client(session, c, user), step)


# ---------- Dàn ý ----------


@router.post("/{sid}/outline")
def write_outline(
    sid: int,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    s = owned_story(session, user, sid)
    data = load(s)
    if any(d.get("state") == "approved" for d in data["drafts"].values()):
        raise _bad("Đã duyệt tập đầu: sửa dàn ý bằng tay thay vì viết lại cả truyện.")
    cast = cast_members(session, user.id, data)
    llm = ai_client(session, c, user)
    note = ""
    if llm is not None:
        system, prompt = outline_prompt(s.name, data, cast)
        try:
            raw: OutlineOut = llm.parse(system, prompt, OutlineOut, effort="medium")
            data["outline"] = clean_outline(raw.model_dump(), planned(data))
            data["outline_by"] = "ai"
        except AIError as e:
            note = f"AI lỗi ({e}); đã tạo khung dàn ý để bạn tự điền."
    if llm is None or note:
        data["outline"] = outline_skeleton(s.name, data)
        data["outline_by"] = "rules"
        note = note or "Chưa có khoá AI: đã tạo khung dàn ý để bạn tự điền."
    data["outline_approved"] = False
    save(session, s, data)
    session.commit()
    return {**story_out(session, user, s, llm), "note": note}


class EpisodeOutlineIn(BaseModel):
    title: str = Field(default="", max_length=80)
    summary: str = Field(default="", max_length=500)
    question: str = Field(default="", max_length=200)
    cliff: str = Field(default="", max_length=200)


class OutlineIn(BaseModel):
    title: str = Field(default="", max_length=80)
    logline: str = Field(default="", max_length=400)
    episodes: list[EpisodeOutlineIn]


@router.put("/{sid}/outline")
def edit_outline(
    sid: int,
    body: OutlineIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    s = owned_story(session, user, sid)
    data = load(s)
    approved_eps = {int(k) for k, d in data["drafts"].items() if d.get("state") == "approved"}
    old = (data.get("outline") or {}).get("episodes", [])
    new = clean_outline(body.model_dump(), planned(data))
    for n in approved_eps:  # tập đã duyệt giữ nguyên dàn ý (lời đã viết theo dàn ý đó)
        if n - 1 < len(old):
            new["episodes"][n - 1] = old[n - 1]
    data["outline"] = new
    data["outline_approved"] = bool(approved_eps) and data.get("outline_approved", False)
    save(session, s, data)
    session.commit()
    return story_out(session, user, s)


@router.post("/{sid}/outline/approve")
def approve_outline(
    sid: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    s = owned_story(session, user, sid)
    data = load(s)
    eps = (data.get("outline") or {}).get("episodes", [])
    if not eps:
        raise _bad("Chưa có dàn ý.")
    empty = [e["no"] for e in eps if not e.get("summary", "").strip()]
    if empty:
        raise _bad(f"Tập {', '.join(map(str, empty))} chưa có diễn biến.", 422)
    if data["mode"] == "series":
        no_cliff = [e["no"] for e in eps[:-1] if not e.get("cliff", "").strip()]
        if no_cliff:
            raise _bad(f"Tập {', '.join(map(str, no_cliff))} chưa có chỗ dẫn sang tập sau.", 422)
    data["outline_approved"] = True
    save(session, s, data)
    session.commit()
    return story_out(session, user, s)


# ---------- Từng tập ----------


def _draft(data: dict, n: int) -> dict:
    return data["drafts"].setdefault(str(n), {})


@router.post("/{sid}/episodes/{n}/write")
def write_ep(
    sid: int,
    n: int,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    s = owned_story(session, user, sid)
    data = load(s)
    why = can_write(data, n)
    if why:
        raise _bad(why)
    d = data["drafts"].get(str(n)) or {}
    if d.get("state") == "approved":
        raise _bad("Tập này đã duyệt. Bỏ duyệt rồi mới viết lại.")
    llm = ai_client(session, c, user)
    if llm is None:
        raise _bad("Chưa có khoá AI: viết lời thoại tập này bằng tay (miễn phí).")
    cast = cast_members(session, user.id, data)
    try:
        out = write_episode(llm, s.name, data, cast, n)
    except (AIError, StoryError) as e:
        raise _bad(f"AI chưa viết được tập này: {e}") from e
    data["drafts"][str(n)] = {**out, "accepted": False, "flags": []}
    save(session, s, data)
    session.commit()
    return story_out(session, user, s, llm)


class LineIn(BaseModel):
    speaker: str = Field(max_length=40)
    text: str = Field(max_length=300)
    emotion: str = "neutral"
    action: str = Field(default="", max_length=60)


class EpisodeIn(BaseModel):
    lines: list[LineIn] = Field(min_length=2, max_length=24)
    caption: str = Field(default="", max_length=200)


@router.put("/{sid}/episodes/{n}")
def edit_ep(
    sid: int,
    n: int,
    body: EpisodeIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    """Sửa lời thoại bằng tay: kiểm quy chế bằng code (không tốn lượt AI)."""
    s = owned_story(session, user, sid)
    data = load(s)
    why = can_write(data, n)
    if why:
        raise _bad(why)
    d = _draft(data, n)
    if d.get("state") == "approved":
        raise _bad("Tập này đã duyệt. Bỏ duyệt rồi mới sửa.")
    cast = cast_members(session, user.id, data)
    raw = [{**ln.model_dump(), "text": strip_links(ln.text)} for ln in body.lines]
    lines, _ = normalize_lines(raw, cast, bool(data["narrator"].get("on")))
    _, verdict = check_episode(s.name, data, cast, n, lines)
    d.update(
        {
            "lines": lines,
            "caption": strip_links(body.caption).strip(),
            "rules": verdict,
            "state": "written" if verdict["ok"] else "needs_fix",
            "accepted": False,
            "by": d.get("by") or "manual",
            "plan": None,
        }
    )
    save(session, s, data)
    session.commit()
    return story_out(session, user, s)


@router.post("/{sid}/episodes/{n}/accept")
def accept_ep(
    sid: int, n: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    """ "Vẫn dùng": người dùng chọn giữ lời chưa đạt quy chế (trừ người nói lạ)."""
    s = owned_story(session, user, sid)
    data = load(s)
    d = data["drafts"].get(str(n)) or {}
    if d.get("state") != "needs_fix":
        raise _bad("Tập này không ở trạng thái Cần sửa.")
    if any(str(ln.get("speaker", "")).startswith("?") for ln in d.get("lines", [])):
        raise _bad("Có người nói không trong dàn nhân vật: sửa tên người nói trước.")
    d["accepted"] = True
    d["state"] = "written"
    save(session, s, data)
    session.commit()
    return story_out(session, user, s)


@router.post("/{sid}/episodes/{n}/approve")
def approve_ep(
    sid: int, n: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    """Người duyệt lời tập n: ghi trí nhớ truyện, mở khoá viết tập n+1."""
    s = owned_story(session, user, sid)
    data = load(s)
    d = data["drafts"].get(str(n)) or {}
    if d.get("state") != "written":
        raise _bad("Lời tập này chưa đạt quy chế: sửa, hoặc bấm Vẫn dùng trước khi duyệt.")
    d["state"] = "approved"
    data["memory"] = [m for m in data["memory"] if m.get("episode") != n] + [memory_entry(n, d)]
    data["memory"].sort(key=lambda m: m["episode"])
    save(session, s, data)
    session.commit()
    return story_out(session, user, s)


@router.post("/{sid}/episodes/{n}/unapprove")
def unapprove_ep(
    sid: int, n: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    s = owned_story(session, user, sid)
    data = load(s)
    d = data["drafts"].get(str(n)) or {}
    later = [k for k, x in data["drafts"].items() if int(k) > n and x.get("state") == "approved"]
    if later:
        raise _bad(
            f"Tập {', '.join(sorted(later))} đã duyệt dựa trên tập này: bỏ duyệt các tập sau trước."
        )
    if episode_videos(session, s).get(n):
        raise _bad("Tập này đã có video. Sửa trong Phân cảnh, hoặc xoá video rồi bỏ duyệt.")
    if d.get("state") == "approved":
        d["state"] = "written"
        data["memory"] = [m for m in data["memory"] if m.get("episode") != n]
    save(session, s, data)
    session.commit()
    return story_out(session, user, s)


# Hành động hay gặp trong truyện -> hoạt cảnh có sẵn (khi bộ từ khoá chung không nhận ra)
ACTION_WORDS = (
    ("chay", "jog"),
    ("ngac nhien", "surprised"),
    ("bat ngo", "surprised"),
    ("cuoi", "laugh"),
    ("ke chuyen", "tell"),
    ("ban do", "point_map"),
    ("dien thoai", "phone"),
    ("ngu", "sleep"),
    ("hoc bai", "study"),
    ("nau", "cook"),
    ("an mung", "celebrate"),
)


def _acting(line: dict) -> str | None:
    # Chỉ theo hành động tác giả ghi cho người nói (lời thoại dễ khớp nhầm, vd "chìa khoá đồng")
    act_text = line.get("action", "")
    found = keyword_actions(act_text) if act_text else []
    if act_text and not found:
        f = fold(act_text)
        found = [a for w, a in ACTION_WORDS if w in f][:1]
    raw = {"action": found[0], "emotion": line.get("emotion")} if found else None
    act = valid_acting(raw)
    return json.dumps(act, ensure_ascii=False) if act else None


@router.post("/{sid}/episodes/{n}/video")
def build_episode_video(
    sid: int, n: int, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    """Tạo video của tập: mỗi câu một cảnh, người nói đọc bằng giọng cố định của mình."""
    s = owned_story(session, user, sid)
    data = load(s)
    d = data["drafts"].get(str(n)) or {}
    if d.get("state") != "approved":
        raise _bad("Duyệt lời tập này trước khi tạo video.")
    if episode_videos(session, s).get(n):
        raise _bad("Tập này đã có video.")
    cast = cast_members(session, user.id, data)
    voices = speaker_voices(session, user.id, data)
    keys = set(voices)
    flags = [
        f"Dòng {i + 1}: người nói không có trong dàn nhân vật."
        for i, ln in enumerate(d["lines"])
        if ln["speaker"] not in keys
    ]
    if flags:
        d["flags"] = flags
        save(session, s, data)
        session.commit()
        raise _bad(" ".join(flags), 422)
    ep = ((data.get("outline") or {}).get("episodes") or [{}] * n)[n - 1]
    total = planned(data)
    label = f"Tập {n}/{total}" if total > 1 else "Tập lẻ"
    title = f"{s.name} · {label}: {ep.get('title', '')}".strip(": ")[:120]
    caption = f"{s.name} – {label}" + (f": {d['caption']}" if d.get("caption") else "")
    video = Video(
        user_id=user.id,
        kind="free",
        topic=s.name,
        title=title,
        caption=caption[:400],
        setting=s.setting or "studio",
        voice=voices.get(NARRATOR) or (cast[0]["voice"] if cast else None),
        use_friend=len(cast) > 1,
        host_id=cast[0]["character_id"] if cast else None,
        guest_id=cast[1]["character_id"] if len(cast) > 1 else None,
        series_id=s.id,
        episode=n,
        script_text="\n".join(f"{ln['name']}: {ln['text']}" for ln in d["lines"]),
        split_source="story",
        rules_json=json.dumps(d.get("rules") or {}, ensure_ascii=False),
    )
    session.add(video)
    session.flush()
    # Chuyển cảnh theo mạch: cắt thẳng giữa các câu thoại, mờ qua đen khi lời đổi thời gian
    flow = acting_plan_transitions(
        [{"narration": ln["text"], "role": None} for ln in d["lines"]], [None] * len(d["lines"])
    )
    for i, ln in enumerate(d["lines"]):
        session.add(
            Scene(
                video_id=video.id,  # type: ignore[arg-type]
                position=i,
                role=SceneRole.HOOK if i == 0 else SceneRole.PROOF,
                narration=ln["text"],
                caption=ln["text"][:80],
                visual=ln.get("action", ""),
                asset=SceneAsset.MASCOT,
                duration=estimate_duration(ln["text"]),
                template=SceneTemplate.CAST,
                speaker=ln["speaker"],
                emotion=ln.get("emotion", "neutral"),
                acting_json=_acting(ln),
                transition=flow[i],
            )
        )
    s.next_episode = max(s.next_episode, n + 1)
    d["video_id"] = video.id
    d["voices"] = voices
    d["flags"] = []
    save(session, s, data)
    session.commit()
    return {"video_id": video.id, **story_out(session, user, s)}
