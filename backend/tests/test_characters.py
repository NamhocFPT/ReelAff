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


def test_new_species_outfits_and_rig_props(auth_client):
    data = chars(auth_client)
    assert {"rabbit", "fox", "chicken", "penguin", "dino", "dolphin"} <= {
        s["id"] for s in data["species"]
    }
    assert {o["id"] for o in data["outfits"]} >= {"none", "apron", "suit", "sport"}
    assert {"crown", "bowtie", "flower"} <= {a["id"] for a in data["accessories"]}
    bad = auth_client.post("/api/characters", json={"name": "A", "outfit": "bikini"})
    assert bad.status_code == 422
    fox = auth_client.post(
        "/api/characters",
        json={"name": "Cáo Cam", "species": "fox", "outfit": "apron", "outfit_color": "#ffffff"},
    ).json()
    assert fox["outfit"] == "apron" and fox["outfit_color"] == "#FFFFFF"
    from reelaff.characters import rig_props
    from reelaff.models import Character

    with Session(auth_client.app.state.engine) as db:
        rig = rig_props(db.get(Character, fox["id"]))
    assert rig["species"] == "fox" and rig["outfit"] == "apron" and rig["outfitColor"] == "#FFFFFF"


def test_generate_character_from_description_rules_and_ai(auth_client):
    from reelaff.characters import draft_from_text

    d = draft_from_text("Một bạn thỏ hồng tinh nghịch tên Bông, đeo kính, mặc tạp dề màu trắng")
    assert d["species"] == "rabbit" and d["name"] == "Bông" and d["color"] == "#FF8FA3"
    assert d["accessory"] == "glasses" and d["outfit"] == "apron" and d["expression"] == "cheeky"
    assert draft_from_text("cún vàng đội mũ lưỡi trai")["accessory"] == "cap"
    assert draft_from_text("thỏ tên Bông mặc hoodie")["name"] == "Bông"
    assert draft_from_text("cáo tên Cam Cam, đội mũ")["name"] == "Cam Cam"
    assert draft_from_text("gà tên là bi")["name"] == "bi"
    assert draft_from_text("chú cún")["species"] == "dog"  # "cú" không khớp nhầm trong "cún"
    r = auth_client.post("/api/characters/generate", json={"description": "khủng long xanh lá"})
    assert r.status_code == 200 and r.json()["source"] == "rules"
    assert r.json()["draft"]["species"] == "dino" and r.json()["draft"]["color"] == "#2BB673"
    assert len(chars(auth_client)["characters"]) == 2  # chỉ bản nháp, chưa lưu

    class FakeLLM:
        provider = "gemini"

        def parse(self, system, prompt, schema, effort="medium"):
            assert "dolphin" in system and "cá heo" in prompt
            return schema(
                name="Heo Biển",
                species="dolphin",
                color="#3a86ff",
                accent="#FAD85D",
                outfit="sport",
                accessory="dragon-wings",  # sai -> lấy theo từ khoá
                voice="Giọng người nổi tiếng",  # không phải preset -> bỏ
                personality="Vui tính, nói nhanh",
            )

    from tests.test_editor_pro import connect_fake_ai

    connect_fake_ai(auth_client, FakeLLM())
    r = auth_client.post(
        "/api/characters/generate", json={"description": "cá heo thể thao đội vương miện"}
    ).json()
    d = r["draft"]
    assert r["source"] == "gemini" and d["name"] == "Heo Biển" and d["color"] == "#3A86FF"
    assert d["accessory"] == "crown" and d["voice"] == "" and d["outfit"] == "sport"


def test_series_guest_rotation(auth_client):
    cs = chars(auth_client)["characters"]
    host, may = cs[0]["id"], cs[1]["id"]
    meo = auth_client.post("/api/characters", json={"name": "Mèo", "species": "cat"}).json()["id"]
    bad = auth_client.post(
        "/api/series", json={"name": "X", "host_id": host, "guest_rotation": [host]}
    )
    assert bad.status_code == 422
    s = auth_client.post(
        "/api/series",
        json={"name": "Hỏi nhanh", "host_id": host, "guest_id": may, "guest_rotation": [may, meo]},
    ).json()
    assert s["guest_rotation"] == [may, meo] and s["next_guest_id"] == may
    script = "Vẹt: Hôm nay nói về uống nước.\nMây: Uống bao nhiêu là đủ?\nVẹt: Khoảng hai lít."
    guests = []
    for _ in range(3):
        res = auth_client.post(
            "/api/videos", json={"topic": "Uống nước", "script": script, "series_id": s["id"]}
        )
        assert res.status_code == 201, res.text
        with Session(auth_client.app.state.engine) as db:
            guests.append(db.get(Video, res.json()["video"]["id"]).guest_id)
    assert guests == [may, meo, may]
