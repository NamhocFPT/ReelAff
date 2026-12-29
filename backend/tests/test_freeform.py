"""Video nội dung tự do: không cần sản phẩm (bối cảnh, nhân vật, chủ đề, mẫu cảnh riêng)."""

from pathlib import Path

from sqlalchemy import create_engine, text
from sqlmodel import Session

from reelaff.db import init_db
from reelaff.freeform import FREE_PILLARS, SETTINGS, split_free
from reelaff.ideas.persona import Persona
from reelaff.ideas.topics import fallback_topic_ideas, fallback_topic_scripts, finalize_free
from reelaff.models import Idea, SceneTemplate, Video
from reelaff.storyboard.split import DISCLOSURE
from tests.fakes import FakeTTS
from tests.test_storyboard import (
    drain,
    product_id,  # noqa: F401  (fixture)
    sb,
)

FREE_SCRIPT = (
    "Vẹt biết hết nè!\n"
    "Bạn có biết ngủ trưa bao lâu là vừa không?\n"
    "Mẹo 1: đặt báo thức sau hai mươi phút.\n"
    "Khoảng 20 phút là đủ để tỉnh táo hơn.\n"
    "Hôm qua Vẹt ngủ quá giờ và mệt cả buổi chiều.\n"
    "Theo dõi Vẹt Biết Hết để xem thêm nha!"
)
DIALOGUE = (
    "Vẹt: Vẹt biết hết nè!\n"
    "Mây: Vẹt ơi, sao lá cây màu xanh vậy?\n"
    "Vẹt: Vì trong lá có chất diệp lục.\n"
    "Mây: Hay ghê, mình hiểu rồi!\n"
    "Vẹt: Theo dõi Vẹt Biết Hết để xem thêm nha!"
)


def create_free(client, script=FREE_SCRIPT, **extra):
    body = {"script": script, "topic": "Ngủ trưa", "setting": "living_room", **extra}
    res = client.post("/api/videos", json=body)
    assert res.status_code == 201, res.text
    return res.json()


# ---------- Chia cảnh + mẫu cảnh ----------


def test_split_free_picks_templates_without_product_or_link_cta():
    drafts = split_free(FREE_SCRIPT + "\nLink ở bình luận đầu tiên nha!", "Mây", False, "Vẹt")
    templates = [d.template for d in drafts]
    assert templates[0] == templates[-1] == SceneTemplate.TALK
    assert SceneTemplate.QANDA in templates and SceneTemplate.LIST_TIPS in templates
    assert SceneTemplate.FACT_CARD in templates and SceneTemplate.STORY in templates
    assert not {SceneTemplate.SAN_PHAM, SceneTemplate.CTA} & set(templates)
    assert all("bình luận" not in d.narration for d in drafts)  # không mời xem link
    fact = next(d for d in drafts if d.template == SceneTemplate.FACT_CARD)
    assert fact.bullets == ("20 phút",)


def test_split_free_dialogue_assigns_speakers():
    drafts = split_free(DIALOGUE, "Mây", True)
    assert [d.speaker for d in drafts] == ["mascot", "friend", "mascot", "friend", "mascot"]
    assert drafts[1].template == SceneTemplate.DIALOGUE and drafts[1].narration.startswith("Vẹt ơi")
    # không bật bạn diễn -> mọi câu là vẹt nói, không có cảnh thoại
    assert {d.speaker for d in split_free(DIALOGUE, "Mây", False)} == {"mascot"}


# ---------- Ý tưởng / kịch bản theo chủ đề (mẫu có sẵn) ----------


def test_topic_fallback_ideas_and_scripts_have_check_slots():
    persona = Persona()
    ideas = fallback_topic_ideas("ngủ trưa", list(FREE_PILLARS))
    assert [i.pillar for i in ideas] == list(FREE_PILLARS)
    assert all(set(i.templates) <= {t.value for t in SceneTemplate} for i in ideas)
    qa = next(i for i in ideas if i.pillar == "Hỏi Vẹt đáp")
    variants = fallback_topic_scripts(qa, "ngủ trưa", persona, "Mây")
    assert len(variants) == 2
    for v in variants:
        assert "[KIỂM TRA THÔNG TIN:" in v.script and "Mây:" in v.script
        assert v.lines[-1] == "Theo dõi Vẹt Biết Hết để xem thêm nha!"
        assert "bình luận" not in v.script and "link" not in v.script.lower()
    # câu mở đầu trước, câu quen thuộc của kênh ngay sau (quy chế kịch bản)
    assert finalize_free(["Mua ngay ở link nhé", "Câu thật"], persona) == [
        "Câu thật",
        persona.opening,
        "Theo dõi Vẹt Biết Hết để xem thêm nha!",
    ]


def test_topic_ideas_api_fallback_and_scripts(auth_client):
    opts = auth_client.get("/api/freeform/options").json()
    assert [s["id"] for s in opts["settings"]] == list(SETTINGS)
    assert opts["friend"]["name"] == "Mây" and opts["pillars"] == list(FREE_PILLARS)
    res = auth_client.post("/api/topics/ideas", json={"topic": "Ngủ trưa", "count": 4})
    assert res.status_code == 201, res.text
    data = res.json()
    assert data["source"] == "rules" and data["source_label"] == "Mẫu có sẵn (chưa dùng AI)"
    assert len(data["ideas"]) == 4 and all(i["kind"] == "free" for i in data["ideas"])
    idea = data["ideas"][0]
    assert idea["product_id"] is None and idea["topic"] == "Ngủ trưa"
    listed = auth_client.get("/api/ideas?kind=free").json()
    assert {i["id"] for i in listed} == {i["id"] for i in data["ideas"]}
    assert auth_client.get("/api/ideas?kind=product").json() == []
    scripts = auth_client.post(f"/api/ideas/{idea['id']}/scripts", json={}).json()
    assert len(scripts["variants"]) == 2 and scripts["variants"][0]["slots"]
    sugg = auth_client.post(
        "/api/topics/script-suggestions",
        json={"topic": "Ngủ trưa", "pillar": "Hỏi Vẹt đáp", "use_friend": True},
    ).json()
    assert "Mây:" in sugg["variants"][0]["script"]


def test_claude_failure_falls_back_for_topics(auth_client):
    from unittest.mock import MagicMock

    from reelaff.ideas.ideator import ClaudeIdeator

    claude = MagicMock()
    claude.beta.messages.parse.side_effect = RuntimeError("down")
    auth_client.app.state.ctx.ideator_factory = lambda _c=None: ClaudeIdeator(claude)
    data = auth_client.post("/api/topics/ideas", json={"topic": "Ngủ trưa"}).json()
    assert data["source"] == "rules" and data["ai_error"]
    prompt = claude.beta.messages.parse.call_args.kwargs
    assert "KIỂM TRA THÔNG TIN" in prompt["system"] and "y tế" in prompt["system"]


# ---------- Video không sản phẩm ----------


def test_create_free_video_slot_gating_and_storyboard(auth_client):
    blocked = auth_client.post(
        "/api/videos",
        json={"script": FREE_SCRIPT + "\n[KIỂM TRA THÔNG TIN: số phút]", "topic": "x"},
    )
    assert blocked.status_code == 422 and "ngoặc vuông" in blocked.text
    assert (
        auth_client.post("/api/videos", json={"script": FREE_SCRIPT, "setting": "moon"}).status_code
        == 422
    )
    data = create_free(auth_client)
    v = data["video"]
    assert v["kind"] == "free" and v["affiliate"] is False and v["product_id"] is None
    assert v["setting"] == "living_room" and v["title"] == "Ngủ trưa"
    assert "san_pham" not in data["templates"] and "cta" not in data["templates"]
    assert "dialogue" in data["templates"]
    scene = data["scenes"][1]
    res = auth_client.patch(f"/api/scenes/{scene['id']}", json={"template": "san_pham"})
    assert res.status_code == 422 and "cần sản phẩm" in res.text
    ok = auth_client.patch(f"/api/scenes/{scene['id']}", json={"template": "fact_card"})
    assert ok.status_code == 200
    # video tự do hiện trong danh sách video của chủ tài khoản
    listed = auth_client.get("/api/videos").json()
    assert listed[0]["id"] == v["id"] and listed[0]["product_name"] == ""


def test_free_video_render_has_no_disclosure_then_attach_product(
    auth_client, renderer, request, monkeypatch
):
    pid = request.getfixturevalue("product_id")
    voices: list[tuple[str, str]] = []
    orig = FakeTTS.synthesize

    def spy(self, text_, voice, out_path):
        voices.append((text_, voice))
        return orig(self, text_, voice, out_path)

    monkeypatch.setattr(FakeTTS, "synthesize", spy)
    data = create_free(auth_client, DIALOGUE, use_friend=True, friend_voice="Mai Anh")
    vid = data["video"]["id"]
    assert [s["speaker"] for s in data["scenes"]][:2] == ["mascot", "friend"]
    auth_client.post(f"/api/videos/{vid}/approve-all")
    auth_client.post(f"/api/videos/{vid}/generate")
    drain(auth_client)
    assert ("Vẹt ơi, sao lá cây màu xanh vậy?", "Mai Anh") in voices
    assert all(v != "Mai Anh" for t, v in voices if t.startswith("Vì trong lá"))
    auth_client.post(f"/api/videos/{vid}/assemble")
    data = sb(drain(auth_client), vid)
    assert data["video"]["status"] == "pending_review"
    props = renderer.renders[-1]
    assert props["disclosure"] == "" and props["ctaText"] == ""
    assert props["setting"] == "living_room" and props["friend"]["show"] is True
    assert props["scenes"][1]["speaker"] == "friend"
    draft = auth_client.get(f"/api/videos/{vid}/post-draft").json()
    assert draft["affiliate"] is False and draft["first_comment"] == ""
    assert DISCLOSURE not in draft["caption"] and "Theo dõi Vẹt Biết Hết" in draft["caption"]
    assert auth_client.get(f"/api/videos/{vid}/download").status_code == 200

    # gắn sản phẩm -> dòng công khai + lời mời xem link quay lại
    attached = auth_client.patch(f"/api/videos/{vid}", json={"product_id": pid}).json()
    assert attached["video"]["affiliate"] is True and "cta" in attached["templates"]
    draft = auth_client.get(f"/api/videos/{vid}/post-draft").json()
    assert draft["affiliate"] is True and DISCLOSURE in draft["first_comment"]
    auth_client.post(f"/api/videos/{vid}/generate")
    drain(auth_client)
    auth_client.post(f"/api/videos/{vid}/assemble")
    drain(auth_client)
    assert renderer.renders[-1]["disclosure"] == DISCLOSURE
    assert renderer.renders[-1]["ctaText"]

    # bỏ sản phẩm -> lại là video tự do
    detached = auth_client.patch(f"/api/videos/{vid}", json={"detach_product": True}).json()
    assert detached["video"]["affiliate"] is False


def test_other_user_cannot_see_free_video_or_idea(auth_client):
    vid = create_free(auth_client)["video"]["id"]
    iid = auth_client.post("/api/topics/ideas", json={"topic": "x"}).json()["ideas"][0]["id"]
    auth_client.post("/api/auth/logout")
    from tests.conftest import register

    register(auth_client, email="binh@example.com", name="Bình")
    assert auth_client.get(f"/api/videos/{vid}/storyboard").status_code == 404
    assert auth_client.post(f"/api/ideas/{iid}/scripts", json={}).status_code == 404
    assert auth_client.get("/api/videos").json() == []
    assert auth_client.get("/api/ideas").json() == []


def test_publish_free_video_skips_link_comment(auth_client):
    from reelaff.publishing.rules import PublishPolicy
    from reelaff.publishing.service import PublishingService

    vid = create_free(auth_client)["video"]["id"]
    engine = auth_client.app.state.engine
    with Session(engine) as s:
        v = s.get(Video, vid)
        v.status, v.render_path = "approved", "final-v1.mp4"
        s.add(v)
        s.commit()

        class Pub:
            comments: list = []

            def publish_reel(self, path, caption):
                return "fb1"

            def comment(self, fb_id, text_):
                self.comments.append(text_)

        pub = Pub()
        svc = PublishingService(s, pub, PublishPolicy())
        out = svc.publish(vid)
        assert out.status == "published" and pub.comments == []


# ---------- Migration: product_id cũ NOT NULL -> cho phép NULL, giữ dữ liệu ----------


def test_relax_not_null_keeps_old_rows(tmp_path: Path):
    url = f"sqlite:///{tmp_path / 'old.db'}"
    eng = create_engine(url)
    with eng.begin() as c:
        c.exec_driver_sql("CREATE TABLE user (id INTEGER PRIMARY KEY, email VARCHAR)")
        c.exec_driver_sql(
            "CREATE TABLE product (id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL, "
            "name VARCHAR NOT NULL)"
        )
        c.exec_driver_sql(
            "CREATE TABLE video (id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL, "
            "title VARCHAR NOT NULL, created_at DATETIME NOT NULL)"
        )
        c.exec_driver_sql("CREATE INDEX ix_video_product_id ON video (product_id)")
        c.exec_driver_sql(
            "CREATE TABLE scene (id INTEGER PRIMARY KEY, "
            "video_id INTEGER NOT NULL REFERENCES video (id), narration VARCHAR NOT NULL)"
        )
        c.exec_driver_sql(
            "CREATE TABLE idea (id INTEGER PRIMARY KEY, product_id INTEGER NOT NULL, "
            "hook VARCHAR NOT NULL, angle VARCHAR NOT NULL, script_json VARCHAR NOT NULL, "
            "created_at DATETIME NOT NULL)"
        )
        c.exec_driver_sql("INSERT INTO user VALUES (7, 'a@b.c')")
        c.exec_driver_sql("INSERT INTO product VALUES (3, 7, 'Bình')")
        c.exec_driver_sql("INSERT INTO video VALUES (1, 3, 'Review Bình', '2026-12-01')")
        c.exec_driver_sql("INSERT INTO idea VALUES (5, 3, 'h', 'a', '[]', '2026-12-01')")
    init_db(eng)
    with eng.begin() as c:
        notnull = {r[1]: r[3] for r in c.execute(text("PRAGMA table_info(video)"))}
        assert notnull["product_id"] == 0
        assert c.execute(text("SELECT title, user_id, kind FROM video")).one() == (
            "Review Bình",
            7,
            "product",
        )
        # khoá ngoại của bảng khác vẫn trỏ đúng "video", không phải bảng tạm
        bad = c.execute(
            text("SELECT name FROM sqlite_master WHERE sql LIKE '%\\_old\\_%' ESCAPE '\\'")
        )
        assert bad.all() == []
        indexes = {r[1] for r in c.execute(text("PRAGMA index_list(video)"))}
        assert "ix_video_product_id" in indexes and "ix_video_user_id" in indexes
    with Session(eng) as s:
        s.add(Video(title="Tự do", user_id=7, kind="free"))
        s.commit()
        assert s.get(Idea, 5).user_id == 7
    with eng.begin() as c:  # thêm cảnh cho video mới vẫn được (khoá ngoại đúng)
        c.exec_driver_sql("PRAGMA foreign_keys=ON")
        c.exec_driver_sql(
            "INSERT INTO scene (video_id, narration) SELECT id, 'x' FROM video WHERE kind = 'free'"
        )
        assert c.execute(text("PRAGMA foreign_key_check(scene)")).all() == []
    init_db(eng)  # chạy lại không đổi gì


def test_repair_table_pointing_to_old_temp_table(tmp_path: Path):
    """Bản migration đầu (đổi tên bảng cũ) làm scene trỏ tới "_old_video": tự sửa lại."""
    eng = create_engine(f"sqlite:///{tmp_path / 'broken.db'}")
    init_db(eng)
    with eng.begin() as c:
        c.exec_driver_sql("PRAGMA foreign_keys=OFF")
        sql = c.execute(text("SELECT sql FROM sqlite_master WHERE name='scene'")).scalar()
        c.exec_driver_sql("ALTER TABLE scene RENAME TO scene_x")
        c.exec_driver_sql(sql.replace("REFERENCES video", 'REFERENCES "_old_video"'))
        c.exec_driver_sql("DROP TABLE scene_x")
    init_db(eng)
    with eng.begin() as c:
        sql = c.execute(text("SELECT sql FROM sqlite_master WHERE name='scene'")).scalar()
        assert "_old_" not in sql and "REFERENCES video" in sql


def test_topic_script_suggestions_with_gemini_from_title(auth_client, gemini_box):
    from reelaff.models import Integration, IntegrationProvider

    prompts: list[str] = []

    class FakeTopicGemini:
        provider = "gemini"
        model = "fake"

        def parse(self, system, prompt, schema, effort="medium"):
            prompts.append(prompt)
            return schema(
                variants=[
                    {
                        "title": "Bản chi tiết",
                        "lines": [
                            "Bạn muốn giảm cân bền vững mà không bị mệt?",
                            "Thứ nhất, ăn đủ đạm và rau xanh ở đầu mỗi bữa để no lâu hơn.",
                            "Thứ hai, ngủ đủ bảy tới tám tiếng mỗi đêm để giảm thèm ngọt.",
                            "Thứ ba, đi bộ nhẹ mười lăm phút sau bữa tối giúp tiêu hoá tốt hơn.",
                        ],
                        "caption": "3 thói quen nhỏ giúp giảm cân bền vững",
                        "hashtags": ["#giamcan", "#songkhoe"],
                    }
                ]
            )

    gemini_box["llm"] = FakeTopicGemini()
    auth_client.app.state.ctx.gemini_factory = lambda _k: gemini_box["llm"]
    uid = auth_client.get("/api/auth/me").json()["id"]
    with Session(auth_client.app.state.engine) as s:
        s.add(
            Integration(
                user_id=uid,
                provider=IntegrationProvider.GEMINI,
                public_id="",
                secret_enc=auth_client.app.state.ctx.box.encrypt("AIzaFake123456"),
            )
        )
        s.commit()
    res = auth_client.post(
        "/api/topics/script-suggestions",
        json={"title": "Bí quyết giảm cân bền vững", "pillar": "Vẹt mách mẹo"},
    )
    assert res.status_code == 200, res.text
    data = res.json()
    assert data["source"] == "gemini" and data["source_label"] == "Gemini"
    assert "Tiêu đề / chủ đề video" in prompts[0] and "bí quyết giảm cân bền vững" in prompts[0]
    assert len(data["variants"][0]["lines"]) >= 5
    assert "đủ đạm và rau xanh" in data["variants"][0]["script"]
