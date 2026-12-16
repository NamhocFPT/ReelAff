"""Đăng ký, đăng nhập, đăng xuất, hồ sơ, đổi mật khẩu.

Phiên đăng nhập: token ngẫu nhiên trong cookie httpOnly (SameSite=Lax); DB chỉ lưu bản băm SHA-256,
nên đăng xuất / đổi mật khẩu thu hồi được phiên ngay.
"""

from datetime import UTC, datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from pydantic import BaseModel, EmailStr, Field, field_validator
from sqlmodel import Session, delete, select

from reelaff.api.deps import SESSION_COOKIE, AppContext, ctx, current_user, get_session
from reelaff.models import AuthSession, User
from reelaff.security import hash_password, new_session_token, token_digest, verify_password

router = APIRouter(prefix="/api", tags=["auth"])

MIN_PASSWORD = 8


def _check_password(v: str) -> str:
    if len(v) < MIN_PASSWORD:
        raise ValueError(f"Mật khẩu cần ít nhất {MIN_PASSWORD} ký tự")
    if v.isdigit() or v.isalpha():
        raise ValueError("Mật khẩu cần có cả chữ và số")
    return v


class RegisterIn(BaseModel):
    email: EmailStr
    name: str = Field(min_length=1, max_length=80)
    password: str = Field(max_length=128)

    _pw = field_validator("password")(_check_password)

    @field_validator("name")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Vui lòng nhập tên hiển thị")
        return v


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


class ProfileIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)


class PasswordIn(BaseModel):
    current_password: str = Field(max_length=128)
    new_password: str = Field(max_length=128)

    _pw = field_validator("new_password")(_check_password)


class UserOut(BaseModel):
    id: int
    email: str
    name: str
    created_at: datetime


def _out(user: User) -> UserOut:
    return UserOut(id=user.id, email=user.email, name=user.name, created_at=user.created_at)


def _start_session(response: Response, session: Session, c: AppContext, user: User) -> None:
    token = new_session_token()
    session.add(
        AuthSession(
            token_hash=token_digest(token),
            user_id=user.id,
            expires_at=datetime.now(UTC) + timedelta(days=c.settings.session_days),
        )
    )
    session.commit()
    response.set_cookie(
        SESSION_COOKIE,
        token,
        max_age=c.settings.session_days * 86400,
        httponly=True,
        samesite="lax",
        secure=c.settings.cookie_secure,
        path="/",
    )


@router.post("/auth/register", status_code=status.HTTP_201_CREATED)
def register(
    body: RegisterIn,
    response: Response,
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> UserOut:
    if not c.settings.allow_registration:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Đăng ký tài khoản mới đang bị tắt")
    email = body.email.lower()
    if session.exec(select(User).where(User.email == email)).first():
        raise HTTPException(status.HTTP_409_CONFLICT, "Email này đã được đăng ký")
    user = User(email=email, name=body.name, password_hash=hash_password(body.password))
    session.add(user)
    session.commit()
    session.refresh(user)
    _start_session(response, session, c, user)
    return _out(user)


@router.post("/auth/login")
def login(
    body: LoginIn,
    request: Request,
    response: Response,
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> UserOut:
    email = body.email.lower()
    key = f"{email}|{request.client.host if request.client else '-'}"
    if c.limiter.blocked(key):
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Bạn đăng nhập sai quá nhiều lần. Vui lòng thử lại sau 15 phút.",
        )
    user = session.exec(select(User).where(User.email == email)).first()
    if user is None or not verify_password(body.password, user.password_hash):
        c.limiter.fail(key)
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Email hoặc mật khẩu không đúng")
    c.limiter.reset(key)
    _start_session(response, session, c, user)
    return _out(user)


@router.post("/auth/logout", status_code=status.HTTP_204_NO_CONTENT)
def logout(request: Request, response: Response, session: Session = Depends(get_session)):
    token = request.cookies.get(SESSION_COOKIE)
    if token:
        session.exec(delete(AuthSession).where(AuthSession.token_hash == token_digest(token)))
        session.commit()
    response.delete_cookie(SESSION_COOKIE, path="/")
    response.status_code = status.HTTP_204_NO_CONTENT
    return response


@router.get("/auth/me")
def me(user: User = Depends(current_user)) -> UserOut:
    return _out(user)


@router.patch("/account/profile")
def update_profile(
    body: ProfileIn, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> UserOut:
    user.name = body.name.strip()
    session.add(user)
    session.commit()
    session.refresh(user)
    return _out(user)


@router.post("/account/password", status_code=status.HTTP_204_NO_CONTENT)
def change_password(
    body: PasswordIn,
    request: Request,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
):
    if not verify_password(body.current_password, user.password_hash):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Mật khẩu hiện tại không đúng")
    user.password_hash = hash_password(body.new_password)
    session.add(user)
    # Thu hồi mọi phiên khác, giữ phiên đang dùng.
    current = token_digest(request.cookies.get(SESSION_COOKIE, ""))
    session.exec(
        delete(AuthSession).where(AuthSession.user_id == user.id, AuthSession.token_hash != current)
    )
    session.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
