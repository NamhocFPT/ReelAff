"""Phụ thuộc dùng chung cho các router: phiên DB, người dùng hiện tại, client tích hợp."""

from collections.abc import Callable, Iterator
from dataclasses import dataclass
from datetime import UTC, datetime

import httpx
from fastapi import Depends, HTTPException, Request, status
from sqlmodel import Session, select

from reelaff.config import Settings
from reelaff.integrations_check import explain_shopee
from reelaff.models import AuthSession, Integration, IntegrationProvider, User, utcnow
from reelaff.products.shopee import ShopeeApiError
from reelaff.security import LoginRateLimiter, SecretBox, token_digest

SESSION_COOKIE = "reelaff_session"


@dataclass
class AppContext:
    settings: Settings
    engine: object
    box: SecretBox
    limiter: LoginRateLimiter
    # Cho phép test thay HTTP client (không gọi mạng thật trong test).
    http_factory: Callable[[], httpx.Client]
    # Phân cảnh: Claude (None khi chưa có khoá API -> chia bằng luật) + pipeline tạo cảnh
    splitter_factory: Callable[[], object | None] | None = None
    pipeline: object | None = None
    # Nghe thử giọng (tạo khi cần, dùng chung mô hình đọc với pipeline)
    voice_previews: object | None = None
    # Gợi ý từ khoá cảnh nền bằng Claude (None -> bảng từ cố định)
    keyword_suggester_factory: Callable[[], object | None] | None = None
    # Claude: tạo client từ khoá API của người dùng (test thay bằng client giả)
    claude_factory: Callable[[str], object] | None = None
    # Gemini: khoá API -> StructuredLLM (test thay bằng bản giả, không gọi mạng)
    gemini_factory: Callable[[str], object] | None = None
    # Vẹt lên ý tưởng / viết kịch bản: nhận nhà cung cấp AI (hoặc None) -> ideator hoặc None
    ideator_factory: Callable[[object | None], object | None] | None = None
    # Đăng Reels: (page_id, page_token) -> publisher (test thay bằng bản giả, không gọi mạng)
    publisher_factory: Callable[[str, str], object] | None = None


def ctx(request: Request) -> AppContext:
    return request.app.state.ctx


def get_session(c: AppContext = Depends(ctx)) -> Iterator[Session]:
    with Session(c.engine) as session:
        yield session


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=UTC)


def current_user(request: Request, session: Session = Depends(get_session)) -> User:
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        row = session.exec(
            select(AuthSession).where(AuthSession.token_hash == token_digest(token))
        ).first()
        if row and _aware(row.expires_at) > datetime.now(UTC):
            user = session.get(User, row.user_id)
            if user:
                return user
        # Cookie cũ (hết hạn / đã đăng xuất nơi khác / tài khoản bị xoá): xoá luôn cookie,
        # nếu không trang /login sẽ thấy "còn cookie" và chuyển hướng vòng lặp.
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Phiên đăng nhập đã hết hạn",
            headers={"Set-Cookie": f"{SESSION_COOKIE}=; Max-Age=0; Path=/; HttpOnly; SameSite=Lax"},
        )
    auth = request.headers.get("authorization", "")
    if auth.lower().startswith("bearer "):
        return _token_user(request, session, auth[7:].strip())
    raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Bạn cần đăng nhập")


def _token_user(request: Request, session: Session, token: str) -> User:
    """Mã truy cập Claude Desktop: chỉ từ máy này (127.0.0.1) và chỉ các API trong danh sách."""
    from reelaff.mcp_access import LOOPBACK, token_allowed
    from reelaff.models import ApiToken

    host = request.client.host if request.client else ""
    if host not in LOOPBACK:
        raise HTTPException(
            status.HTTP_403_FORBIDDEN, "Mã truy cập chỉ dùng được trên chính máy này"
        )
    row = session.exec(select(ApiToken).where(ApiToken.token_hash == token_digest(token))).first()
    if row is None or row.revoked_at is not None:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED, "Mã truy cập không đúng hoặc đã bị thu hồi"
        )
    if not token_allowed(request.method, request.url.path):
        raise HTTPException(
            status.HTTP_403_FORBIDDEN,
            "Claude Desktop chỉ được xem và tạo video tới bước Duyệt; "
            "duyệt, lên lịch, đăng và xoá phải làm trong ReelAff.",
        )
    user = session.get(User, row.user_id)
    if user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Mã truy cập không còn hiệu lực")
    row.last_used_at = utcnow()
    session.add(row)
    session.commit()
    return user


@dataclass
class Credentials:
    public_id: str
    secret: str
    source: str  # "account" | "env"


def load_credentials(
    session: Session, c: AppContext, user: User, provider: IntegrationProvider
) -> Credentials | None:
    row = session.exec(
        select(Integration).where(Integration.user_id == user.id, Integration.provider == provider)
    ).first()
    if row:
        return Credentials(row.public_id, c.box.decrypt(row.secret_enc), "account")
    s = c.settings
    if provider == IntegrationProvider.SHOPEE and s.shopee_app_id and s.shopee_secret:
        return Credentials(s.shopee_app_id, s.shopee_secret, "env")
    if provider == IntegrationProvider.FACEBOOK and s.fb_page_id and s.fb_page_token:
        return Credentials(s.fb_page_id, s.fb_page_token, "env")
    if provider == IntegrationProvider.ANTHROPIC and s.anthropic_api_key:
        return Credentials("", s.anthropic_api_key, "env")
    if provider == IntegrationProvider.GEMINI and s.gemini_api_key:
        return Credentials("", s.gemini_api_key, "env")
    return None


def preferred_provider(session: Session, user: User) -> str:
    from reelaff.models import BrandKit

    kit = session.exec(select(BrandKit).where(BrandKit.user_id == user.id)).first()
    return (kit.ai_provider if kit else "") or "auto"


def make_llm(c: AppContext, provider: str, secret: str):
    from reelaff.ai.llm import ClaudeLLM, is_llm

    if provider == "gemini":
        return c.gemini_factory(secret) if c.gemini_factory else None
    if not c.claude_factory:
        return None
    client = c.claude_factory(secret)
    if client is None:  # bị chặn khi chạy thử (ai/guard.py)
        return None
    return client if is_llm(client) else ClaudeLLM(client, c.settings.claude_model)


def ai_client(session: Session, c: AppContext, user: User):
    """Nhà cung cấp AI theo lựa chọn trong Cài đặt (Gemini / Claude / tự động).
    Chọn một bên mà chưa có khoá -> dùng bên còn lại nếu có. None khi chưa có khoá nào."""
    pref = preferred_provider(session, user)
    order = ["claude", "gemini"] if pref == "claude" else ["gemini", "claude"]
    for name in order:
        enum = IntegrationProvider.GEMINI if name == "gemini" else IntegrationProvider.ANTHROPIC
        creds = load_credentials(session, c, user, enum)
        if creds:
            llm = make_llm(c, name, creds.secret)
            if llm is not None:
                from reelaff.ledger import blocked_by_budget, metered

                if blocked_by_budget(session, user.id):
                    return None  # vượt ngân sách + chọn dừng: dùng mẫu có sẵn
                return metered(llm, c.engine, user.id)
    return None


# Tên cũ: mọi tính năng AI giờ đi qua ai_client (Claude hoặc Gemini)
claude_client = ai_client


NOT_CONNECTED = {
    IntegrationProvider.SHOPEE: (
        "Chưa kết nối Shopee Affiliate. Vào Cài đặt để nhập App ID và Secret."
    ),
    IntegrationProvider.FACEBOOK: "Chưa kết nối Fanpage. Vào Cài đặt để nhập Page ID và token.",
    IntegrationProvider.PEXELS: "Chưa có API key Pexels. Vào Cài đặt → Kho cảnh nền để nhập.",
    IntegrationProvider.PIXABAY: "Chưa có API key Pixabay. Vào Cài đặt → Kho cảnh nền để nhập.",
    IntegrationProvider.ANTHROPIC: "Chưa có khoá Claude. Vào Cài đặt → Kết nối để nhập.",
    IntegrationProvider.GEMINI: "Chưa có khoá Gemini. Vào Cài đặt → Kết nối để nhập.",
}


def require_credentials(
    session: Session, c: AppContext, user: User, provider: IntegrationProvider
) -> Credentials:
    creds = load_credentials(session, c, user, provider)
    if creds is None:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            {"code": f"{provider.value}_not_connected", "message": NOT_CONNECTED[provider]},
        )
    return creds


def shopee_error(e: ShopeeApiError) -> HTTPException:
    """Lỗi Shopee khi tìm sản phẩm / lấy báo cáo -> 502 kèm giải thích tiếng Việt + cách sửa."""
    code, message, hint = explain_shopee(e)
    return HTTPException(
        status.HTTP_502_BAD_GATEWAY,
        {"code": f"shopee_{code}", "message": f"{message}. {hint}", "raw": str(e)},
    )
