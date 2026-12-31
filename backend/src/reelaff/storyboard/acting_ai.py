"""AI chọn hoạt cảnh cho video tự do (lời đã chia theo câu, giữ nguyên lời của bạn).

Có khoá Gemini / Claude thì AI đọc cả kịch bản và chọn hành động trong danh mục cho từng cảnh;
lỗi hay không có khoá thì luật từ khoá (acting.direct) lo phần còn lại.
"""

from __future__ import annotations

from pydantic import BaseModel, Field

from reelaff.storyboard.acting import ACTIONS, ActingAction, ActingStage, is_serious

SYSTEM = (
    "Bạn là đạo diễn hoạt cảnh cho video dọc ngắn. Với MỖI cảnh (theo đúng thứ tự), chọn một "
    "hành động trong danh mục để nhân vật diễn đúng điều đang kể, không chỉ đứng nói. "
    "Ưu tiên hành động vẽ được việc / đồ vật mà câu nói tới; think / tell / explain chỉ dùng khi "
    "câu không có gì cụ thể, mỗi loại tối đa 2 lần một video. Chọn cả setting (bối cảnh) hợp "
    "nội dung từng cảnh và đổi bối cảnh khi câu chuyện đổi nơi; video liệt kê mẹo thì mỗi ý một "
    "bối cảnh. Hai cảnh liền nhau không cùng hành động. "
    "Nội dung chiến tranh, cái chết, thảm hoạ, lịch sử "
    "hay sự kiện quốc gia: TUYỆT ĐỐI không dùng hành động vui đùa (laugh, celebrate, sunbathe, "
    "eat, drink…); chọn hành động trung tính / nghiêm túc như tell, point_map, vehicle_arrive, "
    "gate_fall, raise_flag, think, read, surprised, sad."
)


class SceneActing(BaseModel):
    action: ActingAction
    setting: ActingStage | None = None


class ActingPlan(BaseModel):
    scenes: list[SceneActing] = Field(description="Đúng số cảnh, theo thứ tự")


def ai_acting(llm, lines: list[str]) -> list[dict] | None:
    """Trả về hoạt cảnh cho từng câu, hoặc None khi AI lỗi / trả sai số cảnh."""
    if llm is None or not lines or not ACTIONS:
        return None
    menu = ", ".join(f"{k} ({v['label']})" for k, v in ACTIONS.items() if not v.get("product"))
    prompt = f"Danh mục hành động: {menu}\n\n" + "\n".join(
        f"Cảnh {i + 1}: {t}" for i, t in enumerate(lines)
    )
    try:
        out = llm.parse(SYSTEM, prompt, ActingPlan, "low")
    except Exception:  # noqa: BLE001 — dùng luật
        return None
    if not isinstance(out, ActingPlan) or len(out.scenes) != len(lines):
        return None
    return [s.model_dump(mode="json", exclude_none=True) for s in out.scenes]


__all__ = ["ai_acting", "is_serious"]
