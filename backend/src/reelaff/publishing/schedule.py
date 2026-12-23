"""Xếp lịch đăng — thuần logic (giờ Việt Nam), có test.

- Tối đa `posts_per_day` Reel mỗi ngày (1..3, không vượt HARD_DAILY_CAP),
  tính cả đã đăng lẫn đã hẹn.
- Hai Reel cách nhau ít nhất `min_gap_hours` giờ.
- Chỉ hẹn giờ trong tương lai.
- Gợi ý khung giờ vàng: 11:30, 17:30, 20:00 (ưu tiên trưa và tối).
"""

from collections.abc import Iterable
from dataclasses import dataclass
from datetime import UTC, date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from reelaff.publishing.rules import HARD_DAILY_CAP

VN_TZ = "Asia/Ho_Chi_Minh"
GOLDEN_TIMES = (time(11, 30), time(20, 0), time(17, 30))
MIN_LEAD = timedelta(minutes=5)  # hẹn giờ ít nhất 5 phút sau hiện tại


class ScheduleError(ValueError):
    """Giờ đăng không hợp lệ (thông báo tiếng Việt cho người dùng)."""


def aware(dt: datetime) -> datetime:
    """SQLite trả datetime không có múi giờ: coi như UTC."""
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


@dataclass(frozen=True)
class SchedulePolicy:
    posts_per_day: int = 2
    min_gap_hours: int = 3
    timezone: str = VN_TZ

    def __post_init__(self) -> None:
        if not 1 <= self.posts_per_day <= HARD_DAILY_CAP:
            raise ValueError(f"posts_per_day phải trong khoảng 1..{HARD_DAILY_CAP}")
        if not 0 <= self.min_gap_hours <= 12:
            raise ValueError("min_gap_hours phải trong khoảng 0..12")

    @property
    def tz(self) -> ZoneInfo:
        return ZoneInfo(self.timezone)

    def local_day(self, moment: datetime) -> date:
        return aware(moment).astimezone(self.tz).date()

    def fmt(self, moment: datetime) -> str:
        return aware(moment).astimezone(self.tz).strftime("%H:%M %d/%m")

    def check(self, when: datetime, taken: Iterable[datetime], now: datetime) -> None:
        """`taken`: giờ của các Reel khác đã hẹn / đã đăng (không gồm chính video này)."""
        when = aware(when)
        if when < aware(now) + MIN_LEAD:
            raise ScheduleError("Giờ đăng phải sau thời điểm hiện tại ít nhất 5 phút.")
        others = [aware(t) for t in taken]
        day = self.local_day(when)
        same_day = [t for t in others if self.local_day(t) == day]
        if len(same_day) >= self.posts_per_day:
            raise ScheduleError(
                f"Ngày {day.strftime('%d/%m')} đã có {len(same_day)}/{self.posts_per_day} Reel. "
                "Chọn ngày khác (tối đa 2–3 Reel/ngày)."
            )
        gap = timedelta(hours=self.min_gap_hours)
        for t in others:
            if abs(t - when) < gap:
                raise ScheduleError(
                    f"Quá gần Reel lúc {self.fmt(t)}. Hai Reel nên cách nhau ít nhất "
                    f"{self.min_gap_hours} giờ."
                )

    def suggest(self, taken: Iterable[datetime], now: datetime, count: int = 6) -> list[datetime]:
        """Các khung giờ vàng còn trống, theo thứ tự thời gian (UTC)."""
        taken = [aware(t) for t in taken]
        out: list[datetime] = []
        start = aware(now).astimezone(self.tz).date()
        for offset in range(0, 30):
            day = start + timedelta(days=offset)
            for t in sorted(GOLDEN_TIMES[: max(self.posts_per_day, 2)]):
                cand = datetime.combine(day, t, tzinfo=self.tz).astimezone(UTC)
                try:
                    self.check(cand, taken + out, now)
                except ScheduleError:
                    continue
                out.append(cand)
                if len(out) >= count:
                    return out
        return out
