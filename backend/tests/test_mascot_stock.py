"""Linh vật + mẫu cảnh + cảnh nền Pexels/Pixabay (HTTP giả lập, không gọi mạng thật)."""

import json

import httpx
from sqlmodel import Session, select

from reelaff.models import SceneAsset, SceneRole, SceneTemplate, StockAsset
from reelaff.stock.keywords import fallback_keywords, suggest_keywords
from reelaff.stock.providers import PexelsClient, PixabayClient, StockError, _pick_file
from reelaff.storyboard.pipeline import process_next
from reelaff.storyboard.split import (
    SceneDraft,
    assign_templates,
    compare_sides,
    list_items,
    split_by_rules,
)
from tests.test_storyboard import SCRIPT, create, drain, product_id, sb  # noqa: F401

VIDEO_BYTES = b"\x00\x00\x00\x18ftypmp42fake-video"
JPG_BYTES = b"\xff\xd8\xff\xe0fake-jpg"

PEXELS_VIDEO = {
    "id": 777,
    "width": 1080,
    "height": 1920,
    "duration": 9,
    "url": "https://www.pexels.com/video/ice-777/",
    "image": "https://images.pexels.com/videos/777/thumb.jpg",
    "user": {"name": "Lan Anh", "url": "https://www.pexels.com/@lananh"},
    "video_files": [
        {
            "quality": "hd",
            "width": 1080,
            "height": 1920,
            "link": "https://videos.pexels.com/777-hd.mp4",
        },
        {
            "quality": "sd",
            "width": 540,
            "height": 960,
            "link": "https://videos.pexels.com/777-sd.mp4",
        },
        {
            "quality": "uhd",
            "width": 2160,
            "height": 3840,
            "link": "https://videos.pexels.com/777-4k.mp4",
        },
    ],
}
PIXABAY_PHOTO = {
    "id": 55,
    "pageURL": "https://pixabay.com/photos/ice-55/",
    "previewURL": "https://cdn.pixabay.com/photo/55_150.jpg",
    "largeImageURL": "https://pixabay.com/get/55_1280.jpg",
    "imageWidth": 1280,
    "imageHeight": 1920,
    "user": "minh",
    "user_id": 9,
}


def stock_hosts(upstream, pexels_status=200):
    calls = {"files": 0}

    def pexels(req: httpx.Request):
        if req.headers.get("authorization") != "pexels-key-1234" or pexels_status == 401:
            return httpx.Response(401, json={"error": "bad key"})
        path = req.url.path
        if path == "/v1/search":
            return httpx.Response(200, json={"total_results": 8000, "photos": []})
        if path == "/videos/search":
            assert req.url.params["orientation"] == "portrait"
            return httpx.Response(200, json={"videos": [PEXELS_VIDEO]})
        if path == "/videos/videos/777":
            return httpx.Response(200, json=PEXELS_VIDEO)
        return httpx.Response(404)

    def pixabay(req: httpx.Request):
        if req.url.path == "/get/55_1280.jpg":  # CDN tải file không cần key
            calls["files"] += 1
            return httpx.Response(200, content=JPG_BYTES, headers={"content-type": "image/jpeg"})
        if req.url.params.get("key") != "pixabay-key-1234":
            return httpx.Response(400, text="[ERROR 400] Invalid or missing API key")
        hits = (
            [PIXABAY_PHOTO] if req.url.params.get("q") or req.url.params.get("id") == "55" else []
        )
        return httpx.Response(200, json={"totalHits": 500, "hits": hits})

    def files(req: httpx.Request):
        calls["files"] += 1
        return httpx.Response(200, content=VIDEO_BYTES, headers={"content-type": "video/mp4"})

    upstream.hosts.update(
        {"api.pexels.com": pexels, "pixabay.com": pixabay, "videos.pexels.com": files}
    )
    return calls


def save_key(client, provider, key):
    res = client.put(f"/api/integrations/{provider}", json={"secret": key})
    assert res.status_code == 200, res.text
    return res.json()


# ---------- Mẫu cảnh + tư thế ----------


def test_rule_split_assigns_templates_and_poses():
    drafts = split_by_rules(SCRIPT)
    assert drafts[0].template == SceneTemplate.HOOK and drafts[0].pose.value == "surprised"
    assert drafts[-1].template == SceneTemplate.CTA and drafts[-1].pose.value == "point_down"
    assert all(d.template and d.pose for d in drafts)


def test_middle_templates_by_content():
    def d(text, role=SceneRole.PRODUCT, asset=SceneAsset.PRODUCT):
        return SceneDraft(role, text, "", "", asset)

    out = assign_templates(
        [
            d("Đá còn sau một ngày?"),
            d("Mang nước đi làm, tới nơi đã nóng hết.", SceneRole.PROBLEM),
            d("Trước thì nước nóng sau hai giờ, giờ vẫn còn đá buổi tối."),
            d("Gọn nhẹ, nắp khoá chặt, dễ rửa."),
            d("Bình này hai lớp thép giữ lạnh rất lâu."),
            d("Link ở bình luận đầu tiên nhé!"),
        ]
    )
    assert [o.template.value for o in out] == [
        "hook",
        "van_de",
        "so_sanh",
        "diem_noi_bat",
        "san_pham",
        "cta",
    ]
    assert out[1].asset == SceneAsset.ICON and out[1].icon  # Vấn đề luôn có biểu tượng
    assert len(out[2].bullets) == 2 and len(out[3].bullets) == 3
    assert out[3].bullets == ("Gọn nhẹ", "Nắp khoá chặt", "Dễ rửa")  # viết hoa chữ đầu
    assert out[4].bullets == ()


def test_list_and_compare_helpers():
    assert list_items("Gọn, nắp khoá chặt, rửa dễ.") == ["Gọn", "nắp khoá chặt", "rửa dễ"]
    assert list_items("Bình này rất tốt, mình dùng cả tuần rồi.") == []
    sides = compare_sides("Trước thì nước nóng, giờ vẫn còn đá")
    assert sides == ["nước nóng", "vẫn còn đá"]


def test_scene_edit_template_pose_bullets_keeps_voice(auth_client, product_id, renderer):  # noqa: F811
    vid = create(auth_client, product_id)["video"]["id"]
    data = sb(auth_client, vid)
    assert data["scenes"][0]["template"] == "hook" and data["scenes"][0]["pose_is_default"]
    auth_client.post(f"/api/videos/{vid}/approve-all")
    auth_client.post(f"/api/videos/{vid}/generate")
    before = sb(drain(auth_client), vid)["scenes"][1]
    tts_runs = before["attempts"]
    res = auth_client.patch(
        f"/api/scenes/{before['id']}",
        json={"template": "diem_noi_bat", "pose": "wave", "bullets": ["Gọn", "Nhẹ", "Bền"]},
    )
    assert res.status_code == 200, res.text
    edited = next(s for s in res.json()["scenes"] if s["id"] == before["id"])
    # Chỉ đổi phần hình: giữ giọng đọc, bỏ ảnh xem trước, cần duyệt lại
    assert edited["status"] == "draft" and not edited["approved"]
    assert edited["audio_url"] == before["audio_url"] and edited["preview_url"] is None
    assert edited["bullets"] == ["Gọn", "Nhẹ", "Bền"] and edited["pose"] == "wave"
    auth_client.patch(f"/api/scenes/{before['id']}", json={"approved": True})
    renderer.stills.clear()
    auth_client.post(f"/api/scenes/{before['id']}/retry")  # không phải lỗi -> 409
    auth_client.post(f"/api/videos/{vid}/generate")
    after = next(s for s in sb(drain(auth_client), vid)["scenes"] if s["id"] == before["id"])
    assert after["status"] == "done" and after["audio_url"] == before["audio_url"]
    assert after["attempts"] == tts_runs + 1 and after["timing_source"] == before["timing_source"]
    props = renderer.stills[-1]["scenes"][0]
    assert props["template"] == "diem_noi_bat" and props["pose"] == "wave"
    assert props["bullets"] == ["Gọn", "Nhẹ", "Bền"]


def test_scene_bullet_validation(auth_client, product_id):  # noqa: F811
    vid = create(auth_client, product_id)["video"]["id"]
    sid = sb(auth_client, vid)["scenes"][1]["id"]
    too_many = auth_client.patch(f"/api/scenes/{sid}", json={"bullets": ["1", "2", "3", "4"]})
    assert too_many.status_code == 422
    long = auth_client.patch(f"/api/scenes/{sid}", json={"bullets": ["x" * 81]})
    assert long.status_code == 422 and "80 ký tự" in long.text
    bad = auth_client.patch(f"/api/scenes/{sid}", json={"template": "khac"})
    assert bad.status_code == 422
    links = auth_client.patch(f"/api/scenes/{sid}", json={"bullets": ["Mua tại https://x.vn/a"]})
    assert "http" not in json.dumps(links.json()["scenes"][1]["bullets"])


# ---------- Bộ nhận diện ----------


def test_brand_kit_per_user_and_used_in_render(auth_client, product_id, renderer):  # noqa: F811
    from tests.conftest import register

    assert auth_client.get("/api/brand").json() == {
        "mascot_name": "Vẹt",
        "color": "#FAD85D",
        "accent": "#2BB673",
        "show_mascot": True,
        "saved": False,
    }
    bad = auth_client.put(
        "/api/brand", json={"mascot_name": "A", "color": "vàng", "accent": "#000000"}
    )
    assert bad.status_code == 422 and "#RRGGBB" in bad.text
    res = auth_client.put(
        "/api/brand",
        json={
            "mascot_name": " Vẹt Xanh ",
            "color": "#2bb673",
            "accent": "#fad85d",
            "show_mascot": False,
        },
    )
    assert res.json()["mascot_name"] == "Vẹt Xanh" and res.json()["color"] == "#2BB673"
    vid = create(auth_client, product_id)["video"]["id"]
    auth_client.post(f"/api/videos/{vid}/approve-all")
    auth_client.post(f"/api/videos/{vid}/generate")
    drain(auth_client)
    mascot = renderer.stills[-1]["mascot"]
    # Video dùng người dẫn trong thư viện nhân vật (tạo từ Bộ nhận diện) -> thêm thông số rig
    assert mascot == {
        "name": "Vẹt Xanh",
        "color": "#2BB673",
        "accent": "#FAD85D",
        "show": False,
        "species": "parrot",
        "accessory": "none",
        "expression": "happy",
        "outfit": "none",
        "outfitColor": "#3A86FF",
        "hair": "none",
    }
    assert renderer.stills[-1]["price"] == 159000
    auth_client.post("/api/auth/logout")
    register(auth_client, email="binh@example.com", name="Bình")
    assert auth_client.get("/api/brand").json()["mascot_name"] == "Vẹt"


# ---------- Khoá Pexels / Pixabay ----------


def test_stock_keys_checked_masked_encrypted(auth_client, upstream):
    stock_hosts(upstream)
    wrong = auth_client.put("/api/integrations/pexels", json={"secret": "sai-key-0000"}).json()
    assert not wrong["saved"] and wrong["result"]["code"] == "invalid_key"
    assert "pexels.com/api" in wrong["result"]["hint"]
    ok = save_key(auth_client, "pexels", "pexels-key-1234")
    assert ok["saved"] and ok["result"]["status"] == "ok"
    integ = ok["integration"]
    assert integ["connected"] and integ["secret_masked"].endswith("1234")
    assert "pexels-key-1234" not in json.dumps(auth_client.get("/api/integrations").json())
    pix = auth_client.put("/api/integrations/pixabay", json={"secret": "sai-key-0000"}).json()
    assert not pix["saved"] and pix["result"]["code"] == "invalid_key"
    assert save_key(auth_client, "pixabay", "pixabay-key-1234")["saved"]
    providers = {
        p["provider"]: p["connected"] for p in auth_client.get("/api/stock/providers").json()
    }
    assert providers == {"pexels": True, "pixabay": True}
    # Shopee vẫn bắt buộc có App ID
    res = auth_client.put("/api/integrations/shopee", json={"secret": "shopee-secret-9876"})
    assert res.status_code == 422 and "nhập ID" in res.text
    # Bảng điều khiển chỉ nhắc Shopee + Facebook
    assert set(auth_client.get("/api/dashboard").json()["connections"]) == {"shopee", "facebook"}


# ---------- Tìm + chọn cảnh nền ----------


def test_pick_file_prefers_small_hd():
    files = PEXELS_VIDEO["video_files"]
    assert _pick_file(files)["link"].endswith("777-sd.mp4") or _pick_file(files)["width"] <= 1280
    assert _pick_file([]) is None


def test_provider_clients_parse_results():
    def handler(req):
        if req.url.host == "api.pexels.com":
            return httpx.Response(200, json={"videos": [PEXELS_VIDEO]})
        return httpx.Response(200, json={"hits": [PIXABAY_PHOTO]})

    http = httpx.Client(transport=httpx.MockTransport(handler))
    v = PexelsClient("k", http).search("ice", "video")[0]
    assert v.portrait and v.author == "Lan Anh" and v.kind == "video"
    assert "download_url" not in v.public() and v.public()["portrait"]
    p = PixabayClient("k", http).search("ice", "image")[0]
    assert p.author == "minh" and p.download_url.endswith("55_1280.jpg")
    bad = httpx.Client(transport=httpx.MockTransport(lambda r: httpx.Response(429)))
    try:
        PexelsClient("k", bad).search("ice", "video")
        raise AssertionError("phải lỗi")
    except StockError as e:
        assert e.code == "rate_limited"


def test_keyword_suggestions():
    assert fallback_keywords("Bình giữ nhiệt đựng đá", "") == ["thermos bottle", "ice cubes"]
    assert fallback_keywords("hình gì đó", "") == ["lifestyle", "city life", "cozy home"]

    class Boom:
        def suggest(self, *a):
            raise RuntimeError("down")

    class Ok:
        def suggest(self, *a):
            return ["ice cubes", "Shopee logo", "summer"]

    assert suggest_keywords("đá", "", "Bình", Boom())[1] == "rules"
    words, source = suggest_keywords("đá", "", "Bình", None)
    assert source == "rules" and "ice cubes" in words
    assert suggest_keywords("đá", "", "Bình", Ok()) == (
        ["ice cubes", "Shopee logo", "summer"],
        "claude",
    )


def test_claude_keyword_request_shape():
    from reelaff.stock.keywords import ClaudeKeywordSuggester, KeywordsOut
    from tests.test_storyboard import _FakeAnthropic, _FakeParsed

    fake = _FakeAnthropic(
        _FakeParsed(KeywordsOut(keywords=["ice cubes", "shopee banner", "summer"]))
    )
    words = ClaudeKeywordSuggester(client=fake, model="claude-opus-5-5").suggest("đá", "x", "Bình")
    call = fake.calls[0]
    assert call["output_format"] is KeywordsOut and call["fallbacks"] == "default"
    assert words == ["ice cubes", "summer"]


def test_search_pick_cache_credit_and_render(auth_client, upstream, product_id, renderer, pipeline):  # noqa: F811
    calls = stock_hosts(upstream)
    vid = create(auth_client, product_id)["video"]["id"]
    sid = sb(auth_client, vid)["scenes"][1]["id"]
    # Chưa có khoá -> 409 dễ hiểu
    res = auth_client.get("/api/stock/search", params={"provider": "pexels", "q": "ice"})
    assert res.status_code == 409 and "Cài đặt" in res.text
    save_key(auth_client, "pexels", "pexels-key-1234")
    kw = auth_client.get(f"/api/scenes/{sid}/stock-keywords").json()
    assert kw["source"] == "rules" and kw["keywords"]
    found = auth_client.get(
        "/api/stock/search", params={"provider": "pexels", "q": "ice cubes"}
    ).json()
    item = found["items"][0]
    assert item["id"] == "777" and item["portrait"] and "download_url" not in item
    pick = auth_client.post(
        f"/api/scenes/{sid}/background",
        json={"provider": "pexels", "item_id": "777", "kind": "video", "query": "ice cubes"},
    )
    assert pick.status_code == 200, pick.text
    scene = next(s for s in pick.json()["scenes"] if s["id"] == sid)
    bg = scene["background"]
    assert bg["author"] == "Lan Anh" and bg["provider"] == "pexels" and bg["kind"] == "video"
    assert bg["url"].startswith("/api/stock/files/pexels-777-")
    files = list((pipeline.media_root / "stock").glob("pexels-777-*.mp4"))
    assert len(files) == 1 and files[0].read_bytes() == VIDEO_BYTES
    # Chọn lại cùng mục ở cảnh khác -> dùng file đã tải, không tải lần hai
    sid2 = sb(auth_client, vid)["scenes"][2]["id"]
    auth_client.post(
        f"/api/scenes/{sid2}/background",
        json={"provider": "pexels", "item_id": "777", "kind": "video"},
    )
    assert calls["files"] == 1
    with Session(auth_client.app.state.engine) as s:
        assert len(s.exec(select(StockAsset)).all()) == 1
    # Ghi công ở mô tả bài đăng (một lần dù dùng ở 2 cảnh)
    with Session(auth_client.app.state.engine) as s:
        from reelaff.models import Video

        caption = s.get(Video, vid).caption
    assert caption.count("Cảnh nền: Lan Anh / Pexels") == 1
    # File chỉ chủ sở hữu xem được
    assert auth_client.get(bg["url"]).content == VIDEO_BYTES
    assert auth_client.get("/api/stock/files/..%2Fsecret.mp4").status_code == 404
    # Dựng: cảnh nền nhúng data URL
    auth_client.post(f"/api/videos/{vid}/approve-all")
    auth_client.post(f"/api/videos/{vid}/generate")
    drain(auth_client)
    with_bg = [sc for p in renderer.stills for sc in p["scenes"] if sc["background"]]
    assert with_bg and with_bg[0]["background"]["src"].startswith("data:video/mp4;base64,")
    # Bỏ cảnh nền ở cả 2 cảnh -> mất dòng ghi công
    auth_client.delete(f"/api/scenes/{sid}/background")
    data = auth_client.delete(f"/api/scenes/{sid2}/background").json()
    assert all(s["background"] is None for s in data["scenes"])
    with Session(auth_client.app.state.engine) as s:
        from reelaff.models import Video

        assert "Cảnh nền" not in s.get(Video, vid).caption


def test_pick_rejects_foreign_hosts_and_bad_ids(auth_client, upstream, product_id):  # noqa: F811
    stock_hosts(upstream)
    save_key(auth_client, "pexels", "pexels-key-1234")
    vid = create(auth_client, product_id)["video"]["id"]
    sid = sb(auth_client, vid)["scenes"][1]["id"]
    bad_id = auth_client.post(
        f"/api/scenes/{sid}/background",
        json={"provider": "pexels", "item_id": "../777", "kind": "video"},
    )
    assert bad_id.status_code == 422
    evil = {
        **PEXELS_VIDEO,
        "id": 888,
        "video_files": [{"width": 720, "height": 1280, "link": "https://evil.example.com/x.mp4"}],
    }
    old = upstream.hosts["api.pexels.com"]
    upstream.hosts["api.pexels.com"] = lambda r: (
        httpx.Response(200, json=evil) if r.url.path.endswith("/888") else old(r)
    )
    res = auth_client.post(
        f"/api/scenes/{sid}/background",
        json={"provider": "pexels", "item_id": "888", "kind": "video"},
    )
    assert res.status_code == 502 and "evil" not in res.json()["detail"]["message"]


def test_pixabay_image_background(auth_client, upstream, product_id, pipeline):  # noqa: F811
    stock_hosts(upstream)
    save_key(auth_client, "pixabay", "pixabay-key-1234")
    vid = create(auth_client, product_id)["video"]["id"]
    sid = sb(auth_client, vid)["scenes"][0]["id"]
    found = auth_client.get(
        "/api/stock/search", params={"provider": "pixabay", "q": "ice", "kind": "image"}
    ).json()
    assert found["items"][0]["kind"] == "image"
    res = auth_client.post(
        f"/api/scenes/{sid}/background",
        json={"provider": "pixabay", "item_id": "55", "kind": "image"},
    )
    assert res.status_code == 200, res.text
    assert list((pipeline.media_root / "stock").glob("pixabay-55-*.jpg"))


def test_stock_files_owner_only(auth_client, upstream, product_id):  # noqa: F811
    from tests.conftest import register

    stock_hosts(upstream)
    save_key(auth_client, "pexels", "pexels-key-1234")
    vid = create(auth_client, product_id)["video"]["id"]
    sid = sb(auth_client, vid)["scenes"][1]["id"]
    url = auth_client.post(
        f"/api/scenes/{sid}/background",
        json={"provider": "pexels", "item_id": "777", "kind": "video"},
    ).json()["scenes"][1]["background"]["url"]
    auth_client.post("/api/auth/logout")
    register(auth_client, email="binh@example.com", name="Bình")
    assert auth_client.get(url).status_code == 404
    assert auth_client.delete(f"/api/scenes/{sid}/background").status_code == 404


def test_worker_skips_without_session_background(session):
    # background_props an toàn khi không có session / media_root
    from reelaff.models import Scene
    from reelaff.storyboard.pipeline import background_props

    assert background_props(None, Scene(video_id=1, narration="x", background_id=3), None) is None
    assert process_next  # import dùng trong drain


def test_pexels_item_reports_downloaded_file_size_not_original():
    from reelaff.stock.providers import PexelsClient

    item = PexelsClient("k", httpx.Client())._video(
        {
            **PEXELS_VIDEO,
            "width": 2160,
            "height": 3840,
            "video_files": [
                *PEXELS_VIDEO["video_files"],
                {"width": 2160, "height": 3840, "link": "https://videos.pexels.com/777-4k.mp4"},
            ],
        }
    )
    assert min(item.width, item.height) <= 1280
    assert not item.download_url.endswith("4k.mp4")
