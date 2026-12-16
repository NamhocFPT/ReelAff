"""Nguồn sản phẩm: Shopee Affiliate Open API (GraphQL). KHÔNG scrape Shopee.

Chưa có quyền Open API (đăng ký KOC còn thiếu mã số thuế) -> dùng MockProductSource.
Chữ ký (đã đối chiếu với Open API Explorer V2 ngày 2026-12-16, xem docs/SHOPEE_OPEN_API.md):
  Authorization: SHA256 Credential={app_id}, Timestamp={ts}, Signature={sig}
  với sig = sha256(app_id + ts + payload + secret), payload = đúng chuỗi JSON body gửi đi.
"""

import hashlib
import json
import time
from dataclasses import dataclass
from typing import Protocol

import httpx

SHOPEE_GRAPHQL_URL = "https://open-api.affiliate.shopee.vn/graphql"


@dataclass
class ProductOffer:
    item_id: str
    name: str
    price: int
    commission_rate: float
    image_url: str
    offer_link: str


class ProductSource(Protocol):
    def search(self, keyword: str, limit: int = 10) -> list[ProductOffer]: ...


def sign(app_id: str, secret: str, timestamp: int, payload: str) -> str:
    raw = f"{app_id}{timestamp}{payload}{secret}"
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def auth_header(app_id: str, secret: str, payload: str, timestamp: int | None = None) -> str:
    ts = timestamp if timestamp is not None else int(time.time())
    sig = sign(app_id, secret, ts, payload)
    return f"SHA256 Credential={app_id}, Timestamp={ts}, Signature={sig}"


class ShopeeOpenApiClient:
    def __init__(self, app_id: str, secret: str, http: httpx.Client | None = None) -> None:
        self.app_id = app_id
        self.secret = secret
        self.http = http or httpx.Client(timeout=30)

    def _query(self, query: str) -> dict:
        payload = json.dumps({"query": query}, separators=(",", ":"), ensure_ascii=False)
        res = self.http.post(
            SHOPEE_GRAPHQL_URL,
            content=payload.encode("utf-8"),
            headers={
                "Content-Type": "application/json",
                "Authorization": auth_header(self.app_id, self.secret, payload),
            },
        )
        res.raise_for_status()
        return res.json()

    def search(self, keyword: str, limit: int = 10) -> list[ProductOffer]:
        # Tên field đã đối chiếu với Explorer V2. json.dumps để escape keyword an toàn.
        q = (
            f"{{productOfferV2(keyword:{json.dumps(keyword, ensure_ascii=False)}, "
            f"limit:{int(limit)}){{nodes{{"
            "itemId productName price commissionRate imageUrl offerLink}}}}"
        )
        nodes = self._query(q)["data"]["productOfferV2"]["nodes"]
        return [
            ProductOffer(
                item_id=str(n["itemId"]),
                name=n["productName"],
                price=int(float(n["price"])),
                commission_rate=float(n["commissionRate"]),
                image_url=n["imageUrl"],
                offer_link=n["offerLink"],
            )
            for n in nodes
        ]


SAMPLE_OFFERS = [
    ProductOffer(
        "1001",
        "Máy hút bụi cầm tay mini",
        289000,
        0.08,
        "https://placehold.co/600x600?text=May+hut+bui",
        "https://s.shopee.vn/sample1",
    ),
    ProductOffer(
        "1002",
        "Bình giữ nhiệt 500ml",
        159000,
        0.10,
        "https://placehold.co/600x600?text=Binh+giu+nhiet",
        "https://s.shopee.vn/sample2",
    ),
    ProductOffer(
        "1003",
        "Đèn ngủ cảm biến",
        99000,
        0.12,
        "https://placehold.co/600x600?text=Den+ngu",
        "https://s.shopee.vn/sample3",
    ),
]


class MockProductSource:
    def search(self, keyword: str, limit: int = 10) -> list[ProductOffer]:
        k = keyword.lower().strip()
        hits = [o for o in SAMPLE_OFFERS if not k or k in o.name.lower()]
        return hits[:limit]
