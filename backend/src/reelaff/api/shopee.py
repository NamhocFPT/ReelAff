"""Sản phẩm từ Shopee Affiliate Open API: tìm offer, lưu sản phẩm, tạo link aff kèm 5 Sub ID."""

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlmodel import Session, select

from reelaff.api.catalog import own_product, product_out, remove_product_files, video_count
from reelaff.api.deps import (
    AppContext,
    ctx,
    current_user,
    get_session,
    require_credentials,
    shopee_error,
)
from reelaff.models import IntegrationProvider, Product, User
from reelaff.products.shopee import (
    LIST_TOP_PERFORMING,
    SORT_COMMISSION,
    SORT_PRICE_ASC,
    SORT_PRICE_DESC,
    SORT_RELEVANCE,
    SORT_SALES,
    ShopeeApiError,
    ShopeeOpenApiClient,
)
from reelaff.products.subids import build_sub_ids

router = APIRouter(prefix="/api", tags=["products"])

SORTS = {
    "relevance": SORT_RELEVANCE,
    "sales": SORT_SALES,
    "commission": SORT_COMMISSION,
    "price_asc": SORT_PRICE_ASC,
    "price_desc": SORT_PRICE_DESC,
}


def shopee_client(session: Session, c: AppContext, user: User) -> ShopeeOpenApiClient:
    creds = require_credentials(session, c, user, IntegrationProvider.SHOPEE)
    return ShopeeOpenApiClient(creds.public_id, creds.secret, http=c.http_factory())


def _bad_gateway(e: ShopeeApiError) -> HTTPException:
    return shopee_error(e)


@router.get("/shopee/offers")
def search_offers(
    keyword: str = Query("", max_length=100),
    sort: str = Query("commission", pattern="^(relevance|sales|commission|price_asc|price_desc)$"),
    top: bool = False,
    category_id: int | None = None,
    page: int = Query(1, ge=1, le=100),
    limit: int = Query(20, ge=1, le=50),
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    client = shopee_client(session, c, user)
    try:
        result = client.search_offers(
            keyword=keyword.strip() or None,
            sort_type=SORTS[sort],
            list_type=LIST_TOP_PERFORMING if top else None,
            category_id=category_id,
            page=page,
            limit=limit,
        )
    except ShopeeApiError as e:
        raise _bad_gateway(e) from e
    saved = {
        p.shopee_item_id
        for p in session.exec(select(Product).where(Product.user_id == user.id)).all()
    }
    return {
        "items": [{**o.to_dict(), "saved": o.item_id in saved} for o in result.items],
        "page": result.page,
        "has_next": result.has_next,
    }


class SaveProductIn(BaseModel):
    item_id: str = Field(min_length=1, max_length=32)
    name: str = Field(min_length=1, max_length=300)
    price: int = Field(ge=0)
    commission_rate: float = Field(ge=0, le=1)
    commission: int = Field(default=0, ge=0)
    sales: int = Field(default=0, ge=0)
    rating: float = Field(default=0, ge=0, le=5)
    shop_name: str = ""
    image_url: str | None = None
    product_link: str | None = None
    offer_link: str | None = None


@router.get("/products")
def list_products(
    user: User = Depends(current_user), session: Session = Depends(get_session)
) -> list[dict]:
    stmt = select(Product).where(Product.user_id == user.id).order_by(Product.id.desc())
    return [product_out(p) for p in session.exec(stmt).all()]


@router.post("/products", status_code=status.HTTP_201_CREATED)
def save_product(
    body: SaveProductIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
) -> dict:
    existing = session.exec(
        select(Product).where(Product.user_id == user.id, Product.shopee_item_id == body.item_id)
    ).first()
    p = existing or Product(user_id=user.id, shopee_item_id=body.item_id, name=body.name, price=0)
    for field in (
        "name",
        "price",
        "commission_rate",
        "commission",
        "sales",
        "rating",
        "shop_name",
        "image_url",
        "product_link",
        "offer_link",
    ):
        setattr(p, field, getattr(body, field))
    session.add(p)
    session.commit()
    session.refresh(p)
    return product_out(p)


_own_product = own_product


@router.delete("/products/{product_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_product(
    product_id: int,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
):
    p = _own_product(session, user, product_id)
    if n := video_count(session, p.id):
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            f"Sản phẩm đang có {n} video, xoá video trước rồi xoá sản phẩm",
        )
    session.delete(p)
    session.commit()
    remove_product_files(c, product_id)


class ShortLinkIn(BaseModel):
    reel: str | None = Field(default=None, max_length=50)
    template: str | None = Field(default="reviewnhanh", max_length=50)
    hook: str | None = Field(default=None, max_length=50)
    voice: str | None = Field(default=None, max_length=50)


@router.post("/products/{product_id}/short-link")
def create_short_link(
    product_id: int,
    body: ShortLinkIn,
    user: User = Depends(current_user),
    session: Session = Depends(get_session),
    c: AppContext = Depends(ctx),
) -> dict:
    p = _own_product(session, user, product_id)
    origin = p.product_link or p.offer_link
    if not origin:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Sản phẩm chưa có link gốc trên Shopee")
    sub_ids = build_sub_ids(
        channel="fbreel",
        reel=body.reel or f"p{p.id}",
        template=body.template,
        hook=body.hook,
        voice=body.voice,
    )
    client = shopee_client(session, c, user)
    try:
        short, _long = client.generate_short_link(origin, sub_ids)
    except ShopeeApiError as e:
        raise _bad_gateway(e) from e
    p.aff_link = short
    p.sub_id = "-".join(sub_ids)
    session.add(p)
    session.commit()
    session.refresh(p)
    return product_out(p)
