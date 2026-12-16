from sqlmodel import Session, select

from reelaff.models import Integration
from tests.conftest import connect_shopee, register

OFFER = {
    "itemId": 111,
    "productName": "Bình giữ nhiệt 500ml",
    "price": "159000.00",
    "commissionRate": "0.1",
    "commission": "15900",
    "sales": 1200,
    "ratingStar": "4.8",
    "imageUrl": "https://down-vn.img.susercontent.com/file/a",
    "offerLink": "https://s.shopee.vn/offer",
    "productLink": "https://shopee.vn/product/1/111",
    "shopName": "Shop A",
    "priceDiscountRate": 20,
}
OFFERS_OK = {
    "data": {"productOfferV2": {"nodes": [OFFER], "pageInfo": {"page": 1, "hasNextPage": False}}}
}


def test_secret_is_encrypted_and_never_returned(auth_client):
    out = connect_shopee(auth_client, secret="shopee-secret-9876")
    assert out["connected"] and out["source"] == "account"
    assert out["secret_masked"] == "••••9876"
    listing = auth_client.get("/api/integrations").text
    assert "shopee-secret-9876" not in listing
    with Session(auth_client.app.state.engine) as s:
        row = s.exec(select(Integration)).one()
        assert "shopee-secret" not in row.secret_enc


def test_integrations_are_per_user(auth_client):
    connect_shopee(auth_client)
    auth_client.post("/api/auth/logout")
    register(auth_client, email="binh@example.com", name="Bình")
    shopee = next(
        i for i in auth_client.get("/api/integrations").json() if i["provider"] == "shopee"
    )
    assert shopee["connected"] is False


def test_validation_rejects_bad_ids(auth_client):
    res = auth_client.put(
        "/api/integrations/shopee", json={"public_id": "abc", "secret": "12345678"}
    )
    assert res.status_code == 422
    res = auth_client.put("/api/integrations/shopee", json={"public_id": "1", "secret": "ngan"})
    assert res.status_code == 422


def test_shopee_check_success_and_failure(auth_client, upstream):
    connect_shopee(auth_client, app_id="123456", secret="shopee-secret-9876")
    upstream.queue("productOfferV2", OFFERS_OK)
    ok = auth_client.post("/api/integrations/shopee/check").json()
    assert ok["ok"] is True and ok["integration"]["last_status"] == "ok"
    req = upstream.requests[-1]
    assert req.headers["Authorization"].startswith("SHA256 Credential=123456, Timestamp=")
    assert "limit:1" in upstream.shopee_queries()[-1]

    upstream.shopee.clear()  # không còn phản hồi hợp lệ -> giả lập Shopee báo lỗi chữ ký
    bad = auth_client.post("/api/integrations/shopee/check").json()
    assert bad["ok"] is False and "Invalid Signature" in bad["message"]
    assert bad["integration"]["last_status"] == "error"


def test_facebook_check_reads_page_name(auth_client, upstream):
    auth_client.put(
        "/api/integrations/facebook", json={"public_id": "123", "secret": "EAAtoken123"}
    )
    ok = auth_client.post("/api/integrations/facebook/check").json()
    assert ok["ok"] and ok["integration"]["display_name"] == "Review Nhanh"
    req = upstream.requests[-1]
    assert req.url.path.endswith("/123") and req.url.params["fields"] == "id,name"

    upstream.fb_status = 400
    upstream.fb_body = {"error": {"message": "Invalid OAuth access token."}}
    bad = auth_client.post("/api/integrations/facebook/check").json()
    assert bad["ok"] is False and "Invalid OAuth" in bad["message"]


def test_delete_integration(auth_client):
    connect_shopee(auth_client)
    assert auth_client.delete("/api/integrations/shopee").status_code == 204
    shopee = next(
        i for i in auth_client.get("/api/integrations").json() if i["provider"] == "shopee"
    )
    assert shopee["connected"] is False


def test_env_fallback_for_dev(settings, upstream):
    import httpx
    from fastapi.testclient import TestClient

    from reelaff.main import create_app

    settings.shopee_app_id, settings.shopee_secret = "999", "env-secret-1111"
    app = create_app(
        settings, http_factory=lambda: httpx.Client(transport=httpx.MockTransport(upstream.handle))
    )
    with TestClient(app) as c:
        register(c)
        shopee = next(i for i in c.get("/api/integrations").json() if i["provider"] == "shopee")
        assert (
            shopee["connected"]
            and shopee["source"] == "env"
            and shopee["secret_masked"] == "••••1111"
        )
