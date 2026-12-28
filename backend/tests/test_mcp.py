"""MCP cục bộ cho Claude Desktop: mã truy cập, giới hạn thao tác, giao thức JSON-RPC."""

from reelaff.mcp_access import token_allowed
from reelaff.mcp_server import TOOLS, handle
from tests.test_storyboard import product_id  # noqa: F401 — fixture


def new_token(client) -> str:
    r = client.post("/api/claude-desktop/tokens", json={"name": "Máy nhà"})
    assert r.status_code == 201, r.text
    return r.json()["created"]["token"]


class Bearer:
    """Gọi API như Claude Desktop: chỉ có mã truy cập, không có cookie đăng nhập."""

    def __init__(self, client, token):
        self.client, self.token = client, token

    def request(self, method, path, json=None):
        jar = dict(self.client.cookies)
        self.client.cookies.clear()
        try:
            return self.client.request(
                method, path, json=json, headers={"Authorization": f"Bearer {self.token}"}
            )
        finally:
            for k, v in jar.items():
                self.client.cookies.set(k, v)


def test_allowlist_has_no_approve_publish_delete():
    assert token_allowed("POST", "/api/auto/runs")
    assert token_allowed("GET", "/api/videos/3/storyboard")
    for m, p in [
        ("POST", "/api/videos/3/publish-now"),
        ("POST", "/api/videos/3/schedule"),
        ("POST", "/api/auto/batches/1/approve"),
        ("POST", "/api/videos/bulk-delete"),
        ("PUT", "/api/integrations/facebook"),
        ("POST", "/api/claude-desktop/tokens"),
        ("POST", "/api/autopilot/run"),
    ]:
        assert not token_allowed(m, p), p


def test_token_is_shown_once_scoped_and_revocable(auth_client):
    token = new_token(auth_client)
    assert token.startswith("ra_")
    state = auth_client.get("/api/claude-desktop").json()
    assert state["tokens"][0]["prefix"] == token[:7] and "token" not in state["tokens"][0]
    assert state["server"]["args"] == ["-m", "reelaff.mcp_server"]
    b = Bearer(auth_client, token)
    assert b.request("GET", "/api/videos").status_code == 200
    r = b.request("POST", "/api/videos/1/publish-now")
    assert r.status_code == 403 and "Duyệt" in r.json()["detail"]
    assert b.request("POST", "/api/claude-desktop/tokens", {"name": "x"}).status_code == 403
    assert Bearer(auth_client, "ra_sai").request("GET", "/api/videos").status_code == 401
    assert auth_client.get("/api/claude-desktop").json()["tokens"][0]["last_used_at"]
    tid = state["tokens"][0]["id"]
    assert auth_client.delete(f"/api/claude-desktop/tokens/{tid}").json()["tokens"] == []
    assert b.request("GET", "/api/videos").status_code == 401


def test_jsonrpc_protocol_and_tools(auth_client, product_id):  # noqa: F811
    b = Bearer(auth_client, new_token(auth_client))
    init = handle({"jsonrpc": "2.0", "id": 1, "method": "initialize", "params": {}}, b)
    assert init["result"]["serverInfo"]["name"] == "reelaff"
    assert init["result"]["capabilities"]["tools"] is not None
    assert handle({"jsonrpc": "2.0", "method": "notifications/initialized"}, b) is None
    names = {
        t["name"]
        for t in handle({"jsonrpc": "2.0", "id": 2, "method": "tools/list"}, b)["result"]["tools"]
    }
    assert {"create_video", "list_videos", "schedule_overview"} <= names
    assert not any("publish" in n or "approve" in n for n in names)
    assert len(names) == len(TOOLS)

    def call(name, **args):
        r = handle(
            {
                "jsonrpc": "2.0",
                "id": 3,
                "method": "tools/call",
                "params": {"name": name, "arguments": args},
            },
            b,
        )
        return r["result"]

    prods = call("list_products")
    assert not prods["isError"] and "Bình giữ nhiệt" in prods["content"][0]["text"]
    bad = call("create_video")
    assert bad["isError"] and "product_id hoặc topic" in bad["content"][0]["text"]
    ok = call("create_video", topic="Mẹo uống đủ nước mỗi ngày")
    assert not ok["isError"] and "run_id" in ok["content"][0]["text"], ok
    assert not call("ai_usage")["isError"]
    assert not call("schedule_overview")["isError"]
    unknown = handle({"jsonrpc": "2.0", "id": 9, "method": "resources/list"}, b)
    assert unknown["error"]["code"] == -32601
