"""Thư viện tài nguyên chung: gom mọi loại, nhãn, yêu thích, tìm, dùng lại."""

from sqlmodel import Session

from reelaff.models import Scene, StockAsset, Video
from tests.test_editor import MP3
from tests.test_storyboard import create, drain, product_id  # noqa: F401 — fixture


def lib(client, **params):
    return client.get("/api/assets", params=params).json()


def test_collects_all_kinds_and_filters(auth_client, product_id):  # noqa: F811
    vid = create(auth_client, product_id)["video"]["id"]
    uid = auth_client.get("/api/auth/me").json()["id"]
    with Session(auth_client.app.state.engine) as s:
        s.add(
            StockAsset(
                user_id=uid,
                provider="pexels",
                external_id="9",
                kind="video",
                file_name="pexels-9.mp4",
                author="Lan",
                query="bãi biển",
            )
        )
        s.commit()
    data = lib(auth_client)
    c = data["counts"]
    assert c["video"] == 1 and c["product_image"] == 1 and c["stock"] == 1
    assert c["character"] == 2  # Vẹt + Mây mặc định
    assert lib(auth_client, kind="stock")["items"][0]["subtitle"] == "Lan / Pexels"
    assert lib(auth_client, q="bai bien")["total"] == 1  # tìm không dấu
    v = next(i for i in data["items"] if i["kind"] == "video")
    assert v["ref"] == str(vid) and v["link"] == f"/videos/{vid}"


def test_tags_favorites_and_validation(auth_client, product_id):  # noqa: F811
    create(auth_client, product_id)
    img = lib(auth_client, kind="product_image")["items"][0]
    r = auth_client.put(
        f"/api/assets/product_image/{img['ref']}",
        json={"tags": ["#Mùa hè", "mùa hè", "bình nước"], "favorite": True},
    )
    assert r.status_code == 200 and r.json()["tags"] == ["Mùa hè", "bình nước"]
    data = lib(auth_client)
    assert data["items"][0]["ref"] == img["ref"]  # yêu thích lên đầu
    assert {"tag": "Mùa hè", "count": 1} in data["tags"]
    assert lib(auth_client, favorite=True)["total"] == 1
    assert lib(auth_client, tag="bình nước")["total"] == 1
    bad = auth_client.put(f"/api/assets/product_image/{img['ref']}", json={"tags": ["<script>"]})
    assert bad.status_code == 422
    assert auth_client.put("/api/assets/video/9999", json={"tags": []}).status_code == 404


def test_reuse_stock_and_music(auth_client, product_id, renderer):  # noqa: F811
    a = create(auth_client, product_id)["video"]["id"]
    b = create(auth_client, product_id)["video"]["id"]
    drain(auth_client)
    uid = auth_client.get("/api/auth/me").json()["id"]
    with Session(auth_client.app.state.engine) as s:
        asset = StockAsset(
            user_id=uid, provider="pixabay", external_id="1", kind="image", file_name="px-1.jpg"
        )
        s.add(asset)
        s.commit()
        asset_id = asset.id
        scene_id = (
            s.exec(__import__("sqlmodel").select(Scene).where(Scene.video_id == b)).first().id
        )
    r = auth_client.post(f"/api/assets/stock/{asset_id}/use", json={"scene_id": scene_id})
    assert r.status_code == 200, r.text
    with Session(auth_client.app.state.engine) as s:
        assert s.get(Scene, scene_id).background_id == asset_id
    assert lib(auth_client, kind="stock")["items"][0]["use_count"] == 1
    up = auth_client.post(f"/api/videos/{a}/music", files={"file": ("nhac.mp3", MP3, "audio/mpeg")})
    assert up.status_code == 200
    r = auth_client.post(f"/api/assets/music/{a}/use", json={"video_id": b})
    assert r.status_code == 200, r.text
    with Session(auth_client.app.state.engine) as s:
        vb = s.get(Video, b)
        assert vb.music_name == "nhac.mp3"
    music_url = auth_client.get(f"/api/videos/{b}/storyboard").json()["video"]["music_url"]
    assert auth_client.get(music_url).content == MP3
    assert auth_client.post(f"/api/assets/music/{a}/use", json={"video_id": a}).status_code == 422


def test_other_user_cannot_touch_assets(client, auth_client, product_id):  # noqa: F811
    vid = create(auth_client, product_id)["video"]["id"]
    client.post("/api/auth/logout")
    client.post(
        "/api/auth/register",
        json={"email": "khac2@example.com", "name": "Khác", "password": "Mat-khau-dai-2026"},
    )
    assert lib(client)["counts"]["video"] == 0
    assert client.put(f"/api/assets/video/{vid}", json={"favorite": True}).status_code == 404
