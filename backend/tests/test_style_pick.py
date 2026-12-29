"""Tự chọn phong cách + người dẫn theo nội dung."""

from sqlmodel import Session, select

from reelaff.models import Character, Video
from reelaff.storyboard.style_pick import classify, classify_scored, pick_style
from tests.test_freeform import create_free
from tests.test_storyboard import product_id  # noqa: F401

STORY = (
    "Nước Anh năm trăm năm trước có một nghề hầu vua đi vệ sinh.\n"
    "Câu chuyện của Henry Norris trong triều đình nghe như truyền thuyết.\n"
    "Ông bị xử tử dù không có bằng chứng."
)
TIPS = "Mẹo ngủ trưa: thứ nhất đặt báo thức 20 phút.\nThứ hai nằm nghiêng.\nĐừng uống cà phê."


def test_classify_and_pick():
    assert classify(STORY, False) == "story"
    assert classify(TIPS, False) == "tips"
    assert (
        classify("Bạn có biết 70% cơ thể là nước? Nghiên cứu khoa học cho thấy", False) == "facts"
    )
    assert classify(STORY, True) == "review"  # có sản phẩm -> luôn là review
    p = pick_style(STORY, False)
    assert p.look == "whiteboard" and p.stickman and p.sfx and "kể chuyện" in p.reason
    r = pick_style(STORY, True)
    assert r.look == "color" and not r.stickman
    # không dùng một phong cách 3 lần liền
    v = pick_style(STORY, False, ["whiteboard", "whiteboard"])
    assert v.look != "whiteboard" and "không lặp" in v.reason
    assert pick_style(STORY, False, ["whiteboard", "color"]).look == "whiteboard"


def test_auto_preset_on_create_and_override(auth_client):
    sb = create_free(auth_client, script=STORY, topic="Nghề hầu vua", preset="auto")["video"]
    assert sb["look"] == "whiteboard" and sb["sfx"] is True
    # dòng lý do dựng từ giá trị đã lưu: phong cách + người dẫn thật
    assert sb["style_reason"].startswith(
        "Tự chọn: Bảng trắng vẽ tay, người dẫn Que, nhịp kể chuyện, không nhạc"
    )
    assert sb["host_species"] == "stickman" and sb["style_mismatch"] == ""
    assert sb["style_reason"].endswith("vì nội dung kể chuyện / lịch sử")
    with Session(auth_client.app.state.engine) as s:
        assert s.get(Character, s.get(Video, sb["id"]).host_id).species == "stickman"
    tips = create_free(auth_client, script=TIPS, topic="Ngủ trưa", preset="auto")["video"]
    assert tips["look"] == "color" and "mẹo" in tips["style_reason"]
    with Session(auth_client.app.state.engine) as s:
        assert s.get(Character, s.get(Video, tips["id"]).host_id).species != "stickman"
    # đổi tay -> bỏ lý do tự chọn
    r = auth_client.patch(f"/api/videos/{sb['id']}", json={"look": "paint"}).json()["video"]
    assert r["look"] == "paint" and r["style_reason"] == ""


def test_auto_variety_across_videos(auth_client):
    looks = [
        create_free(auth_client, script=STORY, topic="Chuyện xưa", preset="auto")["video"]["look"]
        for _ in range(3)
    ]
    assert looks[:2] == ["whiteboard", "whiteboard"] and looks[2] != "whiteboard"


def test_auto_run_topic_story_uses_stickman_but_product_keeps_parrot(auth_client, product_id):  # noqa: F811
    from tests.test_auto import get, run_all, start

    story = start(auth_client, topic="Lịch sử nghề hầu vua trong hoàng gia Anh", preset="auto")
    prod = start(auth_client, product_id=product_id, preset="auto")
    run_all(auth_client)
    with Session(auth_client.app.state.engine) as s:
        v = s.get(Video, get(auth_client, story["id"])["video_id"])
        assert v.look == "whiteboard" and v.style_reason
        assert s.get(Character, v.host_id).species == "stickman"
        p = s.get(Video, get(auth_client, prod["id"])["video_id"])
        assert p.look == "color" and s.get(Character, p.host_id).species == "parrot"


def test_pacing_and_music_from_own_tagged_tracks(auth_client):
    import json

    from reelaff.models import Scene
    from tests.test_assets import MP3

    # chưa có nhạc gắn nhãn -> không nhạc, nói rõ trong lý do
    first = create_free(auth_client, script=STORY, topic="Chuyện xưa", preset="auto")["video"]
    assert "không nhạc" in first["style_reason"]
    up = auth_client.post(
        f"/api/videos/{first['id']}/music", files={"file": ("ke.mp3", MP3, "audio/mpeg")}
    )
    assert up.status_code == 200, up.text
    r = auth_client.put(f"/api/assets/music/{first['id']}", json={"tags": ["Kể chuyện"]})
    assert r.status_code == 200, r.text
    sb = create_free(auth_client, script=STORY, topic="Chuyện xưa 2", preset="auto")["video"]
    assert (
        "nhạc “ke.mp3” (kể chuyện)" in sb["style_reason"] and "nhịp kể chuyện" in sb["style_reason"]
    )
    with Session(auth_client.app.state.engine) as s:
        v = s.get(Video, sb["id"])
        assert v.music_path and v.pacing == "ke_chuyen" and v.music_volume <= 0.15
        scenes = s.exec(select(Scene).where(Scene.video_id == v.id).order_by(Scene.position)).all()
        assert scenes[0].transition == "cut"
        assert {sc.transition for sc in scenes[1:]} <= {"slide", "fade"}
        assert json.loads(scenes[0].text_style_json)["position"] == "middle"
    # mẹo -> nhạc "vui": chưa có -> không nhạc (không lấy nhạc kể chuyện cho video vui)
    tips = create_free(auth_client, script=TIPS, topic="Ngủ trưa", preset="auto")["video"]
    assert "không nhạc" in tips["style_reason"] and "nhịp nhanh" in tips["style_reason"]


def test_ai_kind_only_when_keywords_unsure():
    vague = "Hôm qua tôi gặp một chuyện lạ ngoài chợ."
    assert not classify_scored(vague, False)[1]
    p = pick_style(vague, False, ai_kind="comedy")
    assert p.kind == "comedy" and p.by_ai and "AI nhận ra" in p.reason
    # từ khoá đã chắc thì không nghe AI
    assert pick_style(STORY, False, ai_kind="comedy").kind == "story"
