"""Kết nối Claude Desktop qua MCP cục bộ: tạo / thu hồi mã truy cập, hướng dẫn cấu hình."""

from __future__ import annotations

import secrets
import sys

from fastapi import APIRouter, Depends, HTTPException, Request, status
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from reelaff.api.deps import current_user, get_session
from reelaff.models import ApiToken, User, utcnow
from reelaff.security import token_digest

router = APIRouter(prefix="/api/claude-desktop", tags=["mcp"])
MAX_TOKENS = 5


def _cookie_only(request: Request) -> None:
    """Mã truy cập không được tự tạo / thu hồi mã khác (chỉ làm trong ReelAff)."""
    if request.headers.get("authorization"):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Chỉ quản lý mã truy cập trong ReelAff")


def _out(t: ApiToken) -> dict:
    return {
        "id": t.id,
        "name": t.name,
        "prefix": t.prefix,
        "created_at": t.created_at.isoformat(),
        "last_used_at": t.last_used_at.isoformat() if t.last_used_at else None,
    }


def _state(session: Session, user: User) -> dict:
    rows = session.exec(
        select(ApiToken).where(ApiToken.user_id == user.id, ApiToken.revoked_at == None)  # noqa: E711
    ).all()
    return {
        "tokens": [_out(t) for t in rows],
        "server": {
            "command": sys.executable,
            "args": ["-m", "reelaff.mcp_server"],
            "url": "http://127.0.0.1:8000",
        },
        "tools": [
            "Xem danh sách video, trạng thái từng video, hàng đợi đăng",
            "Xem sản phẩm, nhân vật, chuỗi, mẫu tham khảo, kho tài nguyên",
            "Tự động tạo 1 video hoặc hàng loạt (dừng ở bước Duyệt)",
            "Xem tiến độ, huỷ / chạy tiếp lần tự động tạo",
            "Xem Lái tự động và chi phí AI tháng này",
        ],
        "blocked": "Không duyệt, không lên lịch, không đăng, không xoá, không đổi cài đặt.",
    }


@router.get("")
def mcp_state(
    request: Request, user: User = Depends(current_user), session: Session = Depends(get_session)
) -> dict:
    _cookie_only(request)
    return _state(session, user)


class TokenIn(BaseModel):
    name: str = Field(default="Claude Desktop", min_length=1, max_length=40)


@router.post("/tokens", status_code=status.HTTP_201_CREATED)
def create_token(
    body: TokenIn,
    request: Request,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    _cookie_only(request)
    active = session.exec(
        select(ApiToken).where(ApiToken.user_id == user.id, ApiToken.revoked_at == None)  # noqa: E711
    ).all()
    if len(active) >= MAX_TOKENS:
        raise HTTPException(status.HTTP_409_CONFLICT, "Tối đa 5 mã; thu hồi bớt mã cũ trước")
    token = "ra_" + secrets.token_urlsafe(32)
    row = ApiToken(
        user_id=user.id, name=body.name.strip(), token_hash=token_digest(token), prefix=token[:7]
    )
    session.add(row)
    session.commit()
    session.refresh(row)
    # Mã đầy đủ chỉ trả về MỘT lần, máy chủ chỉ giữ bản băm.
    return {**_state(session, user), "created": {**_out(row), "token": token}}


@router.delete("/tokens/{token_id}")
def revoke_token(
    token_id: int,
    request: Request,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    _cookie_only(request)
    row = session.get(ApiToken, token_id)
    if row is None or row.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy mã")
    row.revoked_at = utcnow()
    session.add(row)
    session.commit()
    return _state(session, user)
