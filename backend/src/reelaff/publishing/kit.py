"""Bộ đăng bài: ảnh bìa 9:16 (khung hình thật của video + tiêu đề ngắn) và tiêu đề / mô tả /
hashtag / bình luận ghim. Chỉ dùng chi tiết có thật trong video, không câu câu view sai sự thật."""

from __future__ import annotations

import re
import subprocess
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

W, H = 1080, 1920
FONTS = ("C:/Windows/Fonts/arialbd.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")


def _font(size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    for f in FONTS:
        if Path(f).exists():
            return ImageFont.truetype(f, size)
    return ImageFont.load_default()


def cover_title(title: str, hook: str = "", limit: int = 42) -> str:
    """Tiêu đề bìa ngắn: câu mở / tiêu đề, bỏ lời chào kênh, tối đa ~42 ký tự (cắt theo từ)."""

    def clean(t: str) -> str:
        t = re.sub(r"^(vẹt biết hết nè!?|xin chào[^.!?]*[.!?])\s*", "", t.strip(), flags=re.I)
        return re.sub(r"https?://\S+", "", t).strip()

    text = clean(hook) or clean(title)
    if len(text) <= limit:
        return text.rstrip(".")
    cut = text[:limit].rsplit(" ", 1)[0]
    return cut.rstrip(",.;:") + "…"


def _wrap(draw: ImageDraw.ImageDraw, text: str, font, width: int) -> list[str]:
    lines, cur = [], ""
    for w in text.split():
        nxt = f"{cur} {w}".strip()
        if draw.textlength(nxt, font=font) <= width or not cur:
            cur = nxt
        else:
            lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines[:4]


def grab_frame(ffmpeg: str | None, video: Path, at: float, out: Path) -> Path | None:
    if not ffmpeg or not video.is_file():
        return None
    cmd = [ffmpeg, "-y", "-ss", f"{at:.2f}", "-i", str(video), "-frames:v", "1", str(out)]
    try:
        subprocess.run(cmd, capture_output=True, timeout=60, check=True)
    except (subprocess.SubprocessError, OSError):
        return None
    return out if out.is_file() else None


def make_cover(frame: Path | None, title: str, accent: str, out: Path, light: bool = False) -> Path:
    """Khung hình (cắt 9:16) + dải tiêu đề chữ to, viền đậm, dễ đọc trên điện thoại."""
    if frame is not None and frame.is_file():
        img = Image.open(frame).convert("RGB")
        scale = max(W / img.width, H / img.height)
        img = img.resize((int(img.width * scale) + 1, int(img.height * scale) + 1))
        left, top = (img.width - W) // 2, (img.height - H) // 2
        img = img.crop((left, top, left + W, top + H))
    else:
        img = Image.new("RGB", (W, H), "#FEFEFC" if light else "#111827")
    shade = Image.new("L", (W, H), 0)
    sd = ImageDraw.Draw(shade)
    for y in range(H):  # tối dần phía trên để chữ nổi
        sd.line([(0, y), (W, y)], fill=int(170 * max(0.0, 1 - y / (H * 0.55))))
    img = Image.composite(
        Image.new("RGB", (W, H), "#000000"), img, shade.filter(ImageFilter.GaussianBlur(4))
    )
    d = ImageDraw.Draw(img)
    font = _font(104)
    lines = _wrap(d, title.upper(), font, W - 140)
    y = 190
    for ln in lines:
        tw = d.textlength(ln, font=font)
        x = (W - tw) / 2
        d.text((x, y), ln, font=font, fill="#FFFFFF", stroke_width=10, stroke_fill="#000000")
        y += 124
    d.rounded_rectangle([(W / 2 - 120, y + 18), (W / 2 + 120, y + 34)], radius=8, fill=accent)
    out.parent.mkdir(parents=True, exist_ok=True)
    img.save(out, "JPEG", quality=90)
    return out


def pinned_comment(affiliate: bool, question: str) -> str:
    if affiliate:
        return "Link sản phẩm mình để ở bình luận đầu tiên trên Fanpage nha. " + question
    return question


def engagement_question(topic: str, mascot: str = "mình") -> str:
    t = topic.strip().rstrip("?.!")
    if t:
        return f"Bạn nghĩ sao về chuyện {t[:1].lower() + t[1:]}? Bình luận cho {mascot} biết nhé!"
    return f"Bạn thấy chi tiết nào bất ngờ nhất? Bình luận cho {mascot} biết nhé!"
