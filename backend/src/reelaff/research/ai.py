"""Nhận xét của AI cho bộ nghiên cứu: chấm điểm kịch bản, tóm tắt bình luận, đọc ảnh thu nhỏ."""

from __future__ import annotations

from pydantic import BaseModel, Field


class Criterion(BaseModel):
    score: int = Field(ge=0, le=10)
    comment: str = Field(max_length=400)
    fixes: list[str] = Field(default_factory=list, max_length=4)


class ScriptScore(BaseModel):
    hook: Criterion  # 3 giây đầu
    pacing: Criterion
    structure: Criterion
    ending: Criterion  # kết bài / kêu gọi
    retention_risks: list[str] = Field(default_factory=list, max_length=5)
    better_hook: str = Field(default="", max_length=200)
    summary: str = Field(default="", max_length=400)


SCORE_SYSTEM = (
    "Bạn là biên tập viên video ngắn (Reels/Shorts/TikTok) tiếng Việt. Chấm kịch bản theo thang "
    "0–10 cho: hook (3 giây đầu có khiến người xem dừng lướt không), pacing (nhịp kể, câu "
    "dài/ngắn, có đoạn lê thê không), structure (mở–thân–kết rõ ràng, mỗi câu một ý), ending (kết "
    "bài và lời kêu gọi tự nhiên). Chỉ ra rủi ro làm người xem bỏ đi giữa chừng. Mỗi tiêu chí: "
    "nhận xét ngắn và "
    "tối đa 3 cách sửa CỤ THỂ (viết lại câu mẫu). better_hook: một câu mở đầu mới, tối đa 15 từ, "
    "không giật tít sai sự thật. Chấm khắt khe, trung thực; không bịa số liệu."
)


def score_script(llm, script: str, title: str = "") -> ScriptScore:
    prompt = f"Tiêu đề / chủ đề: {title or '(không có)'}\n\nKịch bản (mỗi dòng một câu):\n{script}"
    return llm.parse(SCORE_SYSTEM, prompt, ScriptScore)


def overall(s: ScriptScore) -> float:
    return round((s.hook.score * 2 + s.pacing.score + s.structure.score + s.ending.score) / 5, 1)


class CommentInsight(BaseModel):
    liked: list[str] = Field(default_factory=list, max_length=6)
    questions: list[str] = Field(default_factory=list, max_length=6)
    complaints: list[str] = Field(default_factory=list, max_length=6)
    ideas: list[str] = Field(default_factory=list, max_length=6)  # chủ đề video mới gợi ý
    tone: str = Field(default="", max_length=200)


COMMENTS_SYSTEM = (
    "Bạn phân tích bình luận công khai của một video YouTube để tìm ý tưởng nội dung. Tóm tắt điều "
    "người xem thích, câu hỏi họ hay hỏi, điều họ phàn nàn, và đề xuất tối đa 6 chủ đề video MỚI "
    "(tiếng Việt, ngắn gọn) trả lời đúng nhu cầu đó. Không trích nguyên văn tên người bình luận, "
    "không lặp lại thông tin cá nhân."
)


def summarize_comments(llm, title: str, comments: list[dict]) -> CommentInsight:
    lines = "\n".join(f"- ({c['likes']} thích) {c['text']}" for c in comments[:60])
    return llm.parse(COMMENTS_SYSTEM, f"Video: {title}\n\nBình luận:\n{lines}", CommentInsight)


class ThumbInsight(BaseModel):
    text_on_image: str = Field(default="", max_length=200)
    has_face: bool = False
    emotion: str = Field(default="", max_length=100)
    colors: list[str] = Field(default_factory=list, max_length=5)
    contrast: str = Field(default="", max_length=100)
    why_clicks: str = Field(default="", max_length=300)
    tips_for_us: list[str] = Field(default_factory=list, max_length=4)


THUMB_SYSTEM = (
    "Bạn là chuyên gia ảnh thu nhỏ YouTube. Mô tả ảnh: chữ trên ảnh, có khuôn mặt không và cảm "
    "xúc, màu chủ đạo, độ tương phản, vì sao ảnh này khiến người ta bấm. Gợi ý tối đa 4 điều "
    "kênh hoạt hình phẳng (linh vật con vẹt) có thể học — KHÔNG gợi ý sao chép ảnh hay dùng "
    "hình người thật."
)


def analyze_thumbnail(llm, image: bytes, mime: str, title: str) -> ThumbInsight:
    from google.genai import types

    prompt = [types.Part.from_bytes(data=image, mime_type=mime), f"Tiêu đề video: {title}"]
    return llm.parse(THUMB_SYSTEM, prompt, ThumbInsight)
