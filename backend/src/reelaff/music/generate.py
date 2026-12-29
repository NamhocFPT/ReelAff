"""Nhạc nền tự tạo bằng mã (không tải từ đâu, không có bản quyền của ai khác).

Mỗi bản là một vòng lặp đúng số ô nhịp (lặp lại liền mạch), chỉ có nhạc cụ, âm lượng đã chuẩn
hoá. Tâm trạng của bản là do chính cách tạo quy định (giọng trưởng/thứ, nhịp nhanh/chậm,
nhạc cụ), không phải do ai nghe rồi đoán.
"""

from __future__ import annotations

import hashlib
import wave
from dataclasses import dataclass
from pathlib import Path

import numpy as np

RATE = 32000
TARGET_RMS = 0.12  # ~ -18 dBFS: mọi bản to ngang nhau trước khi giảm theo giọng đọc

NOTE = {
    "C": 0,
    "C#": 1,
    "D": 2,
    "Eb": 3,
    "E": 4,
    "F": 5,
    "F#": 6,
    "G": 7,
    "Ab": 8,
    "A": 9,
    "Bb": 10,
    "B": 11,
}
MAJ, MIN, MAJ7, MIN7, SUS = (0, 4, 7), (0, 3, 7), (0, 4, 7, 11), (0, 3, 7, 10), (0, 5, 7)


@dataclass(frozen=True)
class Recipe:
    list_id: str
    n: int
    title: str
    bpm: int
    chords: tuple[tuple[str, tuple[int, ...]], ...]
    style: str  # piano | pulse | bounce | pad | drive | solemn
    bars_per_chord: int = 1


# 6 danh sách x 4 bản. Mô tả ngắn = đúng cách bản được tạo.
RECIPES: tuple[Recipe, ...] = (
    Recipe(
        "ke_chuyen",
        1,
        "Trang sách cũ",
        78,
        (("A", MIN), ("F", MAJ), ("C", MAJ), ("G", MAJ)),
        "piano",
        2,
    ),
    Recipe(
        "ke_chuyen",
        2,
        "Ngày xửa ngày xưa",
        84,
        (("D", MIN), ("Bb", MAJ), ("F", MAJ), ("C", MAJ)),
        "piano",
        2,
    ),
    Recipe(
        "ke_chuyen", 3, "Lối mòn", 72, (("E", MIN), ("C", MAJ), ("G", MAJ), ("D", MAJ)), "piano", 2
    ),
    Recipe(
        "ke_chuyen",
        4,
        "Đèn dầu",
        76,
        (("C", MIN), ("Ab", MAJ), ("Eb", MAJ), ("Bb", MAJ)),
        "piano",
        2,
    ),
    Recipe(
        "hoi_hop",
        1,
        "Bước chân trong đêm",
        92,
        (("D", MIN), ("Bb", MAJ), ("G", MIN), ("A", MAJ)),
        "pulse",
    ),
    Recipe(
        "hoi_hop", 2, "Manh mối", 100, (("E", MIN), ("C", MAJ), ("A", MIN), ("B", MAJ)), "pulse"
    ),
    Recipe(
        "hoi_hop",
        3,
        "Đồng hồ đếm ngược",
        110,
        (("A", MIN), ("A", MIN), ("F", MAJ), ("E", MAJ)),
        "pulse",
    ),
    Recipe("hoi_hop", 4, "Bí ẩn", 88, (("C", MIN), ("Ab", MAJ), ("F", MIN), ("G", MAJ)), "pulse"),
    Recipe(
        "vui_nhon", 1, "Nhảy lò cò", 124, (("C", MAJ), ("G", MAJ), ("A", MIN), ("F", MAJ)), "bounce"
    ),
    Recipe(
        "vui_nhon",
        2,
        "Bong bóng xà phòng",
        118,
        (("F", MAJ), ("C", MAJ), ("D", MIN), ("Bb", MAJ)),
        "bounce",
    ),
    Recipe(
        "vui_nhon",
        3,
        "Chú mèo tinh nghịch",
        128,
        (("G", MAJ), ("E", MIN), ("C", MAJ), ("D", MAJ)),
        "bounce",
    ),
    Recipe(
        "vui_nhon", 4, "Kẹo dẻo", 120, (("D", MAJ), ("A", MAJ), ("B", MIN), ("G", MAJ)), "bounce"
    ),
    Recipe(
        "nhe_nhang",
        1,
        "Sáng sớm",
        68,
        (("C", MAJ7), ("A", MIN7), ("F", MAJ7), ("G", SUS)),
        "pad",
        2,
    ),
    Recipe(
        "nhe_nhang",
        2,
        "Mây trôi",
        64,
        (("F", MAJ7), ("D", MIN7), ("Bb", MAJ7), ("C", SUS)),
        "pad",
        2,
    ),
    Recipe(
        "nhe_nhang",
        3,
        "Trà chiều",
        72,
        (("G", MAJ7), ("E", MIN7), ("C", MAJ7), ("D", SUS)),
        "pad",
        2,
    ),
    Recipe(
        "nhe_nhang", 4, "Gió nhẹ", 70, (("D", MAJ7), ("B", MIN7), ("G", MAJ7), ("A", SUS)), "pad", 2
    ),
    Recipe(
        "nang_dong", 1, "Khởi động", 120, (("C", MAJ), ("A", MIN), ("F", MAJ), ("G", MAJ)), "drive"
    ),
    Recipe(
        "nang_dong", 2, "Đường chạy", 126, (("E", MIN), ("C", MAJ), ("G", MAJ), ("D", MAJ)), "drive"
    ),
    Recipe(
        "nang_dong", 3, "Mở hộp", 116, (("A", MAJ), ("F#", MIN), ("D", MAJ), ("E", MAJ)), "drive"
    ),
    Recipe(
        "nang_dong", 4, "Mẹo nhanh", 122, (("F", MAJ), ("D", MIN), ("Bb", MAJ), ("C", MAJ)), "drive"
    ),
    Recipe(
        "trang_trong",
        1,
        "Tưởng niệm",
        60,
        (("D", MIN), ("Bb", MAJ), ("F", MAJ), ("A", MAJ)),
        "solemn",
        2,
    ),
    Recipe(
        "trang_trong",
        2,
        "Tượng đài",
        56,
        (("C", MIN), ("Ab", MAJ), ("Eb", MAJ), ("G", MAJ)),
        "solemn",
        2,
    ),
    Recipe(
        "trang_trong",
        3,
        "Lá cờ",
        64,
        (("G", MIN), ("Eb", MAJ), ("Bb", MAJ), ("D", MAJ)),
        "solemn",
        2,
    ),
    Recipe(
        "trang_trong", 4, "Ký ức", 58, (("A", MIN), ("F", MAJ), ("D", MIN), ("E", MAJ)), "solemn", 2
    ),
)


def _hz(midi: float) -> float:
    return 440.0 * 2 ** ((midi - 69) / 12)


def _env(n: int, attack: float, decay: float) -> np.ndarray:
    t = np.arange(n) / RATE
    a = np.clip(t / max(attack, 1e-4), 0, 1)
    return a * np.exp(-t / max(decay, 1e-4))


def _tone(freq: float, n: int, kind: str = "sine") -> np.ndarray:
    t = np.arange(n) / RATE
    ph = 2 * np.pi * freq * t
    if kind == "piano":
        return np.sin(ph) + 0.35 * np.sin(2 * ph) + 0.12 * np.sin(3 * ph)
    if kind == "tri":
        return 2 / np.pi * np.arcsin(np.sin(ph))
    if kind == "warm":  # hai sóng lệch nhẹ: dày như dây đàn
        return 0.5 * (np.sin(ph) + np.sin(2 * np.pi * freq * 1.004 * t)) + 0.15 * np.sin(2 * ph)
    return np.sin(ph)


def _add(buf: np.ndarray, at: int, sig: np.ndarray, gain: float) -> None:
    end = min(len(buf), at + len(sig))
    if at < end:
        buf[at:end] += gain * sig[: end - at]


def _noise_hit(n: int, seed: int, decay: float) -> np.ndarray:
    rng = np.random.default_rng(seed)
    x = rng.standard_normal(n)
    x = np.diff(x, prepend=0)  # sáng hơn (giống tiếng hi-hat nhẹ)
    return x * _env(n, 0.001, decay)


def _kick(n: int) -> np.ndarray:
    t = np.arange(n) / RATE
    f = 45 + 70 * np.exp(-t * 30)
    return np.sin(2 * np.pi * np.cumsum(f) / RATE) * np.exp(-t * 9)


def render(r: Recipe) -> np.ndarray:
    beat = 60.0 / r.bpm
    bar = 4 * beat
    seq = [c for c in r.chords for _ in range(r.bars_per_chord)]
    bars = len(seq) * (2 if len(seq) < 8 else 1)
    total = int(round(bars * bar * RATE))
    out = np.zeros(total)
    sb = int(round(bar * RATE))
    sbeat = int(round(beat * RATE))
    for b in range(bars):
        root_name, q = seq[b % len(seq)]
        root = 48 + NOTE[root_name]  # C3
        start = b * sb
        chord = [root + 12 + i for i in q]
        if r.style in ("pad", "solemn"):
            kind = "warm" if r.style == "solemn" else "tri"
            n = sb + sbeat  # chồng nhẹ sang ô sau: liền mạch
            for m in chord:
                _add(out, start, _tone(_hz(m), n, kind) * _env(n, 0.6 * beat, 6 * bar), 0.18)
            _add(out, start, _tone(_hz(root - 12), n, "sine") * _env(n, 0.3, 4 * bar), 0.35)
            if r.style == "pad":  # rải hợp âm chậm
                for k in range(4):
                    m = chord[k % len(chord)] + 12
                    _add(
                        out,
                        start + k * sbeat,
                        _tone(_hz(m), sbeat * 2, "piano") * _env(sbeat * 2, 0.005, 0.6),
                        0.10,
                    )
            else:  # chuông thưa, trang nghiêm
                _add(
                    out, start, _tone(_hz(chord[-1] + 12), sb, "sine") * _env(sb, 0.004, 1.6), 0.12
                )
        elif r.style == "piano":
            pattern = (0, 2, 1, 2, 0, 2, 1, 2)
            step = sbeat // 2
            for k, idx in enumerate(pattern):
                m = chord[idx % len(chord)] + (12 if k % 4 == 3 else 0)
                _add(
                    out,
                    start + k * step,
                    _tone(_hz(m), step * 3, "piano") * _env(step * 3, 0.004, 0.9),
                    0.16,
                )
            _add(out, start, _tone(_hz(root), sb, "sine") * _env(sb, 0.01, 2.0), 0.30)
        elif r.style == "pulse":
            step = sbeat // 2
            for k in range(8):
                _add(
                    out,
                    start + k * step,
                    _tone(_hz(root - 12), step, "tri") * _env(step, 0.003, 0.12),
                    0.35,
                )
            n = sb
            for m in chord[1:]:
                _add(out, start, _tone(_hz(m + 12), n, "sine") * _env(n, 0.4 * beat, 3 * bar), 0.07)
            for k in range(4):
                _add(out, start + k * sbeat + step, _noise_hit(sbeat // 3, b * 8 + k, 0.03), 0.04)
        elif r.style in ("bounce", "drive"):
            step = sbeat // 2
            for k in range(4):
                _add(out, start + k * sbeat, _kick(sbeat), 0.55 if r.style == "drive" else 0.35)
                _add(out, start + k * sbeat + step, _noise_hit(step, b * 8 + k, 0.025), 0.06)
            notes = (0, 1, 2, 1, 0, 2, 1, 2) if r.style == "bounce" else (0, 2, 1, 2, 0, 2, 1, 2)
            for k, idx in enumerate(notes):
                m = chord[idx % len(chord)] + 12
                dur = step if r.style == "bounce" else step * 2
                _add(
                    out,
                    start + k * step,
                    _tone(_hz(m), dur, "piano") * _env(dur, 0.003, 0.18),
                    0.15,
                )
            for k in (0, 2):
                _add(
                    out,
                    start + k * sbeat,
                    _tone(_hz(root - 12), sbeat, "tri") * _env(sbeat, 0.005, 0.35),
                    0.35,
                )
    # vòng lặp liền mạch: phần tràn qua cuối cộng ngược về đầu đã bị cắt; làm mềm 20 ms hai đầu
    fade = int(0.02 * RATE)
    out[:fade] *= np.linspace(0, 1, fade)
    out[-fade:] *= np.linspace(1, 0, fade)
    rms = float(np.sqrt(np.mean(out**2))) or 1.0
    out *= TARGET_RMS / rms
    peak = float(np.max(np.abs(out))) or 1.0
    if peak > 0.95:
        out *= 0.95 / peak
    return out


def write_wav(samples: np.ndarray, path: Path) -> str:
    """Ghi WAV 16-bit mono; trả về sha256 của tệp."""
    path.parent.mkdir(parents=True, exist_ok=True)
    pcm = (np.clip(samples, -1, 1) * 32767).astype("<i2").tobytes()
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(RATE)
        w.writeframes(pcm)
    return hashlib.sha256(path.read_bytes()).hexdigest()


def file_name(r: Recipe) -> str:
    return f"gen-{r.list_id}-{r.n}.wav"
