"""Thư viện nhân vật, chuỗi video, chọn nhà cung cấp AI."""

from sqlmodel import Session

from reelaff.models import Video
from tests.test_storyboard import SCRIPT, drain, product_id  # noqa: F401 — fixture


def chars(client):
    return client.get("/api/characters").json()


def test_default_characters_migrated_from_brand_kit(auth_client):
    data = chars(auth_client)
    names = [(c["name"], c["species"], c["is_host"]) for c in data["characters"]]
    assert names == [("Vẹt", "parrot", True), ("Mây", "cloud", False)]
    assert {s["id"] for s in data["species"]} >= {"parrot", "cat", "dog", "owl", "bear", "robot"}
    assert {a["id"] for a in data["accessories"]} >= {"glasses", "hat", "scarf"}
    assert data["voices"]  # chỉ giọng preset


def test_character_crud_validation_host_and_archive(auth_client):
    bad = auth_client.post("/api/characters", json={"name": "Rồng", "species": "dragon"})
    assert bad.status_code == 422
    bad = auth_client.post("/api/characters", json={"name": "Mi", "voice": "Giọng ca sĩ X"})
    assert bad.status_code == 422 and "preset" in bad.text
    res = auth_client.post(
        "/api/characters",
        json={
            "name": " Mèo Mun ",
            "species": "cat",
            "color": "#333333",
            "accent": "#ffcc00",
            "accessory": "glasses",
            "expression": "cheeky",
            "personality": "Lém lỉnh, xem www.abc.vn",
        },
    )
    assert res.status_code == 201, res.text
    cat = res.json()
    assert cat["name"] == "Mèo Mun" and cat["accent"] == "#FFCC00"
    assert "abc.vn" not in cat["personality"]  # không link trong mô tả nhân vật
    vet = chars(auth_client)["characters"][0]
    assert auth_client.delete(f"/api/characters/{vet['id']}").status_code == 409
    hosts = auth_client.post(f"/api/characters/{cat['id']}/host").json()["characters"]
    assert [c["name"] for c in hosts if c["is_host"]] == ["Mèo Mun"]
    left = auth_client.delete(f"/api/characters/{vet['id']}").json()["characters"]
    assert "Vẹt" not in [c["name"] for c in left]


def test_video_uses_host_rig_consistently(auth_client, product_id, renderer):  # noqa: F811
    cat = auth_client.post(
        "/api/characters",
        json={"name": "Cún", "species": "dog", "accessory": "scarf", "voice": ""},
    ).json()
    vids = []
    for _ in range(2):
        res = auth_client.post(
            "/api/videos", json={"product_id": product_id, "script": SCRIPT, "host_id": cat["id"]}
        )
        assert res.status_code == 201, res.text
        vids.append(res.json()["video"]["id"])
    for vid in vids:
        auth_client.post(f"/api/videos/{vid}/approve-all")
        auth_client.post(f"/api/videos/{vid}/generate")
    drain(auth_client)
    rigs = {
        (r["mascot"]["species"], r["mascot"]["accessory"], r["mascot"]["color"])
        for r in renderer.stills
    }
    assert rigs == {("dog", "scarf", "#FAD85D")}  # cùng thông số -> cùng hình ở mọi video


def test_series_episodes_inherit_settings(auth_client):
    cs = chars(auth_client)["characters"]
    bad = auth_client.post(
        "/api/series", json={"name": "X", "host_id": cs[0]["id"], "guest_id": cs[0]["id"]}
    )
    assert bad.status_code == 422
    s = auth_client.post(
        "/api/series",
        json={
            "name": "Vẹt hỏi Mây",
            "host_id": cs[0]["id"],
            "guest_id": cs[1]["id"],
            "setting": "kitchen",
            "intro": "Tập mới đây!",
        },
    ).json()
    assert s["next_episode"] == 1
    script = (
        "Vẹt: Hôm nay nói về ngủ trưa nha.\nMây: Ngủ bao lâu là đủ?\nVẹt: Khoảng hai mươi phút."
    )
    ids = []
    for _ in range(2):
        res = auth_client.post(
            "/api/videos", json={"topic": "Ngủ trưa", "script": script, "series_id": s["id"]}
        )
        assert res.status_code == 201, res.text
        ids.append(res.json()["video"]["id"])
    with Session(auth_client.app.state.engine) as db:
        v1, v2 = db.get(Video, ids[0]), db.get(Video, ids[1])
        assert (v1.episode, v2.episode) == (1, 2)
        assert v1.title.startswith("Vẹt hỏi Mây · Tập 1")
        assert v1.setting == "kitchen" and v1.use_friend
        assert (v1.host_id, v1.guest_id) == (cs[0]["id"], cs[1]["id"])
    listed = auth_client.get("/api/series").json()
    assert listed[0]["episodes"] == 2 and listed[0]["next_episode"] == 3


class FakeLLM:
    provider = "gemini"
    model = "fake"

    def parse(self, system, prompt, schema, effort="medium"):
        raise AssertionError("không gọi trong test này")


def test_ai_provider_preference(auth_client, gemini_box):
    s = auth_client.get("/api/ai/settings").json()
    assert s["provider"] == "auto" and s["active"] is None
    assert s["active_label"] == "Mẫu có sẵn (chưa dùng AI)"
    gemini_box["llm"] = FakeLLM()
    from reelaff.integrations_check import CheckResult

    auth_client.app.state.ctx.gemini_factory = lambda key: gemini_box["llm"]
    import reelaff.api.integrations as integ

    orig = integ.check_gemini
    integ.check_gemini = lambda llm: CheckResult(True, "ok", "Kết nối Gemini thành công")
    try:
        saved = auth_client.put(
            "/api/integrations/gemini", json={"secret": "AIzaFakeKeyForTests123"}
        ).json()
    finally:
        integ.check_gemini = orig
    assert saved["saved"] and saved["integration"]["secret_masked"].endswith("s123")
    s = auth_client.get("/api/ai/settings").json()
    assert s["active"] == "gemini" and s["connected"] == {"gemini": True, "claude": False}
    # chọn Claude mà chưa có khoá -> vẫn dùng Gemini
    s = auth_client.put("/api/ai/settings", json={"provider": "claude"}).json()
    assert s["provider"] == "claude" and s["active"] == "gemini"
    assert auth_client.put("/api/ai/settings", json={"provider": "gpt"}).status_code == 422
