"""Tạo ảnh AI (Gemini) + gói Xuất cho TikTok."""

import io
from types import SimpleNamespace

from PIL import Image

from reelaff.ai.images import IMAGE_VND, blocked_word, build_prompt
from reelaff.api.tiktok import page_tag, tiktok_caption
from tests.test_queue import _new_free


def _png() -> bytes:
    buf = io.BytesIO()
    Image.new("RGB", (90, 160), "#FAD85D").save(buf, "PNG")
    return buf.getvalue()


class FakeModels:
    def __init__(self, fail: Exception | None = None):
        self.fail = fail
        self.calls: list[dict] = []

    def generate_content(self, model, contents, config):
        self.calls.append({"model": model, "contents": contents, "config": config})
        if self.fail:
            raise self.fail
        part = SimpleNamespace(inline_data=SimpleNamespace(data=_png(), mime_type="image/png"))
        return SimpleNamespace(candidates=[SimpleNamespace(content=SimpleNamespace(parts=[part]))])


class GeminiErr(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code
        self.message = message


def _gemini(gemini_box, settings, fail=None) -> FakeModels:
    models = FakeModels(fail)
    gemini_box["llm"] = SimpleNamespace(client=SimpleNamespace(models=models), provider="gemini")
    settings.gemini_api_key = "test-gemini-key-123"
    return models


def test_style_guard_blocks_products_brands_people():
    assert blocked_word("bãi biển lúc hoàng hôn, có cây dừa") is None
    assert blocked_word("hộp sản phẩm nồi chiên") == "san pham"
    assert blocked_word("logo Shopee to giữa hình") in ("logo", "shopee")
    assert blocked_word("chân dung ca sĩ nổi tiếng") in ("chan dung", "ca si")
    p = build_prompt("background", "phòng bếp buổi sáng", "#FAD85D", "#7CC6FE")
    assert "9:16" in p and "no text" in p and "#FAD85D" in p and "phòng bếp buổi sáng" in p


def test_generate_background_saves_asset_and_charges_ledger(auth_client, gemini_box, settings):
    models = _gemini(gemini_box, settings)
    r = auth_client.post(
        "/api/images/generate", json={"kind": "background", "description": "bãi biển hoàng hôn"}
    )
    assert r.status_code == 200, r.text
    a = r.json()["asset"]
    assert a["width"] == 90 and a["height"] == 160
    assert r.json()["vnd"] == IMAGE_VND
    assert models.calls[0]["config"].image_config.aspect_ratio == "9:16"
    assert models.calls[0]["config"].response_modalities == ["IMAGE"]
    img = auth_client.get(a["url"])
    assert img.status_code == 200 and img.content[:4] == b"\x89PNG"
    assets = auth_client.get("/api/assets?kind=stock").json()["items"]
    assert assets[0]["subtitle"] == "Ảnh AI · Gemini"
    usage = auth_client.get("/api/ai/usage").json()
    assert usage["spent_vnd"] >= IMAGE_VND


def test_blocked_description_never_calls_gemini(auth_client, gemini_box, settings):
    models = _gemini(gemini_box, settings)
    r = auth_client.post(
        "/api/images/generate", json={"kind": "cover", "description": "ảnh sản phẩm son môi"}
    )
    assert r.status_code == 422 and "ảnh thật" in r.json()["detail"]
    assert models.calls == []


def test_billing_refusal_is_explained_and_free(auth_client, gemini_box, settings):
    _gemini(
        gemini_box,
        settings,
        GeminiErr(429, "Quota exceeded for metric generate_content_free_tier_requests, limit: 0"),
    )
    r = auth_client.post(
        "/api/images/generate", json={"kind": "character", "description": "chú mèo đầu bếp"}
    )
    assert r.status_code == 402
    assert "thanh toán" in r.json()["detail"]
    assert auth_client.get("/api/ai/usage").json()["spent_vnd"] == 0


def test_hard_budget_stops_image(auth_client, gemini_box, settings):
    models = _gemini(gemini_box, settings)
    auth_client.put(
        "/api/ai/budget", json={"monthly_vnd": 1000, "warn_percent": 80, "hard_stop": True}
    )
    r = auth_client.post(
        "/api/images/generate", json={"kind": "background", "description": "rừng thông mùa đông"}
    )
    assert r.status_code == 402 and "ngân sách" in r.json()["detail"]
    assert models.calls == []


def test_tiktok_caption_helpers():
    text, tags = tiktok_caption(
        "Mẹo hay nè 👇 https://s.shopee.vn/abc\n\n#meo #Meo #bep",
        ["#VetBietHet", "#reviewsanpham", "#a", "#b"],
    )
    assert "http" not in text
    assert tags == ["#meo", "#bep", "#VetBietHet", "#reviewsanpham", "#a"]
    assert text.endswith("#meo #bep #VetBietHet #reviewsanpham #a")
    assert page_tag("Vẹt Biết Hết") == "#VetBietHet"


def test_tiktok_pack(auth_client):
    vid = _new_free(auth_client)
    r = auth_client.get(f"/api/videos/{vid}/tiktok")
    assert r.status_code == 200, r.text
    p = r.json()
    assert p["download_url"] == f"/api/videos/{vid}/download"
    assert p["file_name"].endswith("-tiktok.mp4")
    assert p["ai_label"] is True and p["affiliate"] is False
    assert any("Nội dung do AI tạo" in s for s in p["checklist"])
    assert "không tự đăng" in p["note"]
    assert len(p["hashtags"]) <= 5
