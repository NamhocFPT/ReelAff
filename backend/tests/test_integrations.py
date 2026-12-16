import httpx
import pytest
from sqlmodel import Session, select

from reelaff.integrations_check import explain_facebook, explain_shopee
from reelaff.models import Integration
from reelaff.products.shopee import ShopeeApiError
from reelaff.publishing.facebook import FacebookApiError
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
SHOPEE = {"public_id": "123456", "secret": "shopee-secret-9876"}
FB = {"public_id": "123456", "secret": "EAAtoken123"}


def _shopee(client):
    return next(i for i in client.get("/api/integrations").json() if i["provider"] == "shopee")


def test_save_verifies_first_and_stores_result(auth_client, upstream):
    upstream.queue("productOfferV2", OFFERS_OK)
    res = auth_client.put("/api/integrations/shopee", json=SHOPEE).json()
    assert res["saved"] is True
    r = res["result"]
    assert r["ok"] and r["status"] == "ok" and r["message"] == "Kết nối Shopee Affiliate thành công"
    assert {"label": "Sản phẩm lấy thử", "value": "Bình giữ nhiệt 500ml"} in r["details"]
    assert r["latency_ms"] >= 0
    # Kết quả được lưu, tải lại trang vẫn thấy
    last = _shopee(auth_client)["last_check"]
    assert last["status"] == "ok" and last["checked_at"]


def test_save_with_wrong_key_is_not_saved_and_explained(auth_client, upstream):
    upstream.queue("productOfferV2", {"errors": [{"message": "Invalid Signature"}]})
    res = auth_client.put("/api/integrations/shopee", json=SHOPEE).json()
    assert res["saved"] is False
    r = res["result"]
    assert r["status"] == "error" and r["code"] == "invalid_credentials"
    assert r["message"] == "Sai App ID hoặc Secret"
    assert "affiliate.shopee.vn" in r["hint"]
    assert r["raw_error"] == "Shopee báo lỗi: Invalid Signature"
    assert _shopee(auth_client)["connected"] is False
    # Người dùng chọn vẫn lưu
    forced = auth_client.put("/api/integrations/shopee", json={**SHOPEE, "force": True}).json()
    assert forced["saved"] and forced["integration"]["last_check"]["code"] == "invalid_credentials"


def test_test_endpoint_never_saves(auth_client, upstream):
    upstream.queue("productOfferV2", OFFERS_OK)
    r = auth_client.post("/api/integrations/shopee/test", json=SHOPEE).json()
    assert r["ok"] is True
    assert _shopee(auth_client)["connected"] is False


def test_secret_is_encrypted_and_never_returned(auth_client):
    out = connect_shopee(auth_client, secret="shopee-secret-9876")
    assert out["connected"] and out["source"] == "account"
    assert out["secret_masked"] == "••••9876"
    assert "shopee-secret-9876" not in auth_client.get("/api/integrations").text
    with Session(auth_client.app.state.engine) as s:
        assert "shopee-secret" not in s.exec(select(Integration)).one().secret_enc


def test_integrations_are_per_user(auth_client):
    connect_shopee(auth_client)
    auth_client.post("/api/auth/logout")
    register(auth_client, email="binh@example.com", name="Bình")
    assert _shopee(auth_client)["connected"] is False


@pytest.mark.parametrize(
    "body,msg",
    [
        ({"public_id": "abc", "secret": "12345678"}, "chỉ gồm chữ số"),
        ({"public_id": "123", "secret": "ngan"}, "quá ngắn"),
        ({"public_id": "123", "secret": "co khoang trang"}, "khoảng trắng"),
    ],
)
def test_validation_messages(auth_client, body, msg):
    res = auth_client.put("/api/integrations/shopee", json=body)
    assert res.status_code == 422 and msg in res.text


def test_spaces_around_values_are_trimmed(auth_client, upstream):
    upstream.queue("productOfferV2", OFFERS_OK)
    res = auth_client.put(
        "/api/integrations/shopee", json={"public_id": " 123456 ", "secret": " abcdefgh1234\n"}
    ).json()
    assert res["saved"] and res["integration"]["public_id"] == "123456"
    assert res["integration"]["secret_masked"] == "••••1234"


def test_recheck_persists_status(auth_client, upstream):
    connect_shopee(auth_client)
    upstream.queue("productOfferV2", OFFERS_OK)
    ok = auth_client.post("/api/integrations/shopee/check").json()
    assert ok["result"]["ok"] and ok["integration"]["last_check"]["status"] == "ok"
    req = upstream.requests[-1]
    assert req.headers["Authorization"].startswith("SHA256 Credential=123456, Timestamp=")
    assert "limit:1" in upstream.shopee_queries()[-1]


def test_network_error_is_explained(auth_client, upstream):
    upstream.raise_exc = httpx.ConnectError("boom")
    r = auth_client.post("/api/integrations/shopee/test", json=SHOPEE).json()
    assert r["code"] == "network" and "Internet" in r["hint"]
    upstream.raise_exc = httpx.ConnectError("[SSL: CERTIFICATE_VERIFY_FAILED] certificate")
    r = auth_client.post("/api/integrations/shopee/test", json=SHOPEE).json()
    assert r["code"] == "ssl" and "diệt virus" in r["hint"]
    upstream.raise_exc = httpx.ReadTimeout("slow")
    r = auth_client.post("/api/integrations/facebook/test", json=FB).json()
    assert r["code"] == "timeout"


def test_facebook_ok_with_permissions(auth_client, upstream):
    upstream.fb_debug_status = 200
    upstream.fb_debug_body = {
        "data": {
            "type": "PAGE",
            "expires_at": 0,
            "scopes": ["pages_manage_posts", "pages_read_engagement", "pages_show_list"],
        }
    }
    res = auth_client.put("/api/integrations/facebook", json=FB).json()
    r = res["result"]
    assert (
        res["saved"] and r["status"] == "ok" and r["message"] == "Đã kết nối Fanpage Review Nhanh"
    )
    labels = {d["label"]: d["value"] for d in r["details"]}
    assert labels["Fanpage"] == "Review Nhanh" and labels["Hạn token"] == "Không hết hạn"
    assert res["integration"]["display_name"] == "Review Nhanh"
    page_req = next(q for q in upstream.requests if q.url.path.endswith("/123456"))
    assert page_req.url.params["fields"] == "id,name"


def test_facebook_missing_permission_is_warning(auth_client, upstream):
    upstream.fb_debug_status = 200
    upstream.fb_debug_body = {"data": {"type": "USER", "scopes": ["pages_show_list"]}}
    r = auth_client.post("/api/integrations/facebook/test", json=FB).json()
    assert r["ok"] is True and r["status"] == "warning" and r["code"] == "missing_permission"
    assert "pages_manage_posts" in r["hint"] and "USER" in r["hint"]


def test_facebook_permissions_unreadable_is_still_ok(auth_client, upstream):
    r = auth_client.post("/api/integrations/facebook/test", json=FB).json()
    assert r["status"] == "ok"
    assert {"label": "Quyền", "value": "Không đọc được (bỏ qua bước này)"} in r["details"]


def test_facebook_bad_token(auth_client, upstream):
    upstream.fb_status = 400
    upstream.fb_body = {
        "error": {
            "message": "Error validating access token: Session has expired",
            "code": 190,
            "error_subcode": 463,
        }
    }
    res = auth_client.put("/api/integrations/facebook", json=FB).json()
    assert res["saved"] is False and res["result"]["code"] == "token_expired"
    assert "Graph API Explorer" in res["result"]["hint"]


@pytest.mark.parametrize(
    "err,code",
    [
        (ShopeeApiError("Shopee báo lỗi: Invalid Credential"), "invalid_credentials"),
        (ShopeeApiError("Shopee báo lỗi: request timestamp expired"), "clock_skew"),
        (ShopeeApiError("Shopee trả lỗi HTTP 403", kind="http", status=403), "not_approved"),
        (ShopeeApiError("x", kind="http", status=429), "rate_limited"),
        (ShopeeApiError("x", kind="http", status=502), "server_error"),
        (ShopeeApiError("x", kind="timeout"), "timeout"),
        (ShopeeApiError("x", kind="ssl"), "ssl"),
        (
            ShopeeApiError(
                "Shopee báo lỗi: error [10035]: You currently do not have access to the "
                "Shopee Affiliate Open API Platform."
            ),
            "not_approved",
        ),
        (ShopeeApiError("lạ"), "unknown"),
    ],
)
def test_explain_shopee(err, code):
    assert explain_shopee(err)[0] == code


@pytest.mark.parametrize(
    "err,code",
    [
        (FacebookApiError("Invalid OAuth access token.", code=190), "invalid_token"),
        (
            FacebookApiError("Unsupported get request. Object does not exist", code=100),
            "page_not_found",
        ),
        (
            FacebookApiError("(#200) Requires pages_read_engagement permission", code=200),
            "missing_permission",
        ),
        (FacebookApiError("Application request limit reached", code=4), "rate_limited"),
        (FacebookApiError("x", kind="network"), "network"),
    ],
)
def test_explain_facebook(err, code):
    assert explain_facebook(err)[0] == code


def test_delete_integration(auth_client):
    connect_shopee(auth_client)
    assert auth_client.delete("/api/integrations/shopee").status_code == 204
    assert _shopee(auth_client)["connected"] is False


def test_env_fallback_for_dev(settings, upstream):
    from fastapi.testclient import TestClient

    from reelaff.main import create_app

    settings.shopee_app_id, settings.shopee_secret = "999", "env-secret-1111"
    app = create_app(
        settings, http_factory=lambda: httpx.Client(transport=httpx.MockTransport(upstream.handle))
    )
    with TestClient(app) as c:
        register(c)
        shopee = _shopee(c)
        assert shopee["connected"] and shopee["source"] == "env"
        assert shopee["secret_masked"] == "••••1111"
