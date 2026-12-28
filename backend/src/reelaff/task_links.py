"""Đích đến của một tác vụ nền: bấm vào thông báo là tới ĐÚNG kết quả / bước tiếp theo
(mẫu vừa phân tích, nội dung vừa xoay mới, phân cảnh của video…), không phải một danh sách."""

from __future__ import annotations

import json
import re

from sqlmodel import Session

from reelaff.models import BgTask, Idea, Product, Reference, Video

_REF_ADD = re.compile(r"^/api/references/(link|transcript|upload|own/\d+)$")
_REF_APPLY = re.compile(r"^/api/references/(\d+)/apply$")
_PRODUCT = re.compile(r"^/api/products/(\d+)/(ideas|script-suggestions)$")
_IDEA = re.compile(r"^/api/ideas/(\d+)/scripts$")
_VIDEO = re.compile(r"^/api/videos/(\d+)/(resplit|auto-backgrounds)$")


def _flow_product(pid: int) -> str:
    return f"/create?source=product&mode=manual&count=one&step=2&product={pid}"


def _title(session: Session, model, oid, attr: str = "title") -> str:
    obj = session.get(model, oid) if oid else None
    return (getattr(obj, attr, "") or "") if obj else ""


def _json(s: str | None) -> dict:
    try:
        v = json.loads(s or "{}")
    except ValueError:
        return {}
    return v if isinstance(v, dict) else {}


def target(session: Session, t: BgTask) -> dict:
    """{href, action, subject} — href chính xác nhất có thể, action là việc tiếp theo."""
    body, result = _json(t.body_json), _json(t.result_json)
    path = t.path.split("?", 1)[0]
    failed = t.status == "failed"
    href, action, subject = t.link or "/", "Mở trang kết quả", ""

    if m := _REF_ADD.match(path):
        subject = result.get("title") or body.get("title") or body.get("url") or ""
        if m.group(1).startswith("own/"):
            subject = subject or _title(session, Video, int(m.group(1)[4:]))
        if result.get("needs_transcript"):
            href, action = "/references", "Dán lời thoại để phân tích"
        elif result.get("id"):
            href, action = f"/references?ref={result['id']}", "Xem phân tích"
    elif m := _REF_APPLY.match(path):
        rid = int(m.group(1))
        mode = "remix" if body.get("mode") == "remix" else "structure"
        subject = _title(session, Reference, rid)
        href = f"/references?ref={rid}&mode={mode}"
        action = "Xem nội dung xoay mới" if mode == "remix" else "Xem nội dung theo mẫu"
    elif m := _PRODUCT.match(path):
        pid = int(m.group(1))
        subject = _title(session, Product, pid, "name")
        if m.group(2) == "ideas":
            href, action = f"/ideas?product={pid}", "Chọn ý tưởng"
        else:
            href, action = _flow_product(pid), "Chọn kịch bản gợi ý"
    elif m := _IDEA.match(path):
        idea = session.get(Idea, int(m.group(1)))
        if idea is not None:
            subject = idea.hook or idea.topic
            if idea.product_id:
                href = f"/ideas?product={idea.product_id}"
        action = "Chọn kịch bản"
    elif path == "/api/writer/main" or path == "/api/writer/rewrite":
        pid = body.get("product_id")
        subject = _title(session, Product, pid, "name") if pid else (body.get("topic") or "")
        if pid and isinstance(pid, int):
            href = _flow_product(pid)
        action = "Tiếp tục: xem nội dung, chia cảnh"
    elif m := _VIDEO.match(path):
        vid = int(m.group(1))
        subject = _title(session, Video, vid)
        href = f"/videos/{vid}"
        action = "Tiếp tục: xem phân cảnh" if m.group(2) == "resplit" else "Xem cảnh nền đã chọn"
    elif path in ("/api/topics/ideas", "/api/topics/script-suggestions"):
        subject = body.get("topic") or ""
        action = "Chọn ý tưởng" if path.endswith("ideas") else "Chọn kịch bản gợi ý"

    if failed:
        action = "Mở để thử lại"
    return {"href": href, "action": action, "subject": str(subject)[:120]}
