"""Phong cách và người dẫn luôn khớp; chuyện nghiêm túc không có hoạt cảnh cười đùa;
AI (giả) chọn hoạt cảnh khi có khoá; chi phí theo model; không gọi AI thật khi test."""

import json
from datetime import datetime

from sqlmodel import Session, select

from reelaff.ai.guard import real_ai_blocked
from reelaff.ledger import cost_vnd, price_usd
from reelaff.models import AiUsage, Character, Scene, StockAsset, Video
from reelaff.storyboard import acting
from reelaff.storyboard.acting_ai import ActingPlan
from reelaff.storyboard.pipeline import video_props
from tests.test_auto import get, run_all, start
from tests.test_brief_flow import make_ref
from tests.test_editor_pro import connect_fake_ai
from tests.test_freeform import create_free

TANK = [
    "Trưa ngày 30 tháng 4 năm 1975, xe tăng 843 tới trước nhưng mắc kẹt ở cổng phụ.",
    "Ngay lập tức, chiếc xe thứ hai lao tới húc sập cổng chính.",
    "Vì chỉ huy xe 843 vào cắm cờ trước, mọi người lầm tưởng đó là chiếc xe phá cổng.",
    "Bốn người lính trên chiếc xe thực sự húc cổng đã lặng lẽ về quê làm ruộng.",
    "Tới năm 1995, một bức ảnh mới làm sáng tỏ số hiệu 390 trên tháp pháo.",
    "Hiện nay, cả hai chiếc xe tăng đều là bảo vật quốc gia.",
]
FUNNY = {"laugh", "celebrate", "sunbathe", "eat", "drink", "umbrella"}


def _props(client, vid):
    with Session(client.app.state.engine) as s:
        v = s.get(Video, vid)
        scenes = s.exec(select(Scene).where(Scene.video_id == vid).order_by(Scene.position)).all()
        return v, video_props(v, None, list(scenes), None, s), list(scenes)


def test_guard_blocks_real_ai_in_tests():
    assert real_ai_blocked()  # pytest đang chạy


def test_tone_guard_no_comedy_for_war_story():
    out = acting.direct(
        [{"narration": t, "template": "story", "role": "hook"} for t in TANK], False
    )
    actions = [a["action"] for a in out if a]
    assert not FUNNY & set(actions)
    assert "gate_fall" in actions and "vehicle_arrive" in actions
    # "ở" không còn khớp "ô" (đi mưa); "ruộng" không khớp "uống"
    assert acting.keyword_actions("mắc kẹt ở cổng phụ") != ["umbrella"]
    assert "drink" not in acting.keyword_actions("về quê làm ruộng")
    again = acting.suggest_again(
        {"narration": "Họ cười lớn", "template": "story", "role": "hook"}, [], False, "tell", True
    )
    assert again["action"] not in FUNNY


def test_auto_run_sets_style_and_host_together(auth_client):
    """Tiêu đề không rõ loại -> trước đây chọn Vẹt sớm, rồi kịch bản chọn bảng trắng."""
    ref = make_ref(auth_client, title="Sự thật về xe tăng húc đổ cổng chính ngày 30/4")
    run = start(auth_client, reference_id=ref, preset="auto")
    run_all(auth_client)
    run = get(auth_client, run["id"])
    assert run["status"] == "done", run
    v, props, scenes = _props(auth_client, run["video_id"])
    sb = auth_client.get(f"/api/videos/{v.id}/storyboard").json()["video"]
    if v.look in ("whiteboard", "mono"):
        assert props["mascot"]["species"] == "stickman" and sb["host_species"] == "stickman"
        assert "người dẫn Que" in sb["style_reason"]
    assert sb["style_mismatch"] == ""
    # cảnh nền kho không tự gắn cho bảng trắng
    assert all(s.background_id is None for s in scenes) or v.look not in ("whiteboard", "mono")


def test_apply_style_fixes_old_mismatched_draft(auth_client):
    sb = create_free(auth_client, script="\n".join(TANK), topic="Xe tăng 30/4", preset="auto")
    vid = sb["video"]["id"]
    with Session(auth_client.app.state.engine) as s:  # dựng lại tình trạng bản nháp cũ bị lỗi
        v = s.get(Video, vid)
        parrot = s.exec(
            select(Character).where(Character.user_id == v.user_id, Character.species != "stickman")
        ).first()
        if parrot is None:
            parrot = Character(user_id=v.user_id, name="Vẹt Vàng", species="parrot")
            s.add(parrot)
            s.flush()
        v.host_id, v.look = parrot.id, "whiteboard"
        v.style_reason = "Tự chọn: Người que bảng trắng, nhịp kể chuyện, không nhạc – vì kể chuyện"
        bg = StockAsset(
            user_id=v.user_id, provider="pixabay", kind="video", external_id="1", file_name="a.mp4"
        )
        s.add(bg)
        s.flush()
        scenes = s.exec(select(Scene).where(Scene.video_id == vid).order_by(Scene.position)).all()
        scenes[1].acting_json = json.dumps({"action": "laugh", "camera": "pan_right"})
        scenes[1].background_id = bg.id
        narr = [x.narration for x in scenes]
        pname = parrot.name
        s.add_all([v, *scenes])
        s.commit()
    before = auth_client.get(f"/api/videos/{vid}/storyboard").json()["video"]
    assert pname in before["style_mismatch"]
    r = auth_client.post(f"/api/videos/{vid}/apply-style").json()
    assert r["changed"]["host"] and r["changed"]["backgrounds"] == 1
    after = r["storyboard"]["video"]
    assert after["host_species"] == "stickman" and after["style_mismatch"] == ""
    assert after["style_reason"].startswith("Tự chọn: Bảng trắng vẽ tay, người dẫn Que, nhịp")
    v, props, scenes = _props(auth_client, vid)
    assert props["mascot"]["species"] == "stickman"
    assert [x.narration for x in scenes] == narr  # lời của bạn giữ nguyên
    assert json.loads(scenes[1].acting_json)["action"] not in FUNNY
    vers = auth_client.get(f"/api/videos/{vid}/versions").json()
    assert any(f"người dẫn cũ: {pname}" in x["label"] for x in vers)


def test_fake_gemini_picks_acting_and_header_says_so(auth_client):
    class Fake:
        provider, model = "gemini", "gemini-3.8-flash"

        def __init__(self):
            self.calls = 0

        def parse(self, system, prompt, schema, effort="medium"):
            self.calls += 1
            assert schema is ActingPlan
            n = prompt.count("Cảnh ")
            return schema(scenes=[{"action": "point_map"}] * n)

    fake = Fake()
    connect_fake_ai(auth_client, fake)
    sb = create_free(auth_client, script="\n".join(TANK[:3]), topic="Xe tăng")
    assert sb["video"]["split_source"] == "rules+gemini" and fake.calls == 1
    # lỗi AI -> luật, và tiêu đề nói rõ
    fake.parse = lambda *a, **k: (_ for _ in ()).throw(RuntimeError("down"))
    sb2 = create_free(auth_client, script="\n".join(TANK[:3]), topic="Xe tăng 2")
    assert sb2["video"]["split_source"] == "rules"


def test_price_table_per_model_and_date():
    assert price_usd("gemini", "gemini-3.8-flash", datetime(2026, 12, 29)) == (0.75, 3.75)
    assert price_usd("gemini", "gemini-3.8-flash", datetime(2027, 1, 2)) == (1.5, 7.5)
    assert price_usd("gemini", "gemini-3.5-flash-lite", datetime(2027, 1, 2)) == (0.3, 2.5)
    assert price_usd("gemini", "", datetime(2026, 12, 29)) == (0.75, 3.75)  # chưa ghi model
    assert cost_vnd("gemini", 1_000_000, 0, "gemini-3.8-flash", datetime(2026, 12, 29)) == 19500


def test_estimate_and_rewrite_cap(auth_client):
    ref = make_ref(auth_client)
    e = auth_client.get(f"/api/references/{ref}/estimate?count=2").json()
    assert e == {"has_key": False, "calls_max": 0, "vnd_max": 0.0, "count": 2}

    class Fake:
        provider, model = "gemini", "gemini-3.8-flash"

        def parse(self, *a, **k):
            raise RuntimeError("no")

    connect_fake_ai(auth_client, Fake())
    e = auth_client.get(f"/api/references/{ref}/estimate").json()
    assert e["has_key"] and e["calls_max"] == 2 + 3 * 2 and e["vnd_max"] > 0


def test_key_check_is_logged(auth_client):
    class Fake:
        provider, model = "gemini", "gemini-3.8-flash"

    auth_client.app.state.ctx.gemini_factory = lambda key: Fake()
    import reelaff.api.integrations as integ
    from reelaff.integrations_check import CheckResult

    orig = integ.check_gemini
    integ.check_gemini = lambda client: CheckResult(ok=True, status="ok", message="ok")
    try:
        auth_client.post("/api/integrations/gemini/test", json={"secret": "AIzaFake123456"})
    finally:
        integ.check_gemini = orig
    with Session(auth_client.app.state.engine) as s:
        rows = s.exec(select(AiUsage).where(AiUsage.feature == "settings:check")).all()
    assert len(rows) == 1 and rows[0].vnd > 0


def test_host_name_swap_rules():
    from reelaff.storyboard.host_names import find_other, swap_name

    page = "Vẹt Biết Hết"
    assert swap_name("Vẹt Vàng đây! Lịch sử có nhầm lẫn?", "Que", ["Vẹt"], page) == (
        "Que đây! Lịch sử có nhầm lẫn?"
    )
    # tên Fanpage giữ nguyên, không bị coi là người dẫn
    t = "Theo dõi Vẹt Biết Hết để xem thêm nha!"
    assert find_other(t, "Que", ["Vẹt"], page) == "" and swap_name(t, "Que", ["Vẹt"], page) == t
    assert find_other("Vẹt Vàng đây!", "Que", ["Vẹt"], page) == "Vẹt Vàng"


def test_new_video_greeting_uses_chosen_host(auth_client):
    from tests.test_style_pick import STORY

    sb = create_free(
        auth_client, script="Vẹt Vàng đây! " + STORY, topic="Nghề hầu vua", preset="auto"
    )
    v = sb["video"]
    assert v["host_species"] == "stickman"
    first = sb["scenes"][0]["narration"]
    assert "Vẹt Vàng" not in first and first.startswith(v["host_name"])
    assert sb["name_hints"] == {}


def test_old_draft_gets_hint_not_rewrite(auth_client):
    from tests.test_style_pick import STORY

    sb = create_free(auth_client, script=STORY, topic="Nghề hầu vua", preset="auto")
    vid, sid = sb["video"]["id"], sb["scenes"][0]["id"]
    assert sb["video"]["host_species"] == "stickman"
    with Session(auth_client.app.state.engine) as s:
        sc = s.get(Scene, sid)
        sc.narration = "Vẹt Vàng đây! " + sc.narration
        s.add(sc)
        s.commit()
    data = auth_client.get(f"/api/videos/{vid}/storyboard").json()
    hint = data["name_hints"][str(sid)]
    assert hint["found"] == "Vẹt Vàng" and hint["host"] == data["video"]["host_name"]
    assert data["scenes"][0]["narration"].startswith("Vẹt Vàng")  # không tự đổi
    # cảnh mở đầu: gợi ý bỏ hẳn lời chào / tự xưng, mở thẳng vào nội dung (quy chế kịch bản)
    assert not hint["suggestion"].startswith(hint["host"])
    assert hint["suggestion"] == data["scenes"][0]["narration"].removeprefix("Vẹt Vàng đây! ")
