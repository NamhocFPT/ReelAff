"""Sản phẩm thủ công (khi chưa có Shopee Open API) và ảnh sản phẩm tải lên."""

import shutil
import uuid
from typing import Annotated

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field, field_validator
from sqlmodel import Session, func, select

from reelaff.api.deps import AppContext, ctx, current_user, get_session
from reelaff.models import Product, User, Video
from reelaff.products.images import (
    MAX_BYTES,
    ImageError,
    image_url,
    images_of,
    product_dir,
    save_image,
    set_images,
)

router = APIRouter(prefix="/api", tags=["catalog"])


def product_out(p: Product) -> dict:
    data = p.model_dump(exclude={"images_json"})
    data["images"] = [{"name": n, "url": image_url(p.id, n)} for n in images_of(p)]
    return data


def own_product(session: Session, user: User, product_id: int) -> Product:
    p = session.get(Product, product_id)
    if p is None or p.user_id != user.id:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy sản phẩm")
    return p


def _link(v: str | None) -> str | None:
    v = (v or "").strip()
    if not v:
        return None
    if not v.startswith(("https://", "http://")):
        raise ValueError("Link phải bắt đầu bằng https://")
    return v


class ManualProductIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    price: int = Field(ge=0, le=1_000_000_000)
    product_link: str | None = Field(default=None, max_length=500)
    # Link tiếp thị tự dán (vd tạo ở affiliate.shopee.vn) — chỉ dùng cho bình luận đầu tiên
    aff_link: str | None = Field(default=None, max_length=500)
    shop_name: str = Field(default="", max_length=120)
    description: str = Field(default="", max_length=2000)

    @field_validator("product_link", "aff_link")
    @classmethod
    def _links(cls, v: str | None) -> str | None:
        return _link(v)

    @field_validator("name")
    @classmethod
    def _name(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 2:
            raise ValueError("Tên sản phẩm quá ngắn")
        return v


class ManualProductPatch(BaseModel):
    name: str | None = Field(default=None, min_length=2, max_length=120)
    price: int | None = Field(default=None, ge=0, le=1_000_000_000)
    product_link: str | None = Field(default=None, max_length=500)
    aff_link: str | None = Field(default=None, max_length=500)
    shop_name: str | None = Field(default=None, max_length=120)
    description: str | None = Field(default=None, max_length=2000)

    @field_validator("product_link", "aff_link")
    @classmethod
    def _links(cls, v: str | None) -> str | None:
        return _link(v)


@router.post("/products/manual", status_code=status.HTTP_201_CREATED)
def create_manual(
    body: ManualProductIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    p = Product(
        user_id=user.id,
        shopee_item_id=f"manual-{uuid.uuid4().hex[:12]}",
        source="manual",
        **body.model_dump(),
    )
    session.add(p)
    session.commit()
    session.refresh(p)
    return product_out(p)


@router.patch("/products/{product_id}")
def update_manual(
    product_id: int,
    body: ManualProductPatch,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    p = own_product(session, user, product_id)
    if p.source != "manual":
        raise HTTPException(
            status.HTTP_409_CONFLICT, "Sản phẩm Shopee lấy từ Open API, không sửa tay"
        )
    for key, value in body.model_dump(exclude_unset=True).items():
        if key in ("name",) and value is None:
            continue
        setattr(p, key, value.strip() if isinstance(value, str) and key == "name" else value)
    session.add(p)
    session.commit()
    session.refresh(p)
    return product_out(p)


@router.post("/products/{product_id}/images", status_code=status.HTTP_201_CREATED)
async def upload_images(
    product_id: int,
    files: Annotated[list[UploadFile], File(description="1–10 ảnh JPG/PNG/WEBP")],
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    p = own_product(session, user, product_id)
    if p.source != "manual":
        raise HTTPException(status.HTTP_409_CONFLICT, "Chỉ tải ảnh cho sản phẩm thủ công")
    errors: list[str] = []
    for f in files:
        data = await f.read(MAX_BYTES + 1)
        try:
            save_image(c.pipeline.media_root, p, data)
        except ImageError as e:
            errors.append(f"{f.filename}: {e}")
    session.add(p)
    session.commit()
    session.refresh(p)
    if errors and len(errors) == len(files):
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_CONTENT, "; ".join(errors))
    return {"product": product_out(p), "errors": errors}


@router.delete("/products/{product_id}/images/{name}")
def delete_image(
    product_id: int,
    name: str,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    p = own_product(session, user, product_id)
    names = images_of(p)
    if name not in names:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy ảnh")
    set_images(p, [n for n in names if n != name])
    (product_dir(c.pipeline.media_root, p.id) / name).unlink(missing_ok=True)
    session.add(p)
    session.commit()
    session.refresh(p)
    return product_out(p)


@router.get("/products/{product_id}/images/{name}")
def get_image(
    product_id: int,
    name: str,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
):
    p = own_product(session, user, product_id)
    if name not in images_of(p):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy ảnh")
    path = product_dir(c.pipeline.media_root, p.id) / name
    if not path.is_file():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Không tìm thấy ảnh")
    return FileResponse(path, headers={"Cache-Control": "private, max-age=86400"})


def video_count(session: Session, product_id: int) -> int:
    return session.exec(
        select(func.count()).select_from(Video).where(Video.product_id == product_id)
    ).one()


def remove_product_files(c: AppContext, product_id: int) -> None:
    shutil.rmtree(product_dir(c.pipeline.media_root, product_id), ignore_errors=True)
