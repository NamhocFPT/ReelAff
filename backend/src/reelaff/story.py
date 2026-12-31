"""Truyện nhiều tập / tập lẻ: dàn nhân vật (mỗi người một giọng cố định), dàn ý cả truyện
(người dùng duyệt trước), viết từng tập theo quy chế kịch bản, trí nhớ truyện qua các tập.

Truyện là một Chuỗi (Series.kind = "story"): dùng lại số tập, nhân vật trong Xưởng nhân vật,
giọng preset VieNeu (không nhái giọng). Dữ liệu riêng của truyện nằm trong Series.story_json.
"""

from __future__ import annotations

import json
import re
from typing import Literal

from pydantic import BaseModel, Field
from sqlmodel import Session, select

from reelaff.ideas.script_rules import (
    ScriptPlan,
    check,
    fold,
    merge_fixed,
    rewrite_prompt,
    rules_for,
)
from reelaff.models import Character, Series, Video, VideoStatus

NARRATOR = "narrator"
NARRATOR_NAME = "Người dẫn truyện"
EMOTIONS = ("neutral", "happy", "sad", "surprised", "excited", "sleepy")
EMOTION_LABEL = {
    "neutral": "bình thường",
    "happy": "vui",
    "sad": "buồn",
    "surprised": "ngạc nhiên",
    "excited": "hào hứng",
    "sleepy": "mệt mỏi",
}
MIN_CAST, MAX_CAST = 2, 4
MAX_EPISODES = 12
MAX_LINES = 24
WORDS_PER_SEC = 4.0
LINE_MAX_CHARS = 160
# Dàn ý: 1 lần gọi. Một tập: 1 lần viết + tối đa 1 lần viết lại phần chưa đạt quy chế.
CALLS = {"outline": 1, "episode": 2}
TOKENS = {"outline": (2500, 1800), "episode": (4000, 3500)}  # (vào, ra) mỗi lần gọi, ước tính


class StoryError(ValueError):
    """Lỗi người dùng sửa được (tiếng Việt)."""


# ---------- Dữ liệu truyện (Series.story_json) ----------


def default_story() -> dict:
    return {
        "mode": "series",  # series = nhiều tập | single = tập lẻ
        "premise": "",
        "genre": "",
        "episodes_planned": 3,
        "seconds": 75,
        "narrator": {"on": True, "voice": ""},
        "cast": [],  # [{character_id, role, gender, voice}]
        "outline": None,  # {title, logline, episodes: [{no, title, summary, question, cliff}]}
        "outline_by": "",
        "outline_approved": False,
        "memory": [],  # [{episode, facts, relations, open_threads}]
        "drafts": {},  # "n": {lines, plan, rules, rewritten, state, video_id, voices, flags}
    }


def load(s: Series) -> dict:
    try:
        data = json.loads(s.story_json or "{}")
    except (TypeError, ValueError):
        data = {}
    return {**default_story(), **(data if isinstance(data, dict) else {})}


def save(session: Session, s: Series, data: dict) -> None:
    s.story_json = json.dumps(data, ensure_ascii=False)
    s.voices_json = json.dumps(cast_voice_map(data), ensure_ascii=False)
    session.add(s)


def cast_voice_map(data: dict) -> dict[str, str]:
    """Giọng từng nhân vật của truyện theo id nhân vật: cùng chỗ lưu với chuỗi theo chủ đề
    (Series.voices_json), để mọi nơi đọc giọng của chuỗi một cách."""
    out: dict[str, str] = {}
    for m in data.get("cast", []):
        cid, voice = int(m.get("character_id") or 0), m.get("voice") or ""
        if cid and voice:
            out[str(cid)] = voice
    return out


def pinned_voices(data: dict, video_id: int | None) -> dict[str, str]:
    """Giọng đã chốt cho tập (lúc dựng, hoặc khi người dùng chọn đổi cả tập cũ)."""
    for d in data.get("drafts", {}).values():
        if video_id and d.get("video_id") == video_id:
            return dict(d.get("voices") or {})
    return {}


def planned(data: dict) -> int:
    return (
        1 if data.get("mode") == "single" else max(1, min(MAX_EPISODES, data["episodes_planned"]))
    )


def fmt_of(data: dict, n: int) -> str:
    """Kiểu kết của tập n theo quy chế: tập có phần sau / tập cuối / video lẻ."""
    if data.get("mode") == "single":
        return "standalone"
    return "final" if n >= planned(data) else "episode"


# ---------- Dàn nhân vật + giọng ----------


def cast_members(session: Session, user_id: int, data: dict) -> list[dict]:
    """Dàn nhân vật kèm nhân vật thật trong Xưởng (bỏ người đã bị xoá / không thuộc tài khoản)."""
    out = []
    for m in data.get("cast", []):
        ch = session.get(Character, int(m.get("character_id") or 0))
        if ch is None or ch.user_id != user_id:
            continue
        out.append({**m, "key": f"c{ch.id}", "name": ch.name, "character": ch})
    return out


def assign_voices(cast: list[dict], narrator: dict, info: dict[str, dict]) -> list[str]:
    """Tự gán giọng khác nhau cho người chưa có giọng: hợp giới tính khi biết, ưu tiên giọng
    tự nhiên cho nhân vật, giọng kể chuyện cho người dẫn truyện. Trả về cảnh báo trùng giọng."""
    names = list(info)
    used = {m["voice"] for m in cast if m.get("voice")}
    if narrator.get("on") and narrator.get("voice"):
        used.add(narrator["voice"])

    def pick(gender: str, prefer: str) -> str:
        pool = [v for v in names if v not in used]
        same = [v for v in pool if not gender or info[v].get("gender") == gender]
        ranked = sorted(same or pool, key=lambda v: prefer not in fold(info[v].get("style", "")))
        return ranked[0] if ranked else (names[0] if names else "")

    for m in cast:
        if not m.get("voice"):
            m["voice"] = pick(m.get("gender", ""), "tu nhien")
            used.add(m["voice"])
    if narrator.get("on") and not narrator.get("voice"):
        narrator["voice"] = pick("", "ke chuyen")
    return voice_warnings(cast, narrator, info)


def voice_warnings(cast: list[dict], narrator: dict, info: dict[str, dict]) -> list[str]:
    seen: dict[str, str] = {}
    warns: list[str] = []
    people = [
        (m.get("name") or f"Nhân vật {i + 1}", m.get("voice", "")) for i, m in enumerate(cast)
    ]
    if narrator.get("on"):
        people.append((NARRATOR_NAME, narrator.get("voice", "")))
    for who, voice in people:
        if not voice:
            continue
        if voice in seen:
            warns.append(f"{seen[voice]} và {who} cùng giọng {voice}: người xem khó phân biệt.")
        else:
            seen[voice] = who
    for m in cast:
        g, v = m.get("gender", ""), m.get("voice", "")
        if g and v and info.get(v, {}).get("gender") and info[v]["gender"] != g:
            warns.append(f"{m.get('name')}: giọng {v} là giọng {info[v]['gender'].lower()}.")
    return warns


def voices_locked(data: dict) -> bool:
    """Đã dựng tập nào chưa: từ đó giọng mỗi nhân vật cố định cho mọi tập sau."""
    return any(d.get("video_id") for d in data.get("drafts", {}).values())


def speaker_voices(session: Session, user_id: int, data: dict) -> dict[str, str]:
    voices = {m["key"]: m.get("voice", "") for m in cast_members(session, user_id, data)}
    if data["narrator"].get("on"):
        voices[NARRATOR] = data["narrator"].get("voice", "")
    return voices


# ---------- Khung trả về của AI ----------


class EpisodeOutline(BaseModel):
    title: str = Field(description="Tên tập, ngắn")
    summary: str = Field(description="Chuyện gì xảy ra trong tập, 2–3 câu")
    question: str = Field(description="Câu hỏi tập này mở ra và trả lời")
    cliff: str = Field(
        description="Sự kiện / câu hỏi CỤ THỂ còn bỏ ngỏ dẫn sang tập sau (tập cuối: để trống)"
    )


class OutlineOut(BaseModel):
    title: str = Field(description="Tên truyện")
    logline: str = Field(description="Tóm tắt cả truyện trong 1–2 câu")
    episodes: list[EpisodeOutline] = Field(description="Đúng số tập được yêu cầu, theo thứ tự")


class LineOut(BaseModel):
    speaker: str = Field(description="Tên người nói, đúng một tên trong dàn nhân vật")
    text: str = Field(description="Lời thoại, tối đa 2 câu ngắn")
    emotion: Literal["neutral", "happy", "sad", "surprised", "excited", "sleepy"] = "neutral"
    action: str = Field(default="", description="Hành động ngắn của người nói (vd: chỉ tay, chạy)")


class MemoryOut(BaseModel):
    facts: list[str] = Field(description="Sự thật đã xảy ra trong tập (để tập sau không mâu thuẫn)")
    relations: list[str] = Field(description="Quan hệ giữa các nhân vật sau tập này")
    open_threads: list[str] = Field(description="Câu hỏi / chuyện còn bỏ ngỏ")


class EpisodeOut(BaseModel):
    lines: list[LineOut] = Field(description="Lời thoại theo thứ tự; câu 1 là câu mở đầu")
    caption: str = Field(description="Caption đăng kèm, 1 câu, không hashtag, không link")
    plan: ScriptPlan
    memory: MemoryOut


# ---------- Prompt ----------


def _cast_text(cast: list[dict], narrator: dict) -> str:
    rows = []
    for m in cast:
        ch: Character = m["character"]
        bits = [f"- {ch.name}"]
        if m.get("role"):
            bits.append(f"vai: {m['role']}")
        if m.get("gender"):
            bits.append(f"giới tính: {m['gender'].lower()}")
        if ch.personality:
            bits.append(f"tính cách, cách nói: {ch.personality}")
        if ch.catchphrase:
            bits.append(f"câu cửa miệng: {ch.catchphrase}")
        rows.append("; ".join(bits))
    if narrator.get("on"):
        rows.append(f"- {NARRATOR_NAME}: kể ngắn để nối cảnh (không thoại thay nhân vật)")
    return "\n".join(rows)


def outline_prompt(name: str, data: dict, cast: list[dict]) -> tuple[str, str]:
    n = planned(data)
    system = (
        "Bạn là biên kịch truyện ngắn dạng video dọc tiếng Việt (Reels/TikTok), mỗi tập "
        f"{data['seconds']} giây. Viết dàn ý cả truyện: mỗi tập có câu hỏi riêng được trả lời "
        "trong tập, và (trừ tập cuối) một sự kiện / câu hỏi cụ thể dẫn sang tập sau. Chỉ dùng "
        "các nhân vật đã cho, giữ tính cách nhất quán. Không bạo lực máu me, không người thật, "
        "không thương hiệu thật."
    )
    prompt = (
        f"Tên tạm: {name}\nÝ tưởng: {data['premise'] or '(tự chọn từ dàn nhân vật)'}\n"
        f"Thể loại: {data.get('genre') or 'tự chọn'}\n"
        f"{'Tập lẻ (1 tập trọn vẹn)' if n == 1 else f'{n} tập'}\n"
        f"Dàn nhân vật:\n{_cast_text(cast, data['narrator'])}"
    )
    return system, prompt


def _memory_text(data: dict, upto: int) -> str:
    rows = []
    for m in data.get("memory", []):
        if m.get("episode", 0) >= upto:
            continue
        for k, label in (
            ("facts", "Đã xảy ra"),
            ("relations", "Quan hệ"),
            ("open_threads", "Bỏ ngỏ"),
        ):
            for x in m.get(k, []):
                rows.append(f"- Tập {m['episode']} · {label}: {x}")
    return "\n".join(rows[-30:]) or "(chưa có — đây là tập đầu)"


def episode_prompt(name: str, data: dict, cast: list[dict], n: int) -> tuple[str, str]:
    eps = (data.get("outline") or {}).get("episodes", [])
    ep = eps[n - 1] if n - 1 < len(eps) else {}
    nxt = eps[n] if n < len(eps) else None
    fmt = fmt_of(data, n)
    next_outline = f"{nxt.get('title', '')}: {nxt.get('summary', '')}" if nxt else ""
    speakers = [m["name"] for m in cast] + ([NARRATOR_NAME] if data["narrator"].get("on") else [])
    system = (
        "Bạn là biên kịch truyện video dọc tiếng Việt. Viết lời thoại một tập: mỗi dòng là một "
        "người nói (đúng tên trong dàn nhân vật), lời ngắn, tự nhiên như nói thật, đúng tính "
        f"cách từng người. Tổng khoảng {data['seconds']} giây khi đọc (khoảng "
        f"{max(8, data['seconds'] // 5)}–{min(MAX_LINES, data['seconds'] // 3)} dòng). Không mâu "
        "thuẫn với trí nhớ truyện; không thêm nhân vật mới biết nói. Không người thật, không "
        "thương hiệu thật, không máu me.\n\n" + rules_for(fmt, next_outline)
    )
    prompt = (
        f"Truyện: {name}\nTóm tắt: {(data.get('outline') or {}).get('logline', '')}\n"
        f"Tập {n}/{planned(data)}: {ep.get('title', '')}\n"
        f"Diễn biến: {ep.get('summary', '')}\nCâu hỏi của tập: {ep.get('question', '')}\n"
        + (f"Dẫn sang tập sau bằng: {ep.get('cliff', '')}\n" if fmt == "episode" else "")
        + f"\nDàn nhân vật (chỉ dùng các tên: {', '.join(speakers)}):\n"
        + _cast_text(cast, data["narrator"])
        + f"\n\nTrí nhớ truyện:\n{_memory_text(data, n)}"
    )
    return system, prompt


# ---------- Dàn ý không cần AI (khung để tự điền) ----------


def outline_skeleton(name: str, data: dict) -> dict:
    n = planned(data)
    eps = []
    for i in range(1, n + 1):
        eps.append(
            {
                "no": i,
                "title": f"Tập {i}" if n > 1 else name,
                "summary": "",
                "question": "",
                "cliff": "" if i == n else "",
            }
        )
    return {"title": name, "logline": data.get("premise", ""), "episodes": eps}


def clean_outline(raw: dict, n: int) -> dict:
    eps = []
    for i, e in enumerate((raw.get("episodes") or [])[:n]):
        eps.append(
            {
                "no": i + 1,
                "title": str(e.get("title", "")).strip()[:80] or f"Tập {i + 1}",
                "summary": str(e.get("summary", "")).strip()[:500],
                "question": str(e.get("question", "")).strip()[:200],
                "cliff": "" if i + 1 == n else str(e.get("cliff", "")).strip()[:200],
            }
        )
    while len(eps) < n:
        eps.append(
            {
                "no": len(eps) + 1,
                "title": f"Tập {len(eps) + 1}",
                "summary": "",
                "question": "",
                "cliff": "",
            }
        )
    return {
        "title": str(raw.get("title", "")).strip()[:80],
        "logline": str(raw.get("logline", "")).strip()[:400],
        "episodes": eps,
    }


# ---------- Lời thoại: chuẩn hoá + kiểm ----------


def _speaker_key(name: str, cast: list[dict], narrator_on: bool) -> str | None:
    f = fold(name)
    if narrator_on and (
        f in ("narrator", fold(NARRATOR_NAME), "nguoi ke", "nguoi ke chuyen") or not f
    ):
        return NARRATOR
    for m in cast:
        if fold(m["name"]) == f or m["key"] == name:
            return m["key"]
    return None


def normalize_lines(
    raw: list[dict], cast: list[dict], narrator_on: bool
) -> tuple[list[dict], list[str]]:
    """Lời thoại sạch: người nói phải có trong dàn nhân vật (người lạ bị gắn cờ, giữ nguyên để
    người dùng thấy và sửa), cảm xúc trong danh mục, lời không quá dài."""
    out, flags = [], []
    for i, r in enumerate(raw[:MAX_LINES]):
        text = re.sub(r"\s+", " ", str(r.get("text", ""))).strip()[:LINE_MAX_CHARS]
        if not text:
            continue
        name = str(r.get("speaker", "")).strip()
        key = _speaker_key(name, cast, narrator_on)
        if key is None:
            flags.append(f'Dòng {i + 1}: "{name or "(trống)"}" không có trong dàn nhân vật.')
        emo = r.get("emotion") if r.get("emotion") in EMOTIONS else "neutral"
        out.append(
            {
                "speaker": key or f"?{name}"[:40],
                "name": name
                if key is None
                else (
                    NARRATOR_NAME
                    if key == NARRATOR
                    else next(m["name"] for m in cast if m["key"] == key)
                ),
                "text": text,
                "emotion": emo,
                "action": str(r.get("action", "")).strip()[:60],
            }
        )
    return out, flags


def unknown_speakers(lines: list[dict]) -> list[str]:
    return [
        f'Dòng {i + 1}: "{ln.get("name") or ln["speaker"][1:]}" không có trong dàn nhân vật.'
        for i, ln in enumerate(lines)
        if str(ln.get("speaker", "")).startswith("?")
    ]


def check_episode(name: str, data: dict, cast: list[dict], n: int, lines: list[dict], plan=None):
    """Quy chế kịch bản (phần A) áp cho một tập + người nói lạ chặn như lỗi quy chế."""
    eps = (data.get("outline") or {}).get("episodes", [])
    nxt = eps[n] if n < len(eps) else None
    ep = eps[n - 1] if n - 1 < len(eps) else {}
    source = " ".join(
        [
            data.get("premise", ""),
            ep.get("summary", ""),
            ep.get("question", ""),
            ep.get("cliff", ""),
        ]
        + [m["name"] for m in cast]
        + [x for m in data.get("memory", []) for x in m.get("facts", [])]
    )
    v = check(
        [ln["text"] for ln in lines],
        plan=plan,
        fmt=fmt_of(data, n),
        next_outline=f"{nxt.get('title', '')} {nxt.get('summary', '')} {nxt.get('cliff', '')}"
        if nxt
        else "",
        topic=f"{name} {ep.get('title', '')}",
        source=source,
        names=tuple(m["name"] for m in cast),
    )
    out = v.out()
    flags = unknown_speakers(lines)
    if flags:
        out["ok"] = False
        out["label"] = "Chưa đạt quy chế"
        out["problems"] = out["problems"] + [
            {
                "part": "facts",
                "part_label": "Nhân vật",
                "reason": f,
                "index": None,
                "line": "",
                "gate": True,
            }
            for f in flags
        ]
    # Độ dài: ước lượng thời gian đọc (khoảng 4 tiếng/giây). Chỉ cảnh báo, không chặn.
    words = sum(len(ln["text"].split()) for ln in lines)
    target = int(data.get("seconds") or 75)
    est = round(words / WORDS_PER_SEC)
    if est < target * 0.6:
        out["warnings"] = out.get("warnings", []) + [
            {
                "part": "length",
                "part_label": "Độ dài",
                "reason": f"Đọc khoảng {est} giây, ngắn hơn nhiều so với {target} giây đã chọn: "
                "thêm dòng hoặc thêm chi tiết",
                "index": None,
                "line": "",
                "gate": False,
            }
        ]
    return v, out


# ---------- Viết tập ----------


def write_episode(llm, name: str, data: dict, cast: list[dict], n: int) -> dict:
    """Một lần gọi AI viết tập + tối đa MỘT lần viết lại đúng các dòng chưa đạt quy chế."""
    system, prompt = episode_prompt(name, data, cast, n)
    narrator_on = bool(data["narrator"].get("on"))
    out: EpisodeOut = llm.parse(system, prompt, EpisodeOut, effort="medium")
    lines, _ = normalize_lines([ln.model_dump() for ln in out.lines], cast, narrator_on)
    plan = out.plan
    v, verdict = check_episode(name, data, cast, n, lines, plan)
    rewritten = False
    if not verdict["ok"]:
        fix: EpisodeOut = llm.parse(
            system,
            prompt + "\n\n" + rewrite_prompt([f"{ln['name']}: {ln['text']}" for ln in lines], v),
            EpisodeOut,
            effort="low",
        )
        new, _ = normalize_lines([ln.model_dump() for ln in fix.lines], cast, narrator_on)
        if new:
            merged_text = merge_fixed(
                [f"{ln['speaker']}\x00{ln['text']}" for ln in lines],
                [f"{ln['speaker']}\x00{ln['text']}" for ln in new],
                v,
            )
            by = {f"{ln['speaker']}\x00{ln['text']}": ln for ln in lines + new}
            lines = [by[x] for x in merged_text if x in by]
            plan = fix.plan
            out = EpisodeOut(
                lines=out.lines, caption=fix.caption or out.caption, plan=plan, memory=fix.memory
            )
        rewritten = True
        v, verdict = check_episode(name, data, cast, n, lines, plan)
    return {
        "lines": lines,
        "caption": out.caption.strip()[:200],
        "plan": plan.model_dump(),
        "memory": out.memory.model_dump(),
        "rules": verdict,
        "rewritten": rewritten,
        "state": "written" if verdict["ok"] else "needs_fix",
        "by": "ai",
    }


def memory_entry(n: int, draft: dict) -> dict:
    m = draft.get("memory") or {}
    threads = list(m.get("open_threads") or [])
    if not threads and draft.get("lines"):
        last = draft["lines"][-1]["text"]
        if last.endswith("?"):
            threads = [last]
    return {
        "episode": n,
        "facts": [str(x)[:200] for x in (m.get("facts") or [])][:8],
        "relations": [str(x)[:200] for x in (m.get("relations") or [])][:6],
        "open_threads": [str(x)[:200] for x in threads][:6],
    }


# ---------- Thứ tự tập ----------


def episode_videos(session: Session, s: Series) -> dict[int, Video]:
    rows = session.exec(
        select(Video).where(Video.series_id == s.id, Video.deleted_at.is_(None))  # type: ignore[union-attr]
    ).all()
    return {v.episode: v for v in rows if v.episode}


def can_write(data: dict, n: int) -> str | None:
    """Tập n viết được chưa: dàn ý đã duyệt, tập trước đã được người duyệt."""
    if not data.get("outline_approved"):
        return "Duyệt dàn ý cả truyện trước khi viết tập."
    if not 1 <= n <= planned(data):
        return "Tập này không có trong dàn ý."
    if n > 1:
        prev = data["drafts"].get(str(n - 1)) or {}
        if prev.get("state") != "approved":
            return f"Duyệt lời tập {n - 1} trước khi viết tập {n}."
    return None


def schedule_order_error(session: Session, video: Video, when) -> str | None:
    """Tập n+1 không được lên lịch trước tập n (chỉ với truyện)."""
    if not video.series_id or not video.episode:
        return None
    s = session.get(Series, video.series_id)
    if s is None or s.kind != "story":
        return None
    eps = episode_videos(session, s)
    from reelaff.publishing.schedule import aware

    when = aware(when)
    prev = eps.get(video.episode - 1)
    if video.episode > 1:
        if prev is None:
            return f"Chưa có video tập {video.episode - 1}: đăng các tập theo thứ tự."
        if prev.status == VideoStatus.PUBLISHED:
            pass
        elif prev.status != VideoStatus.SCHEDULED or prev.scheduled_at is None:
            return f"Lên lịch tập {video.episode - 1} trước tập {video.episode}."
        elif aware(prev.scheduled_at) >= when:
            return f"Tập {video.episode} phải đăng sau tập {video.episode - 1}."
    nxt = eps.get(video.episode + 1)
    if nxt is not None and nxt.status == VideoStatus.SCHEDULED and nxt.scheduled_at:
        if aware(nxt.scheduled_at) <= when:
            return f"Tập {video.episode} phải đăng trước tập {video.episode + 1}."
    return None


# ---------- Ước tính chi phí ----------


def estimate(llm, step: str) -> dict:
    from reelaff.ledger import cost_vnd

    if llm is None:
        return {"has_key": False, "calls_max": 0, "vnd_max": 0.0, "step": step}
    tin, tout = TOKENS[step]
    per = cost_vnd(llm.provider, tin, tout, getattr(llm, "model", ""))
    calls = CALLS[step]
    return {"has_key": True, "calls_max": calls, "vnd_max": round(calls * per), "step": step}
