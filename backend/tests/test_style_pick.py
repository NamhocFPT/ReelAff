"""Tự chọn phong cách + người dẫn theo nội dung."""

from sqlmodel import Session

from reelaff.models import Character, Video
from reelaff.storyboard.style_pick import classify, pick_style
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
    assert sb["style_reason"].startswith("Tự chọn: Người que bảng trắng – vì nội dung kể chuyện")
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
