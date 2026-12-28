"""Kiểm tra kết nối Shopee / Facebook và giải thích lỗi bằng tiếng Việt dễ hiểu.

Kết quả có cấu trúc: status ok | warning | error, thông báo, cách khắc phục, mã lỗi,
thời gian phản hồi.
"""

import time
from dataclasses import asdict, dataclass, field
from datetime import UTC, datetime

import httpx

from reelaff.products.shopee import ShopeeApiError, ShopeeOpenApiClient
from reelaff.publishing.facebook import FacebookApiError, FacebookGraphClient
from reelaff.stock.providers import StockError, make_provider

REQUIRED_FB_SCOPES = ("pages_manage_posts", "pages_read_engagement", "pages_show_list")


@dataclass
class CheckResult:
    ok: bool
    status: str  # ok | warning | error
    message: str
    hint: str | None = None
    code: str | None = None
    raw_error: str | None = None
    latency_ms: int = 0
    details: list[dict] = field(default_factory=list)  # [{"label":..., "value":...}]
    checked_at: datetime = field(default_factory=lambda: datetime.now(UTC))

    def to_dict(self) -> dict:
        return asdict(self)


# ---------- Giải thích lỗi ----------

ERR = {
    "timeout": (
        "hết thời gian chờ phản hồi",
        "Kiểm tra mạng Internet rồi bấm kiểm tra lại sau ít phút.",
    ),
    "network": (
        "không kết nối được máy chủ",
        "Kiểm tra Internet, VPN hoặc phần mềm diệt virus/tường lửa có chặn kết nối không.",
    ),
    "ssl": (
        "không xác thực được chứng chỉ bảo mật (SSL)",
        "Phần mềm diệt virus/VPN đang kiểm tra HTTPS. Tắt tính năng quét HTTPS hoặc thêm "
        "ngoại lệ cho Python, rồi kiểm tra lại.",
    ),
    "rate_limited": ("gọi API quá nhiều lần", "Đợi khoảng 1 phút rồi kiểm tra lại."),
    "server_error": ("máy chủ đang gặp sự cố", "Thử lại sau ít phút. Lỗi nằm ở phía nhà cung cấp."),
}


def explain_shopee(e: ShopeeApiError) -> tuple[str, str, str]:
    """Trả về (code, message, hint)."""
    raw = str(e).lower()
    if e.kind in ("timeout", "network", "ssl"):
        msg, hint = ERR[e.kind]
        return e.kind, f"Shopee: {msg}", hint
    if e.status == 429 or "too many" in raw or "rate limit" in raw:
        return "rate_limited", "Shopee: " + ERR["rate_limited"][0], ERR["rate_limited"][1]
    if e.status and e.status >= 500:
        return "server_error", "Shopee: " + ERR["server_error"][0], ERR["server_error"][1]
    if "timestamp" in raw or "expire" in raw:
        return (
            "clock_skew",
            "Giờ trên máy tính bị lệch nên Shopee từ chối chữ ký",
            "Bật “Đặt giờ tự động” trong Windows (Cài đặt → Thời gian và ngôn ngữ) rồi thử lại.",
        )
    if "signature" in raw or "credential" in raw or "app id" in raw or "appid" in raw:
        return (
            "invalid_credentials",
            "Sai App ID hoặc Secret",
            "Sao chép lại App ID và Secret ở affiliate.shopee.vn → Open API. "
            "Không để thừa khoảng trắng, không nhầm Secret với mật khẩu tài khoản.",
        )
    # Đã gặp thật: "error [10035]: You currently do not have access to the Shopee Affiliate
    # Open API Platform" — trả về cả khi App ID chưa được duyệt lẫn App ID không tồn tại.
    if (
        e.status in (401, 403)
        or "[10035]" in raw
        or any(
            k in raw
            for k in ("do not have access", "permission", "not allowed", "forbidden", "unauthor")
        )
    ):
        return (
            "not_approved",
            "Shopee chưa cho App ID này dùng Open API",
            "Nếu hồ sơ Open API đang chờ duyệt (cần hoàn tất đăng ký KOC + mã số thuế), hãy đợi "
            "Shopee duyệt. Nếu đã được duyệt, kiểm tra lại App ID ở "
            "affiliate.shopee.vn → Open API.",
        )
    return "unknown", "Shopee báo lỗi không xác định", "Xem chi tiết lỗi bên dưới hoặc thử lại sau."


def explain_facebook(e: FacebookApiError) -> tuple[str, str, str]:
    raw = str(e).lower()
    if e.kind in ("timeout", "network", "ssl"):
        msg, hint = ERR[e.kind]
        return e.kind, f"Facebook: {msg}", hint
    if e.code == 190 or "access token" in raw or "session has expired" in raw:
        expired = e.subcode in (463, 467) or "expired" in raw
        return (
            "token_expired" if expired else "invalid_token",
            "Page access token đã hết hạn" if expired else "Page access token không hợp lệ",
            "Tạo Page access token mới trong Graph API Explorer (chọn đúng Fanpage, nên đổi sang "
            "token dài hạn) rồi dán lại.",
        )
    if e.code == 100 or "does not exist" in raw or "unsupported get request" in raw:
        return (
            "page_not_found",
            "Không tìm thấy Fanpage với Page ID này",
            "Kiểm tra lại Page ID (Fanpage → Giới thiệu → ID trang); "
            "token phải thuộc đúng Page đó.",
        )
    perm_code = e.code is not None and (e.code == 10 or 200 <= e.code <= 299)
    if perm_code or "permission" in raw:
        return (
            "missing_permission",
            "Token thiếu quyền truy cập Fanpage",
            "Tạo lại token với quyền: " + ", ".join(REQUIRED_FB_SCOPES) + ".",
        )
    if e.code in (4, 17, 32, 613):
        return "rate_limited", "Facebook: " + ERR["rate_limited"][0], ERR["rate_limited"][1]
    if e.status and e.status >= 500:
        return "server_error", "Facebook: " + ERR["server_error"][0], ERR["server_error"][1]
    return (
        "unknown",
        "Facebook báo lỗi không xác định",
        "Xem chi tiết lỗi bên dưới hoặc thử lại sau.",
    )


# ---------- Kiểm tra ----------


def _ms(start: float) -> int:
    return round((time.perf_counter() - start) * 1000)


def check_shopee(http: httpx.Client, app_id: str, secret: str) -> CheckResult:
    start = time.perf_counter()
    try:
        page = ShopeeOpenApiClient(app_id, secret, http=http).check()
    except ShopeeApiError as e:
        code, msg, hint = explain_shopee(e)
        return CheckResult(False, "error", msg, hint, code, str(e), _ms(start))
    ms = _ms(start)
    details = [
        {"label": "App ID", "value": app_id},
        {"label": "Thời gian phản hồi", "value": f"{ms} ms"},
    ]
    if page.items:
        details.insert(1, {"label": "Sản phẩm lấy thử", "value": page.items[0].name})
    return CheckResult(
        True, "ok", "Kết nối Shopee Affiliate thành công", latency_ms=ms, details=details
    )


def check_facebook(http: httpx.Client, version: str, page_id: str, token: str) -> CheckResult:
    start = time.perf_counter()
    client = FacebookGraphClient(page_id, token, version, http=http)
    try:
        page = client.page_info()
    except FacebookApiError as e:
        code, msg, hint = explain_facebook(e)
        return CheckResult(False, "error", msg, hint, code, str(e), _ms(start))

    details = [
        {"label": "Fanpage", "value": page.get("name", "")},
        {"label": "Page ID", "value": page_id},
    ]
    warnings: list[str] = []
    # Quyền & hạn dùng của token (nếu Facebook cho phép tự kiểm tra token).
    try:
        info = client.token_info()
    except FacebookApiError:
        info = {}
    if info:
        scopes = set(info.get("scopes") or [])
        missing = [s for s in REQUIRED_FB_SCOPES if s not in scopes]
        token_type = (info.get("type") or "").upper()
        if token_type and token_type != "PAGE":
            warnings.append("Đây không phải Page access token (đang là " + token_type + ")")
        if missing:
            warnings.append("Token thiếu quyền: " + ", ".join(missing))
        exp = info.get("expires_at")
        details.append(
            {
                "label": "Hạn token",
                "value": "Không hết hạn"
                if not exp
                else datetime.fromtimestamp(int(exp), UTC).strftime("%d/%m/%Y"),
            }
        )
        if scopes:
            details.append({"label": "Quyền", "value": ", ".join(sorted(scopes))})
    else:
        details.append({"label": "Quyền", "value": "Không đọc được (bỏ qua bước này)"})
    ms = _ms(start)
    details.append({"label": "Thời gian phản hồi", "value": f"{ms} ms"})

    if warnings:
        return CheckResult(
            True,
            "warning",
            "Đọc được Fanpage nhưng chưa đủ điều kiện đăng Reels",
            "; ".join(warnings)
            + ". Tạo lại Page access token với quyền: "
            + ", ".join(REQUIRED_FB_SCOPES)
            + ".",
            "missing_permission",
            latency_ms=ms,
            details=details,
        )
    return CheckResult(
        True,
        "ok",
        f"Đã kết nối Fanpage {page.get('name', '')}".strip(),
        latency_ms=ms,
        details=details,
    )


STOCK_NAME = {"pexels": "Pexels", "pixabay": "Pixabay"}
STOCK_KEY_PAGE = {
    "pexels": "pexels.com/api → đăng nhập → Your API Key",
    "pixabay": "pixabay.com/api/docs → đăng nhập → mục Parameters, dòng key",
}


def explain_stock(provider: str, e: StockError) -> tuple[str, str, str]:
    name = STOCK_NAME.get(provider, provider)
    if e.code == "invalid_key":
        return (
            "invalid_key",
            f"{name} từ chối API key",
            "Kiểm tra lại key (không thừa dấu cách). "
            f"Lấy key ở {STOCK_KEY_PAGE.get(provider, name)}.",
        )
    if e.code in ERR:
        msg, hint = ERR[e.code]
        return e.code, f"{name}: {msg}", hint
    return e.code, f"{name}: {e}", "Thử lại sau ít phút."


def check_stock(http: httpx.Client, provider: str, api_key: str) -> CheckResult:
    start = time.perf_counter()
    try:
        total = make_provider(provider, api_key, http).check()
    except StockError as e:
        code, msg, hint = explain_stock(provider, e)
        return CheckResult(False, "error", msg, hint, code, str(e), _ms(start))
    ms = _ms(start)
    name = STOCK_NAME.get(provider, provider)
    return CheckResult(
        True,
        "ok",
        f"Kết nối {name} thành công",
        latency_ms=ms,
        details=[
            {"label": 'Tìm thử "nature"', "value": f"{total:,} kết quả".replace(",", ".")},
            {"label": "Thời gian phản hồi", "value": f"{ms} ms"},
        ],
    )


def check_anthropic(client) -> CheckResult:
    """Thử khoá Claude bằng một lệnh miễn phí (liệt kê model) qua SDK chính thức."""
    import anthropic

    start = time.perf_counter()
    try:
        page = client.models.list(limit=1)
        first = next(iter(page.data), None)
    except anthropic.AuthenticationError as e:
        return CheckResult(
            False,
            "error",
            "Claude từ chối khoá API",
            "Kiểm tra lại khoá (bắt đầu bằng sk-ant-, không thừa dấu cách). "
            "Tạo khoá ở platform.claude.com → API keys.",
            "invalid_key",
            str(e),
            _ms(start),
        )
    except anthropic.PermissionDeniedError as e:
        return CheckResult(
            False,
            "error",
            "Khoá Claude không có quyền dùng API",
            "Kiểm tra workspace của khoá trong Claude Console.",
            "permission_denied",
            str(e),
            _ms(start),
        )
    except anthropic.RateLimitError as e:
        return CheckResult(
            True,
            "warning",
            "Khoá Claude hợp lệ nhưng đang bị giới hạn tốc độ",
            "Thử lại sau ít phút.",
            "rate_limited",
            str(e),
            _ms(start),
        )
    except anthropic.APIConnectionError as e:
        return CheckResult(
            False,
            "error",
            "Không kết nối được tới Claude",
            "Kiểm tra mạng / tường lửa, rồi thử lại.",
            "network",
            str(e),
            _ms(start),
        )
    except anthropic.APIStatusError as e:
        return CheckResult(
            False,
            "error",
            f"Claude báo lỗi {e.status_code}",
            "Thử lại sau ít phút.",
            "api_error",
            str(e),
            _ms(start),
        )
    ms = _ms(start)
    details = [{"label": "Thời gian phản hồi", "value": f"{ms} ms"}]
    if first is not None:
        details.insert(0, {"label": "Model khả dụng", "value": getattr(first, "id", "")})
    return CheckResult(True, "ok", "Kết nối Claude thành công", latency_ms=ms, details=details)


def check_gemini(llm) -> CheckResult:
    """Thử khoá Gemini: kiểm tra model VÀ gọi sinh thử 1 lượt ngắn để chắc chắn dự án có
    quyền `generateContent` (tránh trường hợp `models.get` qua nhưng sinh nội dung bị 403)."""
    from google.genai import types

    from reelaff.ai.llm import retry_after_seconds

    start = time.perf_counter()
    models = [m for m in (llm.model, getattr(llm, "fallback_model", None)) if m]
    found, working_name, last = None, None, None
    for name in models:
        try:
            found = llm.client.models.get(model=name)
            llm.client.models.generate_content(
                model=name,
                contents="1",
                config=types.GenerateContentConfig(max_output_tokens=4),
            )
            working_name = (getattr(found, "name", "") or name).removeprefix("models/")
            break
        except Exception as e:  # noqa: BLE001 — dịch lỗi SDK bên dưới
            last = e
            code = getattr(e, "code", None)
            if code == 404:
                found = None
                continue
            if isinstance(code, int) and code >= 500:
                continue  # model đang quá tải: thử model dự phòng
            break
    if working_name is None:
        e = last
        code = getattr(e, "code", None)
        raw = str(e)[:500] if e else ""
        if code == 429:
            wait = retry_after_seconds(e)
            return CheckResult(
                True,
                "warning",
                "Khoá Gemini hợp lệ nhưng đã chạm giới hạn miễn phí",
                f"Thử lại sau khoảng {wait} giây (hạn mức tính theo dự án, reset mỗi ngày).",
                "rate_limited",
                raw,
                _ms(start),
            )
        if code in (400, 401, 403):
            low = raw.lower()
            if code == 401 or "access_token_type_unsupported" in low:
                from reelaff.ai.llm import explain_gemini

                return CheckResult(
                    False,
                    "error",
                    "Gemini chưa nhận khoá",
                    explain_gemini(e),
                    "unauthenticated",
                    raw,
                    _ms(start),
                )
            if code == 403 and ("free tier" in low or "billing" in low):
                return CheckResult(
                    False,
                    "error",
                    "Khoá Gemini không dùng được trên dự án này",
                    "Google báo dự án chưa bật gói miễn phí. Vào aistudio.google.com/apikey → "
                    "tạo khoá ở dự án mới (hoặc bật billing cho dự án này), rồi dán lại.",
                    "billing_required",
                    raw,
                    _ms(start),
                )
            return CheckResult(
                False,
                "error",
                "Gemini từ chối khoá API",
                "Kiểm tra lại khoá (khoá cũ bắt đầu bằng AIza, khoá mới bắt đầu bằng AQ.; "
                "không thừa dấu cách). "
                "Tạo khoá miễn phí ở aistudio.google.com/apikey.",
                "invalid_key",
                raw,
                _ms(start),
            )
        if code == 404:
            return CheckResult(
                False,
                "error",
                "Khoá hợp lệ nhưng không dùng được model Gemini đã cấu hình",
                f"Đổi GEMINI_MODEL trong .env (đang là {llm.model}).",
                "model_not_found",
                raw,
                _ms(start),
            )
        if isinstance(code, int) and code >= 500:
            # Google đã nhận khoá (lỗi xác thực là 401/403); chỉ là model đang quá tải
            return CheckResult(
                True,
                "warning",
                "Khoá Gemini hợp lệ nhưng Gemini đang quá tải",
                "Google báo model đang quá tải (thường chỉ vài phút). Khoá đã được lưu; "
                "ReelAff sẽ tự thử lại và chuyển sang model dự phòng khi viết nội dung.",
                "overloaded",
                raw,
                _ms(start),
            )
        if code is None:
            return CheckResult(
                False,
                "error",
                "Không kết nối được tới Gemini",
                "Kiểm tra mạng / tường lửa, rồi thử lại.",
                "network",
                raw,
                _ms(start),
            )
        return CheckResult(
            False,
            "error",
            f"Gemini báo lỗi {code}",
            "Thử lại sau ít phút.",
            "api_error",
            raw,
            _ms(start),
        )
    ms = _ms(start)
    return CheckResult(
        True,
        "ok",
        "Kết nối Gemini thành công",
        latency_ms=ms,
        details=[
            {"label": "Model", "value": working_name},
            {"label": "Thời gian phản hồi", "value": f"{ms} ms"},
        ],
    )


YT_KEY_HELP = (
    "console.cloud.google.com → chọn dự án → APIs & Services → Library → bật "
    '"YouTube Data API v3" → Credentials → Create credentials → API key.'
)


def check_youtube(http: httpx.Client, api_key: str) -> CheckResult:
    """Lấy 1 video thịnh hành ở VN (tốn 1 đơn vị hạn mức)."""
    from reelaff.trends.youtube import DAILY_QUOTA, YouTubeClient, YouTubeError

    start = time.perf_counter()
    try:
        YouTubeClient(api_key, http).check()
    except YouTubeError as e:
        hint = {
            "invalid_key": f"Kiểm tra lại khoá (thường bắt đầu bằng AIza). Tạo khoá: {YT_KEY_HELP}",
            "api_disabled": "Mở console.cloud.google.com → APIs & Services → Library → "
            "YouTube Data API v3 → Enable, đợi 1–2 phút rồi kiểm tra lại.",
            "quota": "Đợi tới khi hạn mức reset, hoặc xin thêm hạn mức trong Google Cloud.",
            "forbidden": "Trong Credentials, bỏ giới hạn ứng dụng của khoá hoặc cho phép "
            "YouTube Data API v3.",
        }.get(e.code, "Thử lại sau ít phút.")
        ok = e.code == "quota"
        return CheckResult(
            ok, "warning" if ok else "error", str(e), hint, e.code, e.raw, _ms(start)
        )
    ms = _ms(start)
    return CheckResult(
        True,
        "ok",
        "Kết nối YouTube Data API thành công",
        latency_ms=ms,
        details=[
            {
                "label": "Hạn mức mặc định",
                "value": f"{DAILY_QUOTA:,} đơn vị/ngày".replace(",", "."),
            },
            {"label": "Thời gian phản hồi", "value": f"{ms} ms"},
        ],
    )
