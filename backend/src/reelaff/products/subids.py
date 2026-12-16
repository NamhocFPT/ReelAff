"""Quy ước 5 Sub ID cho link affiliate (xem docs/SHOPEE_OPEN_API.md).

sub1 = kênh, sub2 = mã Reel, sub3 = template, sub4 = biến thể hook, sub5 = giọng đọc.
Chỉ dùng chữ thường không dấu + số để an toàn khi Shopee ghép vào utmContent.
"""

import re
import unicodedata

SUB_ID_FIELDS = ("channel", "reel", "template", "hook", "voice")
_ALLOWED = re.compile(r"[^a-z0-9]")


def clean_sub_id(value: str | None) -> str:
    if not value:
        return ""
    v = value.replace("đ", "d").replace("Đ", "D")
    v = unicodedata.normalize("NFKD", v).encode("ascii", "ignore").decode().lower()
    return _ALLOWED.sub("", v)[:50]


def build_sub_ids(
    channel: str = "fbreel",
    reel: str | None = None,
    template: str | None = None,
    hook: str | None = None,
    voice: str | None = None,
) -> list[str]:
    values = [clean_sub_id(x) for x in (channel, reel, template, hook, voice)]
    # Bỏ các ô trống ở cuối, giữ vị trí các ô ở giữa.
    while values and not values[-1]:
        values.pop()
    return values


def parse_utm_content(utm: str | None) -> list[str | None]:
    """Tách utmContent thành 5 Sub ID (giả định Shopee nối bằng '-'; kiểm lại với dữ liệu thật)."""
    parts = (utm or "").split("-")
    parts = [p or None for p in parts][:5]
    return parts + [None] * (5 - len(parts))
