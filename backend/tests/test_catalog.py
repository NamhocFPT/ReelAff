import io

import pytest
from sqlmodel import Session

from reelaff.api.storyboard import ascii_slug
from reelaff.models import Product
from reelaff.products.images import ImageError, sniff
from reelaff.storyboard.pipeline import process_next
from tests.conftest import register

PNG = b"\x89PNG\r\n\x1a\n" + b"\x00" * 64
JPG = b"\xff\xd8\xff\xe0" + b"\x00" * 64
WEBP = b"RIFF\x24\x00\x00\x00WEBPVP8 " + b"\x00" * 32
SCRIPT = (
    "Quạt mini này mát thật sự. Pin dùng được cả ngày, sạc bằng cổng USB-C. "
    "Gập gọn bỏ túi, đi đâu cũng mang theo được. Link mình để ở bình luận đầu tiên nhé!"
)


def create_manual(client, **over):
    body = {
        "name": "Quạt mini cầm tay",
        "price": 129000,
        "description": "Gập gọn, pin 8 giờ",
        **over,
    }
    res = client.post("/api/products/manual", json=body)
    assert res.status_code == 201, res.text
    return res.json()


def upload(client, pid, *files):
    return client.post(
        f"/api/products/{pid}/images",
        files=[("files", (name, io.BytesIO(data), "image/png")) for name, data in files],
    )


def test_sniff_by_magic_bytes():
    assert sniff(PNG) == "png" and sniff(JPG) == "jpg" and sniff(WEBP) == "webp"
    with pytest.raises(ImageError):
        sniff(b"GIF89a....")
    with pytest.raises(ImageError):
        sniff(b"<svg xmlns='http://www.w3.org/2000/svg'/>")


def test_ascii_slug():
    assert ascii_slug("Bình giữ nhiệt Đá 500ml!") == "binh-giu-nhiet-da-500ml"
    assert ascii_slug("😀") == "video"


def test_manual_product_crud(auth_client):
    p = create_manual(auth_client, product_link="https://shopee.vn/product/1/2")
    assert (
        p["source"] == "manual" and p["images"] == [] and p["shopee_item_id"].startswith("manual-")
    )
    res = auth_client.patch(
        f"/api/products/{p['id']}", json={"price": 99000, "aff_link": "https://s.shopee.vn/x"}
    )
    assert res.status_code == 200 and res.json()["price"] == 99000
    assert res.json()["aff_link"] == "https://s.shopee.vn/x"
    listed = auth_client.get("/api/products").json()
    assert [x["id"] for x in listed] == [p["id"]] and listed[0][
        "description"
    ] == "Gập gọn, pin 8 giờ"
    assert auth_client.delete(f"/api/products/{p['id']}").status_code == 204
    assert auth_client.get("/api/products").json() == []


def test_manual_product_validation(auth_client):
    assert (
        auth_client.post("/api/products/manual", json={"name": "A", "price": 1}).status_code == 422
    )
    assert (
        auth_client.post("/api/products/manual", json={"name": "Quạt", "price": -1}).status_code
        == 422
    )
    bad = auth_client.post(
        "/api/products/manual", json={"name": "Quạt", "price": 1, "product_link": "javascript:x"}
    )
    assert bad.status_code == 422


def test_shopee_product_cannot_be_edited(auth_client):
    user_id = auth_client.get("/api/auth/me").json()["id"]
    with Session(auth_client.app.state.engine) as s:
        p = Product(user_id=user_id, shopee_item_id="111", name="Bình", price=1)
        s.add(p)
        s.commit()
        pid = p.id
    assert auth_client.patch(f"/api/products/{pid}", json={"price": 2}).status_code == 409
    assert upload(auth_client, pid, ("a.png", PNG)).status_code == 409


def test_upload_validation_and_storage(auth_client, pipeline):
    pid = create_manual(auth_client)["id"]
    res = upload(auth_client, pid, ("a.png", PNG), ("b.jpg", JPG), ("evil.png", b"<?php echo 1;"))
    assert res.status_code == 201
    data = res.json()
    assert len(data["product"]["images"]) == 2 and len(data["errors"]) == 1
    assert "evil.png" in data["errors"][0] and "JPG, PNG hoặc WEBP" in data["errors"][0]
    first = data["product"]["images"][0]
    assert data["product"]["image_url"] == first["url"]  # ảnh đầu làm ảnh đại diện
    assert (pipeline.media_root / "products" / str(pid) / first["name"]).read_bytes() == PNG
    img = auth_client.get(first["url"])
    assert img.status_code == 200 and img.content == PNG
    # Toàn bộ file sai -> 422
    assert upload(auth_client, pid, ("x.gif", b"GIF89a")).status_code == 422


def test_upload_limits(auth_client, monkeypatch):
    import reelaff.products.images as images

    pid = create_manual(auth_client)["id"]
    monkeypatch.setattr(images, "MAX_BYTES", 100)
    res = upload(auth_client, pid, ("big.png", PNG + b"\x00" * 200))
    assert res.status_code == 422 and "quá lớn" in res.json()["detail"]
    monkeypatch.setattr(images, "MAX_BYTES", 5 * 1024 * 1024)
    upload(auth_client, pid, *[(f"{i}.png", PNG) for i in range(10)])
    res = upload(auth_client, pid, ("11.png", PNG))
    assert res.status_code == 422 and "tối đa 10" in res.json()["detail"]


def test_delete_image_and_product_files(auth_client, pipeline):
    pid = create_manual(auth_client)["id"]
    imgs = upload(auth_client, pid, ("a.png", PNG), ("b.webp", WEBP)).json()["product"]["images"]
    res = auth_client.delete(f"/api/products/{pid}/images/{imgs[0]['name']}").json()
    assert [i["name"] for i in res["images"]] == [imgs[1]["name"]]
    assert res["image_url"] == imgs[1]["url"]
    folder = pipeline.media_root / "products" / str(pid)
    assert not (folder / imgs[0]["name"]).exists()
    auth_client.delete(f"/api/products/{pid}")
    assert not folder.exists()


def test_images_only_for_owner(auth_client):
    pid = create_manual(auth_client)["id"]
    url = upload(auth_client, pid, ("a.png", PNG)).json()["product"]["images"][0]["url"]
    auth_client.post("/api/auth/logout")
    register(auth_client, email="binh@example.com", name="Bình")
    assert auth_client.get(url).status_code == 404
    assert auth_client.patch(f"/api/products/{pid}", json={"price": 1}).status_code == 404
    assert upload(auth_client, pid, ("b.png", PNG)).status_code == 404


def drain(client):
    with Session(client.app.state.engine) as s:
        while process_next(s, client.app.state.ctx.pipeline):
            pass


def test_manual_product_video_with_scene_image_and_download(auth_client, renderer):
    pid = create_manual(auth_client)["id"]
    imgs = upload(auth_client, pid, ("a.png", PNG), ("b.jpg", JPG)).json()["product"]["images"]
    sb = auth_client.post("/api/videos", json={"product_id": pid, "script": SCRIPT}).json()
    vid = sb["video"]["id"]
    assert [i["name"] for i in sb["video"]["product_images"]] == [i["name"] for i in imgs]
    product_scene = next(s for s in sb["scenes"] if s["asset"] == "product")
    bad = auth_client.patch(
        f"/api/scenes/{product_scene['id']}", json={"image": "img-000000000000.png"}
    )
    assert bad.status_code == 422
    sb = auth_client.patch(
        f"/api/scenes/{product_scene['id']}", json={"image": imgs[1]["name"]}
    ).json()
    assert (
        next(s for s in sb["scenes"] if s["id"] == product_scene["id"])["image"] == imgs[1]["name"]
    )
    # Không xoá được sản phẩm khi còn video
    assert auth_client.delete(f"/api/products/{pid}").status_code == 409

    auth_client.post(f"/api/videos/{vid}/approve-all")
    auth_client.post(f"/api/videos/{vid}/generate")
    drain(auth_client)
    assert auth_client.get(f"/api/videos/{vid}/download").status_code == 404  # chưa dựng
    auth_client.post(f"/api/videos/{vid}/assemble")
    drain(auth_client)

    props = renderer.renders[-1]
    assert props["productImage"].startswith("data:image/png;base64,")  # ảnh tải lên được nhúng
    chosen = next(sc for sc in props["scenes"] if sc["image"])
    assert chosen["image"].startswith("data:image/jpeg;base64,")

    sb = auth_client.get(f"/api/videos/{vid}/storyboard").json()
    assert sb["video"]["download_url"] == f"/api/videos/{vid}/download"
    res = auth_client.get(sb["video"]["download_url"])
    assert res.status_code == 200 and res.content == b"fake mp4"
    disposition = res.headers["content-disposition"]
    assert disposition.startswith("attachment") and "quat-mini-cam-tay-" in disposition
    listed = auth_client.get("/api/videos").json()
    assert listed[0]["download_url"] and listed[0]["render_url"].endswith(".mp4")

    # Người khác không tải được
    auth_client.post("/api/auth/logout")
    register(auth_client, email="binh@example.com", name="Bình")
    assert auth_client.get(f"/api/videos/{vid}/download").status_code == 404
