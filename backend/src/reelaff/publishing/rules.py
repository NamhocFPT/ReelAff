"""Luật đăng bài — thuần logic, không phụ thuộc mạng, có test bắt buộc.

Quy tắc cứng (xem CLAUDE.md):
- Chỉ đăng video đã được NGƯỜI duyệt (approved / scheduled).
- Tối đa 2–3 Reels/ngày (giờ Việt Nam). Không cấu hình vượt 3.
- Link affiliate nằm ở bình luận đầu tiên, không nhét vào caption.
"""

from dataclasses import dataclass
from datetime import date, datetime
from zoneinfo import ZoneInfo

from reelaff.models import VideoStatus

HARD_DAILY_CAP = 3
PUBLISHABLE_STATUSES = frozenset({VideoStatus.APPROVED, VideoStatus.SCHEDULED})


class PublishRefusedError(Exception):
    """Từ chối đăng vì vi phạm luật."""


@dataclass(frozen=True)
class PublishPolicy:
    max_per_day: int = 2
    timezone: str = "Asia/Ho_Chi_Minh"

    def __post_init__(self) -> None:
        if not 1 <= self.max_per_day <= HARD_DAILY_CAP:
            raise ValueError(f"max_per_day phải trong khoảng 1..{HARD_DAILY_CAP}")

    def local_day(self, moment: datetime) -> date:
        return moment.astimezone(ZoneInfo(self.timezone)).date()

    def check(self, status: VideoStatus, published_today: int) -> None:
        if status not in PUBLISHABLE_STATUSES:
            raise PublishRefusedError(
                f"Video chưa được duyệt (trạng thái: {status}). Cần người duyệt trước khi đăng."
            )
        if published_today >= self.max_per_day:
            raise PublishRefusedError(
                f"Đã đăng {published_today}/{self.max_per_day} Reels hôm nay. Dời sang ngày mai."
            )


def build_first_comment(aff_link: str | None, cta: str = "👉 Link sản phẩm") -> str:
    """Bình luận đầu tiên: link tiếp thị + dòng công khai (giống nháp bài đăng)."""
    from reelaff.storyboard.split import DISCLOSURE

    if not aff_link or not aff_link.startswith("http"):
        raise PublishRefusedError(
            "Thiếu link tiếp thị hợp lệ cho bình luận đầu tiên. Thêm link ở trang Sản phẩm."
        )
    return f"{cta}: {aff_link}\n{DISCLOSURE}"
