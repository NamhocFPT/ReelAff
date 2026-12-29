"""Lớp trừu tượng nhà cung cấp AI: mọi tính năng (ý tưởng, kịch bản, chia cảnh, từ khoá nền,
tự động tạo video) gọi `llm.parse(system, prompt, Schema)` và nhận về object Pydantic đã kiểm tra.

- Claude: SDK chính thức `anthropic`, structured output + fallback phía server khi bị từ chối.
- Gemini: SDK `google-genai`, JSON theo schema; kiểm tra lại bằng Pydantic, sai JSON thì thử lại;
  gặp 429 thì chờ theo `retryDelay` (có giới hạn) rồi thử lại, vẫn 429 thì báo số giây cần đợi.

Luật nội dung (không bịa, link chỉ ở bình luận đầu…) nằm trong prompt của từng tính năng VÀ được
kiểm tra lại sau khi nhận kết quả — áp dụng như nhau cho mọi nhà cung cấp.
"""

import re
import time
from collections.abc import Callable
from typing import Protocol, TypeVar

from pydantic import BaseModel, ValidationError

T = TypeVar("T", bound=BaseModel)

PROVIDERS = ("gemini", "claude")
PROVIDER_LABEL = {"gemini": "Gemini", "claude": "Claude"}


class AIError(RuntimeError):
    """Lỗi AI đã dịch sang tiếng Việt, hiển thị được cho người dùng."""


class AIRateLimitedError(AIError):
    def __init__(self, seconds: int, provider: str = "gemini"):
        self.seconds = max(1, int(seconds))
        self.provider = provider
        super().__init__(
            f"Đã chạm giới hạn miễn phí của {PROVIDER_LABEL.get(provider, provider)}, "
            f"thử lại sau {self.seconds} giây."
        )


class StructuredLLM(Protocol):
    provider: str
    model: str

    def parse(self, system: str, prompt: str, schema: type[T], effort: str = "medium") -> T: ...


def is_llm(obj) -> bool:
    # `provider` phải là chuỗi thật (client giả kiểu MagicMock có mọi thuộc tính)
    return isinstance(getattr(obj, "provider", None), str) and callable(getattr(obj, "parse", None))


# ---------- Claude ----------


class ClaudeLLM:
    provider = "claude"

    def __init__(self, client, model: str = "claude-opus-5-5"):
        self.client = client
        self.model = model
        self.last_usage: tuple[int, int] | None = None  # (token vào, token ra) của lần gọi cuối

    def parse(self, system: str, prompt: str, schema: type[T], effort: str = "medium") -> T:
        response = self.client.beta.messages.parse(
            model=self.model,
            max_tokens=16000,
            system=system,
            messages=[{"role": "user", "content": prompt}],
            output_format=schema,
            output_config={"effort": effort},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )
        usage = getattr(response, "usage", None)
        if usage is not None and isinstance(getattr(usage, "input_tokens", None), int):
            self.last_usage = (usage.input_tokens, getattr(usage, "output_tokens", 0) or 0)
        if response.stop_reason == "refusal":
            raise AIError("Claude từ chối yêu cầu; xem lại thông tin đầu vào.")
        if response.stop_reason != "end_turn" or response.parsed_output is None:
            raise AIError(f"Claude không trả về kết quả ({response.stop_reason})")
        return response.parsed_output


# ---------- Gemini ----------

RETRY_DELAY = re.compile(r"(\d+(?:\.\d+)?)s")


def retry_after_seconds(err) -> int:
    """Đọc `retryDelay` ("37s") trong chi tiết lỗi 429 của Google; không có thì 30 giây."""
    details = getattr(err, "details", None)
    stack = [details]
    while stack:
        cur = stack.pop()
        if isinstance(cur, dict):
            delay = cur.get("retryDelay")
            if isinstance(delay, str) and (m := RETRY_DELAY.fullmatch(delay.strip())):
                return max(1, round(float(m.group(1))))
            stack.extend(cur.values())
        elif isinstance(cur, list):
            stack.extend(cur)
    return 30


def _status(err) -> int | None:
    code = getattr(err, "code", None)
    return code if isinstance(code, int) else None


class GeminiLLM:
    """Gemini qua SDK `google-genai`. `client` là `genai.Client` (test truyền bản giả)."""

    provider = "gemini"

    def __init__(
        self,
        client,
        model: str = "gemini-3.8-flash",
        fallback_model: str | None = "gemini-3.5-flash-lite",
        max_wait: float = 20.0,
        json_retries: int = 2,
        sleep: Callable[[float], None] = time.sleep,
    ):
        self.client = client
        self.model = model
        self.fallback_model = fallback_model
        self.max_wait = max_wait
        self.json_retries = json_retries
        self.sleep = sleep
        self.last_usage: tuple[int, int] | None = None  # cộng dồn các lần thử trong một parse
        self.last_model = ""  # model đã thật sự trả lời (chính hoặc dự phòng) — để tính đúng giá

    def _call(self, model: str, system: str, prompt, schema: type[BaseModel]) -> str:
        from google.genai import types

        response = self.client.models.generate_content(
            model=model,
            contents=prompt,
            config=types.GenerateContentConfig(
                system_instruction=system,
                response_mime_type="application/json",
                response_json_schema=schema.model_json_schema(),
                temperature=0.8,
            ),
        )
        self.last_model = model
        meta = getattr(response, "usage_metadata", None)
        tin = getattr(meta, "prompt_token_count", None)
        if isinstance(tin, int):
            tout = sum(
                v
                for v in (
                    getattr(meta, "candidates_token_count", 0),
                    getattr(meta, "thoughts_token_count", 0),
                )
                if isinstance(v, int)
            )
            prev = self.last_usage or (0, 0)
            self.last_usage = (prev[0] + tin, prev[1] + tout)
        text = getattr(response, "text", None)
        if not text:
            feedback = getattr(response, "prompt_feedback", None)
            if feedback is not None and getattr(feedback, "block_reason", None):
                raise AIError("Gemini chặn yêu cầu này vì chính sách an toàn; sửa lại nội dung.")
            raise ValueError("Gemini trả về rỗng")
        return text

    def parse_media(
        self,
        system: str,
        prompt: str,
        schema: type[T],
        youtube_url: str | None = None,
        file_path: str | None = None,
        poll: float = 2.0,
        timeout: float = 300.0,
    ) -> T:
        """Gemini "xem" video: link YouTube công khai (truyền thẳng URL, không tải về) hoặc file
        người dùng tải lên (Files API; xoá file trên Google sau khi phân tích)."""
        from google.genai import types

        uploaded = None
        try:
            if youtube_url:
                media = types.Part(file_data=types.FileData(file_uri=youtube_url))
            elif file_path:
                uploaded = self.client.files.upload(file=file_path)
                waited = 0.0
                while (
                    str(getattr(getattr(uploaded, "state", None), "name", "ACTIVE")) == "PROCESSING"
                ):
                    if waited >= timeout:
                        raise AIError("Gemini xử lý video quá lâu, thử lại với video ngắn hơn.")
                    self.sleep(poll)
                    waited += poll
                    uploaded = self.client.files.get(name=uploaded.name)
                if str(getattr(getattr(uploaded, "state", None), "name", "ACTIVE")) == "FAILED":
                    raise AIError("Gemini không đọc được file video này.")
                media = uploaded
            else:
                raise ValueError("Cần link YouTube hoặc file video")
            return self.parse(system, [media, prompt], schema)
        finally:
            if uploaded is not None:
                try:
                    self.client.files.delete(name=uploaded.name)
                except Exception:  # noqa: BLE001 — file tự hết hạn sau 48 giờ
                    pass

    def parse(self, system: str, prompt, schema: type[T], effort: str = "medium") -> T:
        model = self.model
        waited = 0.0
        last: Exception | None = None
        attempt = 0
        while attempt <= self.json_retries:
            try:
                text = self._call(model, system, prompt, schema)
                return schema.model_validate_json(_strip_fence(text))
            except (ValidationError, ValueError) as e:  # JSON sai schema -> thử lại
                last = e
                attempt += 1
                continue
            except AIError:
                raise
            except Exception as e:  # noqa: BLE001 — lỗi SDK: dịch sang tiếng Việt
                code = _status(e)
                if code == 429:
                    delay = retry_after_seconds(e)
                    if waited + delay <= self.max_wait:
                        self.sleep(delay)
                        waited += delay
                        continue
                    if self.fallback_model and model != self.fallback_model:
                        model = self.fallback_model  # model nhẹ có hạn mức riêng
                        continue
                    raise AIRateLimitedError(delay) from e
                if code == 404 and self.fallback_model and model != self.fallback_model:
                    model = self.fallback_model
                    continue
                if code is not None and code >= 500:
                    # quá tải tạm thời: đợi ngắn rồi thử lại, sau đó đổi sang model dự phòng
                    delay = min(5.0, 2.0 * (1 + waited / 2))
                    if waited + delay <= self.max_wait:
                        self.sleep(delay)
                        waited += delay
                        continue
                    if self.fallback_model and model != self.fallback_model:
                        model = self.fallback_model
                        waited = 0.0
                        continue
                raise AIError(explain_gemini(e)) from e
        raise AIError(f"Gemini trả JSON không đúng mẫu sau {self.json_retries + 1} lần: {last}")


def _strip_fence(text: str) -> str:
    t = text.strip()
    if t.startswith("```"):
        t = t.split("\n", 1)[1] if "\n" in t else ""
        t = t.rsplit("```", 1)[0]
    return t.strip()


def explain_gemini(e: Exception) -> str:
    code = _status(e)
    msg = (getattr(e, "message", None) or str(e) or e.__class__.__name__)[:200]
    if code in (400,) and "API key" in msg:
        return "Khoá Gemini không hợp lệ. Tạo lại khoá ở aistudio.google.com/apikey."
    if code == 401 or "ACCESS_TOKEN_TYPE_UNSUPPORTED" in msg:
        if "ACCESS_TOKEN_TYPE_UNSUPPORTED" in msg:
            return (
                "Google không nhận loại khoá này. Hãy copy đúng khoá ở cột API key trên "
                "aistudio.google.com/apikey (khoá kiểu mới bắt đầu bằng AQ. vẫn dùng được)."
            )
        return (
            "Gemini chưa nhận khoá (401). Khoá vừa tạo cần khoảng 1 phút để kích hoạt — "
            "đợi một chút rồi bấm Lưu & kiểm tra lại."
        )
    if code in (401, 403):
        if "free tier" in msg.lower() or "billing" in msg.lower():
            return (
                "Dự án của khoá Gemini này chưa bật gói miễn phí (free tier). "
                "Tạo khoá ở dự án mới tại aistudio.google.com/apikey hoặc bật billing."
            )
        return "Khoá Gemini không có quyền (sai khoá hoặc dự án bị chặn). Kiểm tra lại khoá."
    if code == 404:
        return f"Không tìm thấy model Gemini ({msg})."
    if code and code >= 500:
        return "Gemini đang quá tải (lỗi tạm thời của Google), thử lại sau ít phút."
    if code is None and "connect" in msg.lower():
        return "Không kết nối được tới Gemini (mạng / proxy)."
    return f"Gemini lỗi: {msg}"
