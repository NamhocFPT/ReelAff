"""Sổ chi phí AI: tự ghi mọi lần gọi, token thật, ngân sách, không trả tiền hai lần."""

import time

from pydantic import BaseModel
from sqlmodel import Session, select

from reelaff.ledger import SCOPE, MeteredLLM, feature_label, fingerprint
from reelaff.models import AiUsage, BgTask
from tests.test_bgtasks import TRANSCRIPT, wait_done
from tests.test_editor_pro import connect_fake_ai


class Draft(BaseModel):
    name: str
    species: str = "fox"
    color: str = "#F4A261"
    accent: str = "#2A9D8F"


class FakeLLM:
    provider = "gemini"
    model = "fake"

    def __init__(self, usage=None, delay=0.0):
        self.calls = 0
        self.usage = usage
        self.delay = delay
        self.last_usage = None

    def parse(self, system, prompt, schema, effort="medium"):
        self.calls += 1
        time.sleep(self.delay)
        self.last_usage = self.usage
        return schema(name="Cáo Nhỏ", species="fox", color="#F4A261", accent="#2A9D8F")


def rows(client):
    with Session(client.app.state.engine) as s:
        return s.exec(select(AiUsage)).all()


def test_every_ai_call_is_recorded_with_real_tokens(auth_client):
    connect_fake_ai(auth_client, FakeLLM(usage=(1200, 300)))
    r = auth_client.post("/api/characters/generate", json={"description": "một bạn cáo cam"})
    assert r.json()["source"] == "gemini"
    [row] = rows(auth_client)
    assert row.feature == "/api/characters/generate" and row.provider == "gemini"
    assert (row.input_tokens, row.output_tokens) == (1200, 300) and row.vnd > 0
    u = auth_client.get("/api/ai/usage").json()
    assert u["requests"] == 1 and u["tokens"] == 1500
    assert u["by_feature"][0]["label"] == "Tạo nhân vật"
    assert u["by_provider"][0]["label"] == "Gemini"
    assert feature_label("/api/videos/:id/resplit") == "Chia cảnh"


def test_budget_warning_and_hard_stop(auth_client):
    connect_fake_ai(auth_client, FakeLLM(usage=(800_000, 0)))  # ~15.600đ một lần (Flash 0,75 USD)
    b = auth_client.put("/api/ai/budget", json={"monthly_vnd": 20000, "warn_percent": 50}).json()
    assert b["cap_vnd"] == 20000 and not b["warning"]
    auth_client.post("/api/characters/generate", json={"description": "bạn cáo"})
    st = auth_client.get("/api/ai/usage").json()
    assert st["warning"] and not st["over"]
    auth_client.post("/api/characters/generate", json={"description": "bạn cáo"})
    assert auth_client.get("/api/ai/usage").json()["over"]
    # chưa chọn dừng: vẫn gọi AI; chọn dừng: dùng mẫu có sẵn, không tốn thêm
    assert (
        auth_client.post("/api/characters/generate", json={"description": "bạn cáo"}).json()[
            "source"
        ]
        == "gemini"
    )
    auth_client.put("/api/ai/budget", json={"monthly_vnd": 20000, "hard_stop": True})
    r = auth_client.post("/api/characters/generate", json={"description": "bạn cáo"}).json()
    assert r["source"] == "rules" and len(rows(auth_client)) == 3
    assert auth_client.put("/api/ai/budget", json={"monthly_vnd": -1}).status_code == 422


def test_retry_in_same_task_scope_does_not_pay_twice(auth_client):
    inner = FakeLLM(usage=(500, 100))
    uid = auth_client.get("/api/auth/me").json()["id"]
    llm = MeteredLLM(inner, auth_client.app.state.engine, uid)
    token = SCOPE.set("abc")
    try:
        a = llm.parse("sys", "viết", Draft)
        b = llm.parse("sys", "viết", Draft)  # chạy lại: lấy kết quả đã trả tiền
        c = llm.parse("sys", "viết khác", Draft)
    finally:
        SCOPE.reset(token)
    d = llm.parse("sys", "viết", Draft)  # ngoài tác vụ nền: luôn gọi mới
    assert a == b and inner.calls == 3 and c and d
    assert len(rows(auth_client)) == 3


def test_failed_call_recorded_without_cost(auth_client):
    class Boom(FakeLLM):
        def parse(self, *a, **k):
            from reelaff.ai.llm import AIError

            raise AIError("hết hạn mức")

    uid = auth_client.get("/api/auth/me").json()["id"]
    llm = MeteredLLM(Boom(), auth_client.app.state.engine, uid)
    try:
        llm.parse("sys", "x", Draft)
    except Exception:  # noqa: BLE001
        pass
    [row] = rows(auth_client)
    assert not row.ok and row.vnd == 0
    assert auth_client.get("/api/ai/usage").json()["failed"] == 1


def test_double_click_returns_same_running_task(auth_client):
    connect_fake_ai(auth_client, FakeLLM(delay=0.6))
    body = {"path": "/api/references/transcript", "body": {"transcript": TRANSCRIPT}}
    first = auth_client.post("/api/tasks", json=body).json()
    second = auth_client.post("/api/tasks", json=body).json()
    assert first["id"] == second["id"]
    wait_done(auth_client, first["id"])
    third = auth_client.post("/api/tasks", json=body).json()  # chạy lại có chủ ý -> tác vụ mới
    assert third["id"] != first["id"]
    wait_done(auth_client, third["id"])
    with Session(auth_client.app.state.engine) as s:
        keys = [t.idem_key for t in s.exec(select(BgTask)).all()]
    fp = fingerprint("POST", body["path"], body["body"])
    assert keys[0] == fp and keys[1].startswith(fp + ":r")
    hdr = {"Idempotency-Key": "nut-bam-1"}
    h1 = auth_client.post("/api/tasks", json=body, headers=hdr).json()
    wait_done(auth_client, h1["id"])
    h2 = auth_client.post("/api/tasks", json=body, headers=hdr).json()  # gửi lại cùng khoá
    assert h1["id"] == h2["id"]
