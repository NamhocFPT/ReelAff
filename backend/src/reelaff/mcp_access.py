"""Những API mà Claude Desktop (MCP cục bộ, dùng mã truy cập) được gọi.

Chỉ xem và tạo video tới bước Duyệt. Không có: duyệt video, lên lịch, đăng, xoá, đổi khoá,
đổi cài đặt — các bước đó luôn do bạn làm trong ReelAff (luật: người duyệt trước khi đăng).
"""

from __future__ import annotations

import re

LOOPBACK = {"127.0.0.1", "::1", "localhost", "testclient"}

TOKEN_ALLOWED: tuple[tuple[str, re.Pattern[str]], ...] = tuple(
    (m, re.compile(p))
    for m, p in (
        ("GET", r"^/api/auth/me$"),
        ("GET", r"^/api/videos$"),
        ("GET", r"^/api/videos/\d+/storyboard$"),
        ("GET", r"^/api/videos/\d+/workflow$"),
        ("GET", r"^/api/products$"),
        ("GET", r"^/api/characters$"),
        ("GET", r"^/api/series$"),
        ("GET", r"^/api/queue$"),
        ("GET", r"^/api/autopilot$"),
        ("GET", r"^/api/autopilot/digest$"),
        ("GET", r"^/api/ai/usage$"),
        ("GET", r"^/api/assets$"),
        ("GET", r"^/api/references$"),
        ("GET", r"^/api/auto/runs(/\d+)?$"),
        ("GET", r"^/api/auto/batches(/\d+)?$"),
        ("POST", r"^/api/auto/runs$"),  # tự động tạo 1 video: dừng ở bước Duyệt
        ("POST", r"^/api/auto/batches$"),  # hàng loạt: mỗi video dừng ở bước Duyệt
        ("POST", r"^/api/auto/runs/\d+/(cancel|resume)$"),
    )
)


def token_allowed(method: str, path: str) -> bool:
    return any(m == method.upper() and rx.match(path) for m, rx in TOKEN_ALLOWED)
