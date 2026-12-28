"""MCP cục bộ cho Claude Desktop: cho Claude xem và điều khiển ReelAff trên chính máy này.

Chạy bởi Claude Desktop qua stdio (JSON-RPC 2.0, mỗi dòng một tin nhắn). Mọi thao tác đi qua API
ReelAff ở 127.0.0.1 bằng mã truy cập (Cài đặt > Kết nối > Claude Desktop), nên chỉ làm được những
gì mã đó cho phép: xem, và tạo video tới bước Duyệt. Không duyệt, không lên lịch, không đăng.

    REELAFF_URL=http://127.0.0.1:8000 REELAFF_TOKEN=ra_... python -m reelaff.mcp_server
"""

from __future__ import annotations

import json
import os
import sys
from typing import Any

from reelaff import __version__

PROTOCOLS = ("2025-06-18", "2025-03-26", "2024-11-05")
APP_URL = "http://localhost:3000"
MAX_TEXT = 8000

_LEN = {
    "type": "string",
    "enum": ["short", "medium", "long"],
    "description": "~20 / ~40 / ~60 giây",
}
TOOLS: list[dict[str, Any]] = [
    {
        "name": "list_videos",
        "description": "Danh sách video trong kho ReelAff (mới nhất trước), kèm trạng thái.",
        "inputSchema": {
            "type": "object",
            "properties": {
                "status": {
                    "type": "string",
                    "description": "Lọc trạng thái: draft, ready, approved, scheduled, published",
                },
                "limit": {"type": "integer", "minimum": 1, "maximum": 50, "default": 20},
            },
        },
    },
    {
        "name": "get_video",
        "description": "Chi tiết một video: trạng thái, các cảnh, đã dựng chưa, link để duyệt.",
        "inputSchema": {
            "type": "object",
            "properties": {"video_id": {"type": "integer"}},
            "required": ["video_id"],
        },
    },
    {
        "name": "list_products",
        "description": "Sản phẩm đã lưu (id, tên, giá, có ảnh thật chưa) để chọn khi tạo video.",
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "list_characters",
        "description": "Nhân vật và chuỗi video (series) của kênh, để chọn người dẫn / chuỗi.",
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "create_video",
        "description": (
            "Tự động tạo MỘT video (ý tưởng → kịch bản → phân cảnh → giọng → dựng). Dừng ở bước "
            "Duyệt: người dùng tự duyệt trong ReelAff trước khi đăng. Cần product_id hoặc topic."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "product_id": {"type": "integer"},
                "topic": {"type": "string", "maxLength": 120},
                "series_id": {"type": "integer"},
                "host_id": {"type": "integer"},
                "length": _LEN,
            },
        },
    },
    {
        "name": "create_batch",
        "description": (
            "Tạo hàng loạt video (tối đa theo giới hạn của ReelAff) từ nhiều sản phẩm và/hoặc chủ "
            "đề. Mỗi video dừng ở bước Duyệt."
        ),
        "inputSchema": {
            "type": "object",
            "properties": {
                "product_ids": {"type": "array", "items": {"type": "integer"}},
                "topics": {"type": "array", "items": {"type": "string"}},
                "series_id": {"type": "integer"},
                "length": _LEN,
            },
        },
    },
    {
        "name": "run_status",
        "description": "Tiến độ một lần tự động tạo video (từng bước, lỗi, video_id khi xong).",
        "inputSchema": {
            "type": "object",
            "properties": {"run_id": {"type": "integer"}},
            "required": ["run_id"],
        },
    },
    {
        "name": "batch_status",
        "description": "Tiến độ một lô hàng loạt.",
        "inputSchema": {
            "type": "object",
            "properties": {"batch_id": {"type": "integer"}},
            "required": ["batch_id"],
        },
    },
    {
        "name": "cancel_run",
        "description": "Huỷ một lần tự động tạo đang chạy.",
        "inputSchema": {
            "type": "object",
            "properties": {"run_id": {"type": "integer"}},
            "required": ["run_id"],
        },
    },
    {
        "name": "schedule_overview",
        "description": (
            "Hàng đợi đăng và lịch (chỉ xem): video chờ duyệt, đã lên lịch, khung giờ trống, "
            "cùng tóm tắt Lái tự động hôm nay."
        ),
        "inputSchema": {"type": "object", "properties": {}},
    },
    {
        "name": "ai_usage",
        "description": "Chi phí AI ước tính tháng này và ngân sách.",
        "inputSchema": {"type": "object", "properties": {}},
    },
]


class ToolError(Exception):
    pass


def _clean(args: dict, keys: tuple[str, ...]) -> dict:
    return {k: args[k] for k in keys if args.get(k) not in (None, "", [])}


def _call(http, method: str, path: str, body: dict | None = None) -> Any:
    r = http.request(method, path, json=body)
    try:
        data = r.json()
    except ValueError:
        data = None
    if r.status_code >= 400:
        detail = data.get("detail") if isinstance(data, dict) else None
        if isinstance(detail, list):  # lỗi kiểm tra dữ liệu của FastAPI
            detail = "; ".join(str(d.get("msg", d)) for d in detail)
        raise ToolError(f"ReelAff báo lỗi {r.status_code}: {detail or r.text[:300]}")
    return data


def run_tool(http, name: str, args: dict) -> Any:
    if name == "list_videos":
        rows = _call(http, "GET", "/api/videos") or []
        if args.get("status"):
            rows = [v for v in rows if v.get("status") == args["status"]]
        keep = ("id", "title", "status", "kind", "created_at", "scheduled_at", "published_at")
        limit = max(1, min(50, int(args.get("limit") or 20)))
        return [{k: v.get(k) for k in keep if k in v} for v in rows[:limit]]
    if name == "get_video":
        vid = int(args["video_id"])
        sb = _call(http, "GET", f"/api/videos/{vid}/storyboard")
        v = sb.get("video", {})
        return {
            "id": v.get("id"),
            "title": v.get("title"),
            "status": v.get("status"),
            "render_ready": bool(v.get("download_url")),
            "scenes": [
                {"position": s.get("position"), "narration": s.get("narration")}
                for s in sb.get("scenes", [])
            ],
            "review_link": f"{APP_URL}/videos/{vid}",
        }
    if name == "list_products":
        rows = _call(http, "GET", "/api/products") or []
        rows = rows.get("items", rows) if isinstance(rows, dict) else rows
        keep = ("id", "name", "price", "source", "has_real_photo")
        return [{k: p.get(k) for k in keep if k in p} for p in rows[:100]]
    if name == "list_characters":
        lib = _call(http, "GET", "/api/characters")
        series = _call(http, "GET", "/api/series")
        return {
            "characters": [
                {k: c.get(k) for k in ("id", "name", "species", "is_host", "personality")}
                for c in lib.get("characters", [])
            ],
            "series": [
                {k: s.get(k) for k in ("id", "name", "host_id", "guest_id", "next_episode")}
                for s in series
            ],
        }
    if name == "create_video":
        body = _clean(args, ("product_id", "topic", "series_id", "host_id", "length"))
        if "product_id" not in body and "topic" not in body:
            raise ToolError("Cần product_id hoặc topic")
        run = _call(http, "POST", "/api/auto/runs", body)
        return {
            "run_id": run.get("id"),
            "status": run.get("status"),
            "note": "Video sẽ dừng ở bước Duyệt. Người dùng duyệt trong ReelAff trước khi đăng.",
            "open": f"{APP_URL}/auto",
        }
    if name == "create_batch":
        body = _clean(args, ("product_ids", "topics", "series_id", "length"))
        batch = _call(http, "POST", "/api/auto/batches", body)
        return {
            "batch_id": batch.get("id"),
            "videos": len(batch.get("runs", [])),
            "note": "Mỗi video dừng ở bước Duyệt.",
        }
    if name == "run_status":
        return _call(http, "GET", f"/api/auto/runs/{int(args['run_id'])}")
    if name == "batch_status":
        return _call(http, "GET", f"/api/auto/batches/{int(args['batch_id'])}")
    if name == "cancel_run":
        return _call(http, "POST", f"/api/auto/runs/{int(args['run_id'])}/cancel")
    if name == "schedule_overview":
        return {
            "queue": _call(http, "GET", "/api/queue"),
            "autopilot_today": _call(http, "GET", "/api/autopilot/digest"),
        }
    if name == "ai_usage":
        u = _call(http, "GET", "/api/ai/usage")
        keep = ("month", "spent_vnd", "cap_vnd", "requests", "warning", "over", "by_feature")
        return {k: u.get(k) for k in keep}
    raise ToolError(f"Không có công cụ {name}")


def _text(data: Any) -> str:
    text = json.dumps(data, ensure_ascii=False, default=str)
    return text if len(text) <= MAX_TEXT else text[:MAX_TEXT] + "… (đã cắt bớt)"


def handle(msg: dict, http) -> dict | None:
    """Xử lý một tin nhắn JSON-RPC; trả về câu trả lời, hoặc None với thông báo (notification)."""
    mid = msg.get("id")
    method = msg.get("method", "")
    if mid is None:  # notification (vd notifications/initialized): không trả lời
        return None
    try:
        if method == "initialize":
            asked = (msg.get("params") or {}).get("protocolVersion")
            result: Any = {
                "protocolVersion": asked if asked in PROTOCOLS else PROTOCOLS[0],
                "capabilities": {"tools": {"listChanged": False}},
                "serverInfo": {"name": "reelaff", "version": __version__},
                "instructions": (
                    "Công cụ của ReelAff (Reels affiliate). Tạo video luôn dừng ở bước Duyệt; "
                    "không công cụ nào duyệt, lên lịch hay đăng bài."
                ),
            }
        elif method == "ping":
            result = {}
        elif method == "tools/list":
            result = {"tools": TOOLS}
        elif method == "tools/call":
            params = msg.get("params") or {}
            try:
                data = run_tool(http, params.get("name", ""), params.get("arguments") or {})
                result = {"content": [{"type": "text", "text": _text(data)}], "isError": False}
            except (ToolError, KeyError, ValueError, TypeError) as e:
                result = {"content": [{"type": "text", "text": str(e)}], "isError": True}
        else:
            return {
                "jsonrpc": "2.0",
                "id": mid,
                "error": {"code": -32601, "message": f"Method not found: {method}"},
            }
    except Exception as e:  # noqa: BLE001 — lỗi gì cũng trả về cho Claude, không làm sập server
        return {"jsonrpc": "2.0", "id": mid, "error": {"code": -32603, "message": str(e)}}
    return {"jsonrpc": "2.0", "id": mid, "result": result}


def main() -> None:  # pragma: no cover — chạy thật bởi Claude Desktop
    import httpx

    url = os.environ.get("REELAFF_URL", "http://127.0.0.1:8000")
    token = os.environ.get("REELAFF_TOKEN", "")
    if not token:
        print("Thiếu REELAFF_TOKEN (tạo trong Cài đặt > Kết nối > Claude Desktop)", file=sys.stderr)
    http = httpx.Client(
        base_url=url, headers={"Authorization": f"Bearer {token}"}, timeout=60, trust_env=False
    )
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            msg = json.loads(line)
        except ValueError:
            out = {
                "jsonrpc": "2.0",
                "id": None,
                "error": {"code": -32700, "message": "Parse error"},
            }
        else:
            out = handle(msg, http) if isinstance(msg, dict) else None
        if out is not None:
            sys.stdout.write(json.dumps(out, ensure_ascii=False) + "\n")
            sys.stdout.flush()


if __name__ == "__main__":  # pragma: no cover
    main()
