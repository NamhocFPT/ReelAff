"""Shopee Affiliate Open API (GraphQL). KHÔNG scrape Shopee — chỉ dùng API chính thức.

Tài liệu tóm tắt: docs/SHOPEE_OPEN_API.md (đối chiếu Open API Explorer V2, 2026-12-16).
  Authorization: SHA256 Credential={app_id}, Timestamp={ts}, Signature={sig}
  với sig = sha256(app_id + ts + payload + secret), payload = đúng chuỗi JSON body gửi đi.
"""

import hashlib
import json
import time
from collections.abc import Callable, Iterator
from dataclasses import asdict, dataclass

import httpx

SHOPEE_GRAPHQL_URL = "https://open-api.affiliate.shopee.vn/graphql"

# productOfferV2.sortType
SORT_RELEVANCE, SORT_SALES, SORT_PRICE_DESC, SORT_PRICE_ASC, SORT_COMMISSION = 1, 2, 3, 4, 5
# productOfferV2.listType
LIST_ALL, LIST_HIGHEST_COMMISSION, LIST_TOP_PERFORMING = 0, 1, 2


class ShopeeApiError(RuntimeError):
    """Lỗi gọi Shopee. `kind`: timeout | network | http | graphql; `status`: mã HTTP nếu có."""

    def __init__(self, message: str, kind: str = "graphql", status: int | None = None) -> None:
        super().__init__(message)
        self.kind = kind
        self.status = status


@dataclass
class ProductOffer:
    item_id: str
    name: str
    price: int
    commission_rate: float
    commission: int
    sales: int
    rating: float
    image_url: str
    offer_link: str
    product_link: str
    shop_name: str
    discount_rate: int = 0

    def to_dict(self) -> dict:
        return asdict(self)


@dataclass
class OfferPage:
    items: list[ProductOffer]
    page: int
    has_next: bool


def sign(app_id: str, secret: str, timestamp: int, payload: str) -> str:
    raw = f"{app_id}{timestamp}{payload}{secret}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def auth_header(app_id: str, secret: str, payload: str, timestamp: int | None = None) -> str:
    ts = timestamp if timestamp is not None else int(time.time())
    sig = sign(app_id, secret, ts, payload)
    return f"SHA256 Credential={app_id}, Timestamp={ts}, Signature={sig}"


def gql(value) -> str:
    """Chuyển giá trị Python sang literal GraphQL an toàn (escape chuỗi bằng JSON)."""
    if isinstance(value, bool):
        return "true" if value else "false"
    if isinstance(value, int | float):
        return str(value)
    if isinstance(value, str):
        return json.dumps(value, ensure_ascii=False)
    if isinstance(value, list | tuple):
        return "[" + ",".join(gql(v) for v in value) + "]"
    if isinstance(value, dict):
        return "{" + ",".join(f"{k}:{gql(v)}" for k, v in value.items()) + "}"
    raise TypeError(f"Không hỗ trợ kiểu {type(value)}")


def _args(**kwargs) -> str:
    parts = [f"{k}:{gql(v)}" for k, v in kwargs.items() if v is not None]
    return f"({','.join(parts)})" if parts else ""


def _num(v, cast=float, default=0):
    try:
        return cast(float(v))
    except (TypeError, ValueError):
        return default


_REPORT_FIELDS = (
    "nodes{conversionId purchaseTime utmContent "
    "orders{orderId orderStatus items{itemId itemName actualAmount itemTotalCommission}}}"
    " pageInfo{hasNextPage scrollId}"
)


class ShopeeOpenApiClient:
    def __init__(
        self,
        app_id: str,
        secret: str,
        http: httpx.Client | None = None,
        clock: Callable[[], float] = time.time,
    ) -> None:
        self.app_id = app_id
        self.secret = secret
        self.http = http or httpx.Client(timeout=30)
        self.clock = clock

    def _query(self, query: str) -> dict:
        payload = json.dumps({"query": query}, separators=(",", ":"), ensure_ascii=False)
        try:
            res = self.http.post(
                SHOPEE_GRAPHQL_URL,
                content=payload.encode("utf-8"),
                headers={
                    "Content-Type": "application/json",
                    "Authorization": auth_header(
                        self.app_id, self.secret, payload, int(self.clock())
                    ),
                },
            )
        except httpx.TimeoutException as e:
            raise ShopeeApiError(f"Shopee không phản hồi: {e}", kind="timeout") from e
        except httpx.ConnectError as e:
            kind = "ssl" if "CERTIFICATE_VERIFY_FAILED" in str(e) else "network"
            raise ShopeeApiError(f"Không kết nối được Shopee: {e}", kind=kind) from e
        except httpx.HTTPError as e:
            raise ShopeeApiError(f"Không kết nối được Shopee: {e}", kind="network") from e
        if res.status_code >= 400:
            raise ShopeeApiError(
                f"Shopee trả lỗi HTTP {res.status_code}", kind="http", status=res.status_code
            )
        body = res.json()
        if body.get("errors"):
            msg = "; ".join(str(e.get("message", e)) for e in body["errors"])
            raise ShopeeApiError(f"Shopee báo lỗi: {msg}")
        return body.get("data") or {}

    # ---- Sản phẩm ----
    def search_offers(
        self,
        keyword: str | None = None,
        sort_type: int | None = None,
        list_type: int | None = None,
        category_id: int | None = None,
        page: int = 1,
        limit: int = 20,
    ) -> OfferPage:
        args = _args(
            keyword=keyword or None,
            sortType=sort_type,
            listType=list_type,
            productCatId=category_id,
            page=int(page),
            limit=int(limit),
        )
        q = (
            f"{{productOfferV2{args}{{nodes{{itemId productName price commissionRate commission "
            "sales ratingStar imageUrl offerLink productLink shopName priceDiscountRate}"
            " pageInfo{page hasNextPage}}}"
        )
        data = self._query(q)["productOfferV2"]
        items = [
            ProductOffer(
                item_id=str(n["itemId"]),
                name=n["productName"],
                price=_num(n.get("price"), int),
                commission_rate=_num(n.get("commissionRate")),
                commission=_num(n.get("commission"), int),
                sales=_num(n.get("sales"), int),
                rating=_num(n.get("ratingStar")),
                image_url=n.get("imageUrl", ""),
                offer_link=n.get("offerLink", ""),
                product_link=n.get("productLink", ""),
                shop_name=n.get("shopName", ""),
                discount_rate=_num(n.get("priceDiscountRate"), int),
            )
            for n in data.get("nodes", [])
        ]
        info = data.get("pageInfo") or {}
        return OfferPage(
            items=items, page=info.get("page") or page, has_next=bool(info.get("hasNextPage"))
        )

    def check(self) -> OfferPage:
        """Gọi thử 1 sản phẩm để kiểm tra App ID / Secret."""
        return self.search_offers(limit=1)

    # ---- Link affiliate ----
    def generate_short_link(self, origin_url: str, sub_ids: list[str]) -> tuple[str, str]:
        if len(sub_ids) > 5:
            raise ValueError("Tối đa 5 Sub ID")
        inp = {"originUrl": origin_url, "subIds": sub_ids}
        data = self._query(f"mutation{{generateShortLink(input:{gql(inp)}){{shortLink longLink}}}}")
        node = data["generateShortLink"]
        return node["shortLink"], node.get("longLink", "")

    # ---- Báo cáo (scrollId chỉ sống 30 giây → lấy các trang liên tục) ----
    def _iter_report(self, name: str, base_args: dict, limit: int) -> Iterator[dict]:
        scroll_id: str | None = None
        while True:
            args = _args(**base_args, limit=limit, scrollId=scroll_id)
            data = self._query(f"{{{name}{args}{{{_REPORT_FIELDS}}}}}")[name]
            yield from data.get("nodes", [])
            info = data.get("pageInfo") or {}
            scroll_id = info.get("scrollId")
            if not info.get("hasNextPage") or not scroll_id:
                return

    def iter_conversion_report(
        self, purchase_start: int, purchase_end: int, limit: int = 100
    ) -> Iterator[dict]:
        args = {"purchaseTimeStart": purchase_start, "purchaseTimeEnd": purchase_end}
        return self._iter_report("conversionReport", args, limit)

    def iter_validated_report(self, validation_id: int, limit: int = 100) -> Iterator[dict]:
        return self._iter_report("validatedReport", {"validationId": validation_id}, limit)
