import json

from tests.conftest import connect_shopee
from tests.test_integrations import OFFER, OFFERS_OK


def test_offers_require_connection(auth_client):
    res = auth_client.get("/api/shopee/offers", params={"keyword": "bình"})
    assert res.status_code == 409
    assert res.json()["detail"]["code"] == "shopee_not_connected"


def test_search_offers_maps_fields_and_escapes(auth_client, upstream):
    connect_shopee(auth_client)
    upstream.queue("productOfferV2", OFFERS_OK)
    res = auth_client.get(
        "/api/shopee/offers", params={"keyword": 'bình "giữ nhiệt"', "sort": "sales", "top": True}
    )
    assert res.status_code == 200, res.text
    item = res.json()["items"][0]
    assert item["price"] == 159000 and item["commission_rate"] == 0.1
    assert item["commission"] == 15900 and item["rating"] == 4.8 and item["saved"] is False
    q = upstream.shopee_queries()[-1]
    assert 'keyword:"bình \\"giữ nhiệt\\""' in q and "sortType:2" in q and "listType:2" in q


def test_shopee_error_becomes_502(auth_client, upstream):
    connect_shopee(auth_client)
    res = auth_client.get("/api/shopee/offers")
    detail = res.json()["detail"]
    assert res.status_code == 502 and detail["code"] == "shopee_invalid_credentials"
    assert detail["message"].startswith("Sai App ID hoặc Secret. ")
    assert "Invalid Signature" in detail["raw"]


def _save(client):
    body = {
        "item_id": "111",
        "name": OFFER["productName"],
        "price": 159000,
        "commission_rate": 0.1,
        "commission": 15900,
        "sales": 1200,
        "rating": 4.8,
        "shop_name": "Shop A",
        "image_url": OFFER["imageUrl"],
        "product_link": OFFER["productLink"],
        "offer_link": OFFER["offerLink"],
    }
    res = client.post("/api/products", json=body)
    assert res.status_code == 201, res.text
    return res.json()


def test_save_product_is_idempotent(auth_client):
    a, b = _save(auth_client), _save(auth_client)
    assert a["id"] == b["id"]
    assert len(auth_client.get("/api/products").json()) == 1


def test_short_link_uses_five_sub_id_convention(auth_client, upstream):
    connect_shopee(auth_client)
    p = _save(auth_client)
    upstream.queue(
        "generateShortLink",
        {"data": {"generateShortLink": {"shortLink": "https://s.shopee.vn/abc", "longLink": "x"}}},
    )
    res = auth_client.post(
        f"/api/products/{p['id']}/short-link",
        json={"reel": "r12", "template": "ReviewNhanh", "hook": "h2", "voice": "Hải Đăng"},
    )
    assert res.status_code == 200, res.text
    assert res.json()["aff_link"] == "https://s.shopee.vn/abc"
    assert res.json()["sub_id"] == "fbreel-r12-reviewnhanh-h2-haidang"
    q = upstream.shopee_queries()[-1]
    assert q.startswith("mutation")
    assert 'subIds:["fbreel","r12","reviewnhanh","h2","haidang"]' in q
    assert 'originUrl:"https://shopee.vn/product/1/111"' in q


def _report_page(conv_id, status, commission, has_next, scroll):
    return {
        "data": {
            "conversionReport": {
                "nodes": [
                    {
                        "conversionId": conv_id,
                        "purchaseTime": 1797000000,
                        "utmContent": "fbreel-r1-reviewnhanh-h1-haidang",
                        "orders": [
                            {
                                "orderId": f"o{conv_id}",
                                "orderStatus": status,
                                "items": [
                                    {
                                        "itemId": 111,
                                        "itemName": "Bình",
                                        "actualAmount": "159000",
                                        "itemTotalCommission": str(commission),
                                    },
                                ],
                            }
                        ],
                    }
                ],
                "pageInfo": {"hasNextPage": has_next, "scrollId": scroll},
            }
        }
    }


def test_report_sync_follows_scroll_and_splits_tiers(auth_client, upstream):
    connect_shopee(auth_client)
    upstream.queue(
        "conversionReport",
        _report_page(1, "COMPLETED", 15900, True, "s1"),
        _report_page(2, "CANCELLED", 9000, False, None),
    )
    res = auth_client.post("/api/reports/sync", json={"days": 7})
    assert res.json() == {"conversions": 2, "items": 2}
    queries = [q for q in upstream.shopee_queries() if "conversionReport" in q]
    assert 'scrollId:"s1"' in queries[1] and "scrollId:" not in queries[0]

    # đồng bộ lại không nhân đôi
    upstream.queue("conversionReport", _report_page(1, "COMPLETED", 15900, False, None))
    auth_client.post("/api/reports/sync", json={"days": 7})

    upstream.queue(
        "validatedReport",
        {
            "data": {
                "validatedReport": json.loads(
                    json.dumps(
                        _report_page(1, "COMPLETED", 15000, False, None)["data"]["conversionReport"]
                    )
                )
            }
        },
    )
    auth_client.post("/api/reports/sync-validated", json={"validation_id": 77})

    s = auth_client.get("/api/reports/summary", params={"days": 3650}).json()
    assert s["provisional"]["commission"] == 15900  # đơn huỷ không tính
    assert s["provisional"]["orders"] == 1
    assert s["validated"]["commission"] == 15000
    assert s["by_sub_id"][0]["sub_ids"] == "fbreel-r1-reviewnhanh-h1-haidang"
    assert {r["status"] for r in s["by_status"]} == {"COMPLETED", "CANCELLED"}
