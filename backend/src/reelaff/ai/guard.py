"""Chặn gọi AI trả phí (Gemini / Claude) khi chạy test hoặc khi phát triển.

Khoá AI của người dùng tốn tiền thật: test và máy chủ chạy thử không được gọi tới. Bị chặn thì
coi như chưa có khoá (dùng luật dự phòng / dữ liệu giả).
- Đang chạy pytest: luôn chặn.
- Biến môi trường REELAFF_NO_REAL_AI=1 (máy chủ chạy thử khi phát triển): chặn.
- Muốn gọi thật có chủ ý: đặt REELAFF_ALLOW_REAL_AI=1 (chỉ khi người dùng đồng ý trả phí).
"""

from __future__ import annotations

import os


def real_ai_blocked() -> bool:
    if os.environ.get("REELAFF_ALLOW_REAL_AI") == "1":
        return False
    return "PYTEST_CURRENT_TEST" in os.environ or os.environ.get("REELAFF_NO_REAL_AI") == "1"


BLOCKED_MESSAGE = "Đang chạy thử: không gọi AI trả phí (đặt REELAFF_ALLOW_REAL_AI=1 nếu muốn)"
