"""Gắn khoá API theo tài khoản: Facebook Fanpage, Shopee Affiliate, Pexels, Pixabay, Claude, Gemini.

Secret/token được mã hoá (Fernet) trước khi lưu và KHÔNG BAO GIỜ trả về giao diện —
chỉ trả giá trị đã che (••••1234) và kết quả kiểm tra kết nối gần nhất.
Khi lưu, khoá được KIỂM TRA TRƯỚC: sai thì không lưu (trừ khi người dùng chọn "vẫn lưu").
"""

import json
from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field, field_validator
from sqlmodel import Session, select

from reelaff.api.deps import AppContext, ctx, current_user, get_session, load_credentials
from reelaff.integrations_check import (
    CheckResult,
    check_anthropic,
    check_facebook,
    check_gemini,
    check_shopee,
    check_stock,
    check_youtube,
)
from reelaff.models import Integration, IntegrationProvider, User, utcnow
from reelaff.security import mask

router = APIRouter(prefix="/api/integrations", tags=["integrations"])


# chỉ cần API key (không có ID)
KEY_ONLY = (
    IntegrationProvider.PEXELS,
    IntegrationProvider.PIXABAY,
    IntegrationProvider.ANTHROPIC,
    IntegrationProvider.GEMINI,
    IntegrationProvider.YOUTUBE,
)


class CredentialsIn(BaseModel):
    public_id: str = Field(default="", max_length=64)
    secret: str = Field(max_length=1024)

    @field_validator("public_id", "secret", mode="before")
    @classmethod
    def _strip(cls, v):
        return v.strip() if isinstance(v, str) else v

    @field_validator("public_id")
    @classmethod
    def _id(cls, v: str) -> str:
        # Pexels / Pixabay không có ID (để trống); Shopee / Facebook kiểm tra ở `require_id`.
        if v and not v.isdigit():
            raise ValueError("ID chỉ gồm chữ số (không có chữ, dấu cách hay ký tự khác)")
        if v and len(v) < 3:
            raise ValueError("ID quá ngắn")
        return v

    @field_validator("secret")
    @classmethod
    def _secret(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Khoá bí mật quá ngắn (ít nhất 8 ký tự)")
        if any(ch.isspace() for ch in v):
            raise ValueError("Khoá bí mật không được chứa khoảng trắng hoặc xuống dòng")
        return v


class SaveIn(CredentialsIn):
    force: bool = False  # lưu dù kiểm tra thất bại (vd. Shopee chưa duyệt, mạng lỗi tạm thời)


class CheckOut(BaseModel):
    ok: bool
    status: str
    message: str
    hint: str | None = None
    code: str | None = None
    raw_error: str | None = None
    latency_ms: int = 0
    details: list[dict] = []
    checked_at: datetime


class IntegrationOut(BaseModel):
    provider: IntegrationProvider
    connected: bool
    source: str | None = None  # "account" | "env" | None
    public_id: str | None = None
    secret_masked: str | None = None
    display_name: str | None = None
    last_check: CheckOut | None = None


class SaveOut(BaseModel):
    saved: bool
    result: CheckOut
    integration: IntegrationOut


class CheckResponse(BaseModel):
    result: CheckOut
    integration: IntegrationOut


def _row(session: Session, user: User, provider: IntegrationProvider) -> Integration | None:
    return session.exec(
        select(Integration).where(Integration.user_id == user.id, Integration.provider == provider)
    ).first()


def _last_check(row: Integration) -> CheckOut | None:
    if not row.last_status or not row.last_checked_at:
        return None
    return CheckOut(
        ok=row.last_status != "error",
        status=row.last_status,
        message=row.last_message or "",
        hint=row.last_hint,
        code=row.last_code,
        raw_error=row.last_error,
        latency_ms=row.last_latency_ms or 0,
        details=json.loads(row.last_details_json or "[]"),
        checked_at=row.last_checked_at,
    )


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
            last_check=_last_check(row),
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


def require_id(provider: IntegrationProvider, public_id: str) -> str:
    """Shopee / Facebook bắt buộc có ID; Pexels / Pixabay bỏ qua ID."""
    if provider in KEY_ONLY:
        return ""
    if not public_id:
        raise HTTPException(
            status.HTTP_422_UNPROCESSABLE_CONTENT,
            [{"type": "value_error", "loc": ["body", "public_id"], "msg": "Vui lòng nhập ID"}],
        )
    return public_id


def run_check(
    c: AppContext, provider: IntegrationProvider, public_id: str, secret: str
) -> CheckResult:
    """Gọi API thật một lần (nhẹ nhất có thể)."""
    if provider in (IntegrationProvider.ANTHROPIC, IntegrationProvider.GEMINI):
        make = c.claude_factory if provider == IntegrationProvider.ANTHROPIC else c.gemini_factory
        client = make(secret) if make else None
        if client is None:
            from reelaff.ai.guard import BLOCKED_MESSAGE

            return CheckResult(ok=False, status="warning", message=BLOCKED_MESSAGE)
        check = check_anthropic if provider == IntegrationProvider.ANTHROPIC else check_gemini
        return check(client)
    http = c.http_factory()
    if provider == IntegrationProvider.YOUTUBE:
        return check_youtube(http, secret)
    if provider in KEY_ONLY:
        return check_stock(http, provider.value, secret)
    if provider == IntegrationProvider.SHOPEE:
        return check_shopee(http, public_id, secret)
    return check_facebook(http, c.settings.fb_graph_version, public_id, secret)


def _store(row: Integration, r: CheckResult) -> None:
    row.last_status = r.status
    row.last_message = r.message
    row.last_hint = r.hint
    row.last_code = r.code
    row.last_error = r.raw_error
    row.last_latency_ms = r.latency_ms
    row.last_details_json = json.dumps(r.details, ensure_ascii=False)
    row.last_checked_at = r.checked_at
    if r.ok and row.provider == IntegrationProvider.FACEBOOK:
        row.display_name = next(
            (d["value"] for d in r.details if d.get("label") == "Fanpage"), row.display_name
        )


AI_PROVIDERS = (IntegrationProvider.ANTHROPIC, IntegrationProvider.GEMINI)


def logged_check(
    session: Session,
    c: AppContext,
    user: User,
    provider: IntegrationProvider,
    public_id: str,
    secret: str,
) -> CheckResult:
    """Kiểm tra kết nối; kiểm khoá AI cũng tốn một lệnh nhỏ -> ghi vào Sổ chi phí AI."""
    from reelaff.ai.guard import BLOCKED_MESSAGE

    result = run_check(c, provider, public_id, secret)
    if provider in AI_PROVIDERS and result.message != BLOCKED_MESSAGE:
        from reelaff.ledger import cost_vnd, month_key
        from reelaff.models import AiUsage

        name = "gemini" if provider == IntegrationProvider.GEMINI else "claude"
        session.add(
            AiUsage(
                user_id=user.id,
                month=month_key(utcnow()),
                provider=name,
                feature="settings:check",
                input_tokens=1,
                output_tokens=4,
                vnd=cost_vnd(name, 1, 4) if result.ok else 0,
                ok=result.ok,
            )
        )
        session.commit()
    return result


@router.get("")
def list_integrations(
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> list[IntegrationOut]:
    return [_describe(session, c, user, p) for p in IntegrationProvider]


@router.post("/{provider}/test")
def test_credentials(
    provider: IntegrationProvider,
    body: CredentialsIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> CheckOut:
    """Thử khoá mà KHÔNG lưu."""
    public_id = require_id(provider, body.public_id)
    return CheckOut(**logged_check(session, c, user, provider, public_id, body.secret).to_dict())


@router.put("/{provider}")
def save_integration(
    provider: IntegrationProvider,
    body: SaveIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> SaveOut:
    public_id = require_id(provider, body.public_id)
    result = logged_check(session, c, user, provider, public_id, body.secret)
    if not result.ok and not body.force:
        return SaveOut(
            saved=False,
            result=CheckOut(**result.to_dict()),
            integration=_describe(session, c, user, provider),
        )
    row = _row(session, user, provider) or Integration(
        user_id=user.id, provider=provider, public_id="", secret_enc=""
    )
    row.public_id = public_id
    row.secret_enc = c.box.encrypt(body.secret)
    row.display_name = None
    row.updated_at = utcnow()
    _store(row, result)
    session.add(row)
    session.commit()
    return SaveOut(
        saved=True,
        result=CheckOut(**result.to_dict()),
        integration=_describe(session, c, user, provider),
    )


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


@router.post("/{provider}/check")
def check_integration(
    provider: IntegrationProvider,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> CheckResponse:
    creds = load_credentials(session, c, user, provider)
    if creds is None:
        raise HTTPException(status.HTTP_409_CONFLICT, "Chưa nhập thông tin kết nối")
    result = logged_check(session, c, user, provider, creds.public_id, creds.secret)
    row = _row(session, user, provider)
    if row:
        _store(row, result)
        session.add(row)
        session.commit()
    return CheckResponse(
        result=CheckOut(**result.to_dict()), integration=_describe(session, c, user, provider)
    )
