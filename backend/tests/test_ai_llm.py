"""Lớp nhà cung cấp AI: Gemini (JSON theo schema, thử lại khi sai JSON, 429) và Claude."""

from types import SimpleNamespace

import pytest
from pydantic import BaseModel

from reelaff.ai.llm import (
    AIError,
    AIRateLimitedError,
    ClaudeLLM,
    GeminiLLM,
    is_llm,
    retry_after_seconds,
)
from reelaff.integrations_check import check_gemini


class Out(BaseModel):
    hook: str
    lines: list[str]


class ApiErr(Exception):
    def __init__(self, code, details=None, message="err"):
        super().__init__(message)
        self.code, self.details, self.message = code, details, message


class FakeModels:
    def __init__(self, *responses):
        self.responses = list(responses)
        self.calls: list[dict] = []

    def generate_content(self, model, contents, config):
        self.calls.append({"model": model, "contents": contents, "config": config})
        r = self.responses.pop(0)
        if isinstance(r, Exception):
            raise r
        return SimpleNamespace(text=r, prompt_feedback=None)

    def get(self, model):
        r = self.responses.pop(0) if self.responses else None
        if isinstance(r, Exception):
            raise r
        return SimpleNamespace(name=f"models/{model}")


def gemini(*responses, **kw):
    sleeps: list[float] = []
    llm = GeminiLLM(SimpleNamespace(models=FakeModels(*responses)), sleep=sleeps.append, **kw)
    return llm, sleeps


GOOD = '{"hook": "Bình này giữ nóng?", "lines": ["Câu 1", "Câu 2"]}'
QUOTA = {"error": {"details": [{"@type": "RetryInfo", "retryDelay": "37s"}]}}


def test_gemini_structured_output_request_and_validation():
    llm, _ = gemini(GOOD)
    out = llm.parse("hệ thống", "đề bài", Out)
    assert out.hook == "Bình này giữ nóng?" and is_llm(llm) and llm.provider == "gemini"
    call = llm.client.models.calls[0]
    cfg = call["config"]
    assert call["model"] == "gemini-3.8-flash" and call["contents"] == "đề bài"
    assert cfg.system_instruction == "hệ thống"
    assert cfg.response_mime_type == "application/json"
    assert cfg.response_json_schema["required"] == ["hook", "lines"]


def test_gemini_retries_invalid_json_then_gives_up():
    llm, _ = gemini('{"hook": 1', "```json\n" + GOOD + "\n```")
    assert llm.parse("s", "p", Out).lines == ["Câu 1", "Câu 2"]
    llm, _ = gemini("[]", '{"x": 1}', "không phải json")
    with pytest.raises(AIError, match="không đúng mẫu sau 3 lần"):
        llm.parse("s", "p", Out)


def test_gemini_429_waits_then_falls_back_then_reports_seconds():
    assert retry_after_seconds(ApiErr(429, QUOTA)) == 37
    assert retry_after_seconds(ApiErr(429, None)) == 30
    # chờ được (≤ max_wait) -> ngủ rồi thử lại cùng model
    llm, sleeps = gemini(ApiErr(429, {"retryDelay": "5s"}), GOOD, max_wait=20)
    assert llm.parse("s", "p", Out).hook and sleeps == [5]
    # chờ quá lâu -> chuyển sang model nhẹ; vẫn 429 -> báo số giây cần đợi
    llm, sleeps = gemini(ApiErr(429, QUOTA), ApiErr(429, QUOTA), max_wait=20)
    with pytest.raises(AIRateLimitedError) as e:
        llm.parse("s", "p", Out)
    assert e.value.seconds == 37 and sleeps == []
    assert "Đã chạm giới hạn miễn phí của Gemini, thử lại sau 37 giây" in str(e.value)
    assert [c["model"] for c in llm.client.models.calls] == [
        "gemini-3.8-flash",
        "gemini-3.5-flash-lite",
    ]


def test_gemini_404_uses_fallback_model_and_errors_are_vietnamese():
    llm, _ = gemini(ApiErr(404), GOOD)
    assert llm.parse("s", "p", Out).hook
    free_tier_msg = "The Gemini API free tier is not available for this project"
    llm, _ = gemini(ApiErr(403, message=free_tier_msg))
    with pytest.raises(AIError, match="chưa bật gói miễn phí"):
        llm.parse("s", "p", Out)
    llm, _ = gemini(ApiErr(403))
    with pytest.raises(AIError, match="Khoá Gemini không có quyền"):
        llm.parse("s", "p", Out)


def test_claude_llm_refusal_and_success():
    ok = SimpleNamespace(stop_reason="end_turn", parsed_output=Out(hook="h", lines=[]))
    calls = []

    def parse(**kw):
        calls.append(kw)
        return ok

    llm = ClaudeLLM(SimpleNamespace(beta=SimpleNamespace(messages=SimpleNamespace(parse=parse))))
    assert llm.parse("s", "p", Out).hook == "h"
    assert calls[0]["output_format"] is Out and calls[0]["fallbacks"] == "default"
    ok.stop_reason = "refusal"
    with pytest.raises(AIError, match="từ chối"):
        llm.parse("s", "p", Out)


def test_check_gemini_results():
    llm, _ = gemini(None, "ok")
    r = check_gemini(llm)
    assert r.ok and r.message == "Kết nối Gemini thành công"
    assert r.details[0] == {"label": "Model", "value": "gemini-3.8-flash"}
    llm, _ = gemini(None, ApiErr(403, message="Gemini API free tier is not available"))
    r = check_gemini(llm)
    assert not r.ok and r.code == "billing_required" and "gói miễn phí" in r.hint
    llm, _ = gemini(ApiErr(400, message="API key not valid"))
    r = check_gemini(llm)
    assert not r.ok and r.code == "invalid_key" and "aistudio.google.com/apikey" in r.hint
    llm, _ = gemini(ApiErr(429, QUOTA))
    r = check_gemini(llm)
    assert r.ok and r.status == "warning" and "37 giây" in r.hint


def test_gemini_auth_key_errors_and_check():
    # Khoá kiểu mới (auth key, bắt đầu bằng "AQ."): 401 khi chưa kích hoạt / gửi sai kiểu
    llm, _ = gemini(ApiErr(401, message="UNAUTHENTICATED"))
    with pytest.raises(AIError, match="khoảng 1 phút"):
        llm.parse("s", "p", Out)
    llm, _ = gemini(ApiErr(401, message="ACCESS_TOKEN_TYPE_UNSUPPORTED"))
    with pytest.raises(AIError, match="AQ. vẫn dùng được"):
        llm.parse("s", "p", Out)
    llm, _ = gemini(ApiErr(401, message="UNAUTHENTICATED"))
    r = check_gemini(llm)
    assert not r.ok and r.code == "unauthenticated" and "1 phút" in r.hint


def test_saving_auth_key_format_is_accepted(auth_client, gemini_box):
    """Khoá "AQ." không bị chặn vì định dạng; được mã hoá và che khi trả về."""
    import reelaff.api.integrations as integ
    from reelaff.integrations_check import CheckResult

    fake_key = "AQ.FakeAuthKeyForTests_0123456789abcdefghijklmnop"
    gemini_box["llm"] = SimpleNamespace(provider="gemini", model="fake", parse=lambda *a, **k: None)
    orig = integ.check_gemini
    integ.check_gemini = lambda llm: CheckResult(True, "ok", "Kết nối Gemini thành công")
    try:
        res = auth_client.put("/api/integrations/gemini", json={"secret": fake_key})
    finally:
        integ.check_gemini = orig
    assert res.status_code == 200, res.text
    body = res.json()
    assert body["saved"] and fake_key not in res.text


def test_gemini_503_retries_then_uses_fallback_and_check_saves_key():
    llm, models = gemini(ApiErr(503), ApiErr(503), GOOD)
    assert llm.parse("s", "p", Out).hook  # thử lại rồi thành công
    llm, _ = gemini(*[ApiErr(503)] * 30)
    with pytest.raises(AIError, match="quá tải"):
        llm.parse("s", "p", Out)
    llm, _ = gemini(None, ApiErr(503, message="high demand"), None, ApiErr(503))
    r = check_gemini(llm)
    assert r.ok and r.status == "warning" and r.code == "overloaded"
