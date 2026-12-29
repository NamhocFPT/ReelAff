"""Lời đọc gọi đúng tên người dẫn của video (không gọi AI).

Người dẫn có thể được chọn SAU khi kịch bản đã viết (tự chọn phong cách), nên câu chào /
tự xưng có thể còn tên nhân vật khác ("Vẹt Vàng đây!" trong khi người dẫn là Que). Tên Fanpage
("Vẹt Biết Hết") không phải tên người dẫn: giữ nguyên.
"""

import re

_STOP = r"[\s,.!?…:;()\"“”'‘’]"


def _pattern(name: str) -> re.Pattern:
    # tên + tối đa 2 chữ viết hoa bịa thêm ngay sau ("Vẹt" + " Vàng")
    return re.compile(rf"(?<![\w]){re.escape(name)}(?![\w])((?: [^\W\d_][\w]*){{0,2}})")


def _tail_len(tail: str) -> int:
    n = 0
    for w in tail.split():
        if not w[:1].isupper():
            break
        n += 1
    return n


def _mask(text: str, keep: list[str]) -> tuple[str, list[str]]:
    saved: list[str] = []
    for k in sorted({k for k in keep if k}, key=len, reverse=True):

        def put(m: re.Match) -> str:
            saved.append(m.group(0))
            return f"\x00{len(saved) - 1}\x00"

        text = re.sub(rf"(?i)(?<![\w]){re.escape(k)}(?![\w])", put, text)
    return text, saved


def _unmask(text: str, saved: list[str]) -> str:
    return re.sub(r"\x00(\d+)\x00", lambda m: saved[int(m.group(1))], text)


def find_other(text: str, host: str, others: list[str], page: str = "") -> str:
    """Tên nhân vật khác (không phải người dẫn) được nhắc trong câu, kèm chữ bịa sau tên."""
    masked, _ = _mask(text, [page, host])
    for name in sorted({o for o in others if o and o != host}, key=len, reverse=True):
        m = _pattern(name).search(masked)
        if m:
            tail = m.group(1).split()[: _tail_len(m.group(1))]
            return " ".join([name, *tail])
    return ""


def swap_name(text: str, host: str, others: list[str], page: str = "") -> str:
    """Thay tên nhân vật khác bằng tên người dẫn; giữ tên Fanpage và phần còn lại của câu."""
    masked, saved = _mask(text, [page, host])
    for name in sorted({o for o in others if o and o != host}, key=len, reverse=True):

        def sub(m: re.Match) -> str:
            words = m.group(1).split()
            k = _tail_len(m.group(1))
            rest = words[k:]
            return host + (" " + " ".join(rest) if rest else "")

        masked = _pattern(name).sub(sub, masked)
    return _unmask(masked, saved)
