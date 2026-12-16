from tests.conftest import PASSWORD, register


def test_register_sets_httponly_cookie_and_me(client):
    res = client.post(
        "/api/auth/register",
        json={"email": "An@Example.com", "name": " An ", "password": PASSWORD},
    )
    assert res.status_code == 201
    cookie = res.headers["set-cookie"]
    assert "reelaff_session=" in cookie and "HttpOnly" in cookie and "SameSite=lax" in cookie
    assert "password" not in res.text
    me = client.get("/api/auth/me").json()
    assert me["email"] == "an@example.com" and me["name"] == "An"


def test_duplicate_email_rejected(client):
    register(client)
    client.cookies.clear()
    res = client.post(
        "/api/auth/register", json={"email": "an@example.com", "name": "B", "password": PASSWORD}
    )
    assert res.status_code == 409
    assert res.json()["detail"] == "Email này đã được đăng ký"


def test_weak_password_and_bad_email_rejected(client):
    weak = client.post(
        "/api/auth/register", json={"email": "a@b.com", "name": "A", "password": "123"}
    )
    assert weak.status_code == 422
    digits = client.post(
        "/api/auth/register", json={"email": "a@b.com", "name": "A", "password": "12345678"}
    )
    assert digits.status_code == 422
    bad = client.post(
        "/api/auth/register", json={"email": "khong-phai-email", "name": "A", "password": PASSWORD}
    )
    assert bad.status_code == 422


def test_login_wrong_password_then_ok(client):
    register(client)
    client.post("/api/auth/logout")
    assert client.get("/api/auth/me").status_code == 401
    wrong = client.post("/api/auth/login", json={"email": "an@example.com", "password": "sai12345"})
    assert wrong.status_code == 401
    assert wrong.json()["detail"] == "Email hoặc mật khẩu không đúng"
    ok = client.post("/api/auth/login", json={"email": "AN@example.com", "password": PASSWORD})
    assert ok.status_code == 200
    assert client.get("/api/auth/me").status_code == 200


def test_login_rate_limited_after_5_failures(client):
    register(client)
    client.post("/api/auth/logout")
    for _ in range(5):
        client.post("/api/auth/login", json={"email": "an@example.com", "password": "sai12345"})
    res = client.post("/api/auth/login", json={"email": "an@example.com", "password": PASSWORD})
    assert res.status_code == 429


def test_logout_revokes_session(client):
    register(client)
    token = client.cookies.get("reelaff_session")
    client.post("/api/auth/logout")
    client.cookies.set("reelaff_session", token)
    assert client.get("/api/auth/me").status_code == 401


def test_protected_routes_require_login(client):
    for method, path in [
        ("get", "/api/dashboard"),
        ("get", "/api/products"),
        ("get", "/api/videos"),
        ("get", "/api/integrations"),
        ("get", "/api/shopee/offers"),
        ("get", "/api/reports/summary"),
    ]:
        assert getattr(client, method)(path).status_code == 401, path


def test_profile_and_change_password(auth_client):
    res = auth_client.patch("/api/account/profile", json={"name": "An Nguyễn"})
    assert res.json()["name"] == "An Nguyễn"
    bad = auth_client.post(
        "/api/account/password", json={"current_password": "sai12345", "new_password": "moi12345"}
    )
    assert bad.status_code == 400
    ok = auth_client.post(
        "/api/account/password", json={"current_password": PASSWORD, "new_password": "moi12345"}
    )
    assert ok.status_code == 204
    assert auth_client.get("/api/auth/me").status_code == 200  # phiên hiện tại vẫn còn
    auth_client.post("/api/auth/logout")
    assert (
        auth_client.post(
            "/api/auth/login", json={"email": "an@example.com", "password": "moi12345"}
        ).status_code
        == 200
    )


def test_registration_can_be_disabled(settings, upstream):
    from fastapi.testclient import TestClient

    from reelaff.main import create_app

    settings.allow_registration = False
    with TestClient(create_app(settings)) as c:
        res = c.post(
            "/api/auth/register", json={"email": "a@b.com", "name": "A", "password": PASSWORD}
        )
        assert res.status_code == 403


def test_stale_cookie_gets_cleared(client):
    client.cookies.set("reelaff_session", "phien-cu-khong-con")
    res = client.get("/api/auth/me")
    assert res.status_code == 401 and res.json()["detail"] == "Phiên đăng nhập đã hết hạn"
    assert (
        "reelaff_session=;" in res.headers["set-cookie"]
        and "Max-Age=0" in res.headers["set-cookie"]
    )
