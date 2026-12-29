"""Hiệu ứng âm thanh tự tổng hợp bằng code (không dùng file của ai): whoosh, pop, ding, pen, tap.

Âm thanh được tạo một lần, lưu trong data/media/sfx, rồi đưa vào lúc dựng dưới dạng data URL
(giống giọng đọc: Remotion không cần máy chủ tài nguyên localhost)."""

from __future__ import annotations

import base64
import io
import math
import random
import struct
import wave
from pathlib import Path

RATE = 22050
KINDS = ("whoosh", "pop", "ding", "pen", "tap")
LOOKS = ("color", "mono", "whiteboard", "paint")


def _env(i: int, n: int, attack: float, release: float) -> float:
    t = i / RATE
    end = n / RATE
    a = min(1.0, t / attack) if attack > 0 else 1.0
    r = min(1.0, (end - t) / release) if release > 0 else 1.0
    return max(0.0, min(a, r))


def _samples(kind: str) -> list[float]:
    rnd = random.Random(kind)  # cố định -> cùng một âm mỗi lần
    out: list[float] = []
    if kind == "whoosh":  # nhiễu lọc thấp, quét lên rồi tắt dần
        n = int(RATE * 0.45)
        lp = 0.0
        for i in range(n):
            p = i / n
            k = 0.04 + 0.25 * math.sin(math.pi * p)
            lp += k * (rnd.uniform(-1, 1) - lp)
            out.append(lp * math.sin(math.pi * p) ** 1.5 * 2.2)
    elif kind == "pop":  # sin trượt cao xuống, rất ngắn
        n = int(RATE * 0.12)
        ph = 0.0
        for i in range(n):
            f = 900 - 600 * (i / n)
            ph += 2 * math.pi * f / RATE
            out.append(math.sin(ph) * math.exp(-i / (RATE * 0.03)))
    elif kind == "ding":  # chuông: hai hoạ âm tắt chậm
        n = int(RATE * 0.9)
        for i in range(n):
            t = i / RATE
            v = math.sin(2 * math.pi * 1318 * t) + 0.45 * math.sin(2 * math.pi * 2637 * t)
            out.append(0.6 * v * math.exp(-t * 4.5) * _env(i, n, 0.004, 0.05))
    elif kind == "pen":  # bút dạ cọ bảng: nhiễu cao, rung theo nét
        n = int(RATE * 0.9)
        hp_prev = 0.0
        for i in range(n):
            x = rnd.uniform(-1, 1)
            hp = x - hp_prev
            hp_prev = x
            t = i / RATE
            stroke = 0.55 + 0.45 * math.sin(2 * math.pi * 7 * t) ** 2
            out.append(0.35 * hp * stroke * _env(i, n, 0.03, 0.12))
    elif kind == "tap":  # gõ nhẹ: nhiễu + sin thấp, cực ngắn
        n = int(RATE * 0.08)
        for i in range(n):
            t = i / RATE
            v = 0.6 * math.sin(2 * math.pi * 220 * t) + 0.4 * rnd.uniform(-1, 1)
            out.append(v * math.exp(-t / 0.015))
    else:
        raise ValueError(kind)
    peak = max(1e-6, max(abs(x) for x in out))
    return [x / peak * 0.85 for x in out]


def wav_bytes(kind: str) -> bytes:
    buf = io.BytesIO()
    with wave.open(buf, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(b"".join(struct.pack("<h", int(x * 32767)) for x in _samples(kind)))
    return buf.getvalue()


def sfx_files(media_root: Path | None) -> dict[str, Path | bytes]:
    out: dict[str, Path | bytes] = {}
    folder = Path(media_root) / "sfx" if media_root else None
    if folder:
        folder.mkdir(parents=True, exist_ok=True)
    for k in KINDS:
        if folder is None:
            out[k] = wav_bytes(k)
            continue
        p = folder / f"{k}.wav"
        if not p.exists():
            p.write_bytes(wav_bytes(k))
        out[k] = p
    return out


def sfx_props(media_root: Path | None) -> dict[str, str]:
    """{kind: data URL} cho Remotion."""
    res = {}
    for k, v in sfx_files(media_root).items():
        raw = v if isinstance(v, bytes) else v.read_bytes()
        res[k] = "data:audio/wav;base64," + base64.b64encode(raw).decode()
    return res
