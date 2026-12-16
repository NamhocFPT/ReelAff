"""Gắn khoá API theo tài khoản: Facebook Fanpage + Shopee Affiliate.

Secret/token được mã hoá (Fernet) trước khi lưu và KHÔNG BAO GIỜ trả về giao diện —
chỉ trả giá trị đã che (••••1234) và trạng thái kết nối.
"""

from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator
from sqlmodel import Session, select

from reelaff.api.deps import AppContext, ctx, current_user, get_session, load_credentials
from reelaff.models import Integration, IntegrationProvider, User, utcnow
from reelaff.products.shopee import ShopeeApiError, ShopeeOpenApiClient
from reelaff.publishing.facebook import FacebookApiError, FacebookGraphClient
from reelaff.security import mask

router = APIRouter(prefix="/api/integrations", tags=["integrations"])

LABELS = {
    IntegrationProvider.FACEBOOK: ("Page ID", "Page access token"),
    IntegrationProvider.SHOPEE: ("App ID", "Secret"),
}


class IntegrationIn(BaseModel):
    public_id: str = Field(min_length=1, max_length=64)
    secret: str = Field(min_length=8, max_length=1024)

    @field_validator("public_id", "secret")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v or any(ch.isspace() for ch in v):
            raise ValueError("Giá trị không được chứa khoảng trắng")
        return v

    @field_validator("public_id")
    @classmethod
    def _digits(cls, v: str) -> str:
        if not v.isdigit():
            raise ValueError("ID chỉ gồm chữ số")
        return v


class IntegrationOut(BaseModel):
    provider: IntegrationProvider
    connected: bool
    source: str | None = None  # "account" | "env" | None
    public_id: str | None = None
    secret_masked: str | None = None
    display_name: str | None = None
    last_status: str | None = None
    last_error: str | None = None
    last_checked_at: datetime | None = None


class CheckOut(BaseModel):
    ok: bool
    message: str
    integration: IntegrationOut


def _row(session: Session, user: User, provider: IntegrationProvider) -> Integration | None:
    return session.exec(
        select(Integration).where(Integration.user_id == user.id, Integration.provider == provider)
    ).first()


def _describe(
    session: Session, c: AppContext, user: User, provider: IntegrationProvider
) -> IntegrationOut:
    row = _row(session, user, provider)
    if row:
        return IntegrationOut(
            provider=provider,
            connected=True,
            source="account",
            public_id=row.public_id,
            secret_masked=mask(c.box.decrypt(row.secret_enc)),
            display_name=row.display_name,
            last_status=row.last_status,
            last_error=row.last_error,
            last_checked_at=row.last_checked_at,
        )
    creds = load_credentials(session, c, user, provider)
    if creds:  # chỉ có trong .env (môi trường dev)
        return IntegrationOut(
            provider=provider,
            connected=True,
            source="env",
            public_id=creds.public_id,
            secret_masked=mask(creds.secret),
        )
    return IntegrationOut(provider=provider, connected=False)


@router.get("")
def list_integrations(
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> list[IntegrationOut]:
    return [_describe(session, c, user, p) for p in IntegrationProvider]


@router.put("/{provider}")
def save_integration(
    provider: IntegrationProvider,
    body: IntegrationIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> IntegrationOut:
    row = _row(session, user, provider) or Integration(
        user_id=user.id, provider=provider, public_id="", secret_enc=""
    )
    row.public_id = body.public_id
    row.secret_enc = c.box.encrypt(body.secret)
    row.display_name = None
    row.last_status = None
    row.last_error = None
    row.last_checked_at = None
    row.updated_at = utcnow()
    session.add(row)
    session.commit()
    return _describe(session, c, user, provider)


@router.delete("/{provider}", status_code=status.HTTP_204_NO_CONTENT)
def delete_integration(
    provider: IntegrationProvider,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
):
    row = _row(session, user, provider)
    if row:
        session.delete(row)
        session.commit()


def run_check(c: AppContext, provider: IntegrationProvider, public_id: str, secret: str) -> str:
    """Gọi API thật một lần (nhẹ nhất có thể). Trả về tên hiển thị hoặc raise lỗi."""
    http = c.http_factory()
    if provider == IntegrationProvider.SHOPEE:
        ShopeeOpenApiClient(public_id, secret, http=http).check()
        return f"App {public_id}"
    return FacebookGraphClient(
        public_id, secret, c.settings.fb_graph_version, http=http
    ).page_name()


@router.post("/{provider}/check")
def check_integration(
    provider: IntegrationProvider,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> CheckOut:
    creds = load_credentials(session, c, user, provider)
    if creds is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Chưa nhập thông tin kết nối")
    try:
        name = run_check(c, provider, creds.public_id, creds.secret)
        ok, message, error = True, f"Kết nối thành công: {name}", None
    except (ShopeeApiError, FacebookApiError) as e:
        ok, message, error, name = False, str(e), str(e), None

    row = _row(session, user, provider)
    if row:
        row.last_status = "ok" if ok else "error"
        row.last_error = error
        row.last_checked_at = utcnow()
        if ok and provider == IntegrationProvider.FACEBOOK:
            row.display_name = name
        session.add(row)
        session.commit()
    return CheckOut(ok=ok, message=message, integration=_describe(session, c, user, provider))
