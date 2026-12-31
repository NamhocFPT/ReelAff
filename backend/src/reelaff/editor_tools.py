"""Công cụ cho trình chỉnh sửa: phụ đề từng chữ, cắt đoạn giữa cảnh, mẫu nhịp (preset),
rút gọn thời lượng, lịch sử phiên bản. Phần logic thuần có test riêng."""

from __future__ import annotations

import json
import subprocess
from pathlib import Path

from pydantic import BaseModel, Field, field_validator

from reelaff.models import Scene

TRANSITIONS = ("cut", "fade", "slide", "zoom", "wipe")
POSITIONS = ("top", "middle", "bottom")
OUTLINES = ("none", "thin", "thick")


class TextStyle(BaseModel):
    """Kiểu chữ phụ đề của một cảnh."""

    size: float = Field(default=1.0, ge=0.6, le=1.6)
    color: str | None = Field(default=None, pattern=r"^#[0-9a-fA-F]{6}$")  # màu chữ đang đọc
    outline: str = "thick"
    position: str = "bottom"

    @field_validator("outline")
    @classmethod
    def _outline(cls, v: str) -> str:
        if v not in OUTLINES:
            raise ValueError("Viền chữ: none | thin | thick")
        return v

    @field_validator("position")
    @classmethod
    def _pos(cls, v: str) -> str:
        if v not in POSITIONS:
            raise ValueError("Vị trí chữ: top | middle | bottom")
        return v


TEXT_PRESETS: dict[str, dict] = {
    "noi_bat": {
        "label": "Nổi bật",
        "style": {"size": 1.2, "outline": "thick", "position": "bottom"},
    },
    "gon": {"label": "Gọn gàng", "style": {"size": 0.9, "outline": "thin", "position": "bottom"}},
    "giua": {
        "label": "Giữa màn hình",
        "style": {"size": 1.1, "outline": "thick", "position": "middle"},
    },
    "tren": {"label": "Phía trên", "style": {"size": 1.0, "outline": "thick", "position": "top"}},
}

# Mẫu nhịp cho cả video (học ý tưởng "tool presets" của OpenCreative)
PACING_PRESETS: dict[str, dict] = {
    "nhip_nhanh": {
        "label": "Nhịp nhanh",
        "hint": "Cảnh ngắn sát giọng đọc, chuyển cảnh cắt/zoom, chữ to.",
        "transitions": ("cut", "zoom"),
        "tail": 0.05,
        "min": 1.0,
        "text": "noi_bat",
    },
    "review_chi_tiet": {
        "label": "Review chi tiết",
        "hint": "Giữ cảnh lâu hơn để xem sản phẩm, chuyển mờ dần, chữ gọn.",
        "transitions": ("fade",),
        "tail": 1.0,
        "text": "gon",
    },
    "ke_chuyen": {
        "label": "Kể chuyện",
        "hint": "Chuyển cảnh trượt/mờ nhẹ nhàng, chữ giữa màn hình.",
        "transitions": ("slide", "fade"),
        "tail": 0.6,
        "text": "giua",
    },
}


class Word(BaseModel):
    text: str = Field(min_length=1, max_length=40)
    start: float = Field(ge=0)
    end: float = Field(gt=0)


def clean_words(words: list[Word], limit: float | None) -> list[dict]:
    """Kiểm tra phụ đề sửa tay: đúng thứ tự, không chồng nhau, nằm trong giọng đọc."""
    out: list[dict] = []
    prev = 0.0
    for i, w in enumerate(words):
        text = w.text.strip()
        if not text:
            raise ValueError(f"Chữ thứ {i + 1} đang trống")
        if w.end <= w.start:
            raise ValueError(f"Chữ “{text}”: thời điểm kết thúc phải sau bắt đầu")
        if w.start < prev - 0.001:
            raise ValueError(f"Chữ “{text}” chồng lên chữ trước, kéo lùi thời điểm bắt đầu")
        if limit is not None and w.end > limit + 0.05:
            raise ValueError(f"Chữ “{text}” vượt quá độ dài giọng đọc ({limit:.1f}s)")
        out.append({"text": text, "start": round(w.start, 3), "end": round(w.end, 3)})
        prev = w.end
    return out


def cut_words(words: list[dict], start: float, end: float) -> list[dict]:
    """Bỏ các chữ nằm trong đoạn cắt [start, end], dời các chữ sau lên."""
    gap = end - start
    out = []
    for w in words:
        if w["end"] <= start + 0.02:
            out.append(dict(w))
        elif w["start"] >= end - 0.02:
            out.append(
                {
                    "text": w["text"],
                    "start": round(w["start"] - gap, 3),
                    "end": round(w["end"] - gap, 3),
                }
            )
        # chữ chạm vào đoạn cắt bị bỏ
    return out


def cut_audio(src: Path, dst: Path, start: float, end: float, ffmpeg: str) -> None:
    """Cắt bỏ đoạn [start, end] khỏi file giọng đọc bằng ffmpeg."""
    filt = f"aselect='not(between(t,{start:.3f},{end:.3f}))',asetpts=N/SR/TB"
    res = subprocess.run(
        [ffmpeg, "-y", "-v", "error", "-i", str(src), "-af", filt, str(dst)],
        capture_output=True,
        timeout=60,
    )
    if res.returncode != 0 or not dst.exists():
        raise RuntimeError(res.stderr.decode("utf-8", "ignore")[:300] or "ffmpeg lỗi")


def pacing_changes(preset: str, scenes: list[Scene], *, cut_only: bool = False) -> list[dict]:
    """Thay đổi cho từng cảnh khi áp dụng một mẫu nhịp (không đụng lời đọc)."""
    p = PACING_PRESETS[preset]
    style = TEXT_PRESETS[p["text"]]["style"]
    min_dur = float(p.get("min", 3.0))
    gap = 0.05 if preset == "nhip_nhanh" else 0.2
    cap = 12.0 if preset == "nhip_nhanh" else 8.0
    out = []
    for i, s in enumerate(scenes):
        tr = "cut" if (i == 0 or cut_only) else p["transitions"][(i - 1) % len(p["transitions"])]
        ch: dict = {
            "transition": tr,
            "text_style": style,
        }
        if s.audio_duration:
            # không bao giờ ngắn hơn giọng đọc (trần áp dụng cho phần thừa)
            want = min(cap, max(min_dur, s.audio_duration + p["tail"]))
            ch["duration"] = round(max(want, s.audio_duration + gap), 2)
        out.append({"scene_id": s.id, "changes": ch})
    return out


def shorten_plan(scenes: list[Scene], target: float, effective) -> tuple[list[dict], str]:
    """Rút gọn còn khoảng `target` giây không cần AI: trước hết bỏ thời gian thừa sau giọng đọc,
    sau đó bỏ bớt cảnh ở giữa (giữ cảnh mở và cảnh kết)."""
    edits: dict[int, dict] = {}
    durs = {s.id: effective(s) for s in scenes}
    total = sum(durs.values())
    if total <= target:
        return [], f"Video đã dài {total:.0f}s, không cần rút gọn."
    for s in scenes:
        if s.audio_duration and durs[s.id] > s.audio_duration + 0.3:
            new = round(max(3.0, s.audio_duration + 0.2), 2)
            total -= durs[s.id] - new
            durs[s.id] = new
            edits.setdefault(s.id, {})["duration"] = new
    middle = sorted(scenes[1:-1], key=lambda s: durs[s.id], reverse=True)
    removed = 0
    for s in middle:
        if total <= target or len(scenes) - removed <= 2:
            break
        edits[s.id] = {"delete": True}
        total -= durs[s.id]
        removed += 1
    out = []
    for s in scenes:
        if s.id in edits:
            e = edits[s.id]
            if e.get("delete"):
                out.append({"scene_id": s.id, "delete": True, "changes": {}})
            else:
                out.append({"scene_id": s.id, "changes": e})
    note = f"Còn khoảng {total:.0f}s" + (f", bỏ {removed} cảnh ở giữa" if removed else "")
    return out, note


# ------------------------------------------------------------------ phiên bản

SNAPSHOT_FIELDS = (
    "id",
    "position",
    "role",
    "narration",
    "caption",
    "visual",
    "asset",
    "icon",
    "image",
    "duration",
    "template",
    "pose",
    "speaker",
    "bullets_json",
    "stickers_json",
    "acting_json",
    "background_id",
    "footage_offset",
    "audio_path",
    "audio_duration",
    "timing_json",
    "timing_source",
    "transition",
    "text_style_json",
)


def snapshot_of(scenes: list[Scene]) -> str:
    rows = []
    for s in scenes:
        row = {}
        for f in SNAPSHOT_FIELDS:
            v = getattr(s, f)
            row[f] = v.value if hasattr(v, "value") else v
        rows.append(row)
    return json.dumps(rows, ensure_ascii=False, sort_keys=True)
