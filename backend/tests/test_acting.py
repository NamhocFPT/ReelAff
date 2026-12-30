"""Hoạt cảnh: danh mục, luật từ khoá, chống lặp, API sửa / gợi ý lại, đưa vào props dựng video."""

import json
from pathlib import Path

from reelaff.models import SceneRole, SceneTemplate
from reelaff.storyboard import acting

ROOT = Path(__file__).resolve().parents[2]


def test_catalog_shared_with_video_renderer():
    data = json.loads(
        (ROOT / "video" / "src" / "acting" / "catalog.json").read_text(encoding="utf-8")
    )
    assert {a["id"] for a in data["actions"]} == set(acting.ACTIONS)
    assert len(acting.ACTIONS) >= 25 and len(acting.STAGES) >= 15
    for a in data["actions"]:
        assert a["stage"] in acting.STAGES
        assert set(a["props"]) <= set(acting.PROPS)


def test_keywords_vietnamese_with_or_without_accents():
    assert acting.keyword_actions("Mỗi sáng Vẹt nằm phơi nắng")[0] == "sunbathe"
    assert acting.keyword_actions("moi sang phoi nang")[0] == "sunbathe"
    assert acting.keyword_actions("Tập tạ ba hiệp")[0] == "lift"
    assert acting.keyword_actions("Ngủ sớm trước 11 giờ")[0] == "sleep"
    assert acting.keyword_actions("Trời mưa nhớ mang ô")[0] == "umbrella"
    assert acting.keyword_actions("Đập hộp thử luôn")[0] == "unbox"


def _row(text, template=SceneTemplate.SAN_PHAM, role=SceneRole.PRODUCT, asset="mascot"):
    return {
        "narration": text,
        "caption": "",
        "visual": "",
        "role": role,
        "template": template,
        "asset": asset,
    }


def test_direct_picks_by_meaning_and_skips_text_templates():
    rows = [
        _row("Mỗi sáng phơi nắng 15 phút", SceneTemplate.HOOK, SceneRole.HOOK),
        _row("Ba điểm đáng tiền", SceneTemplate.DIEM_NOI_BAT),
        _row("Chạy bộ quanh công viên"),
        _row("Xem link ở bình luận đầu tiên", SceneTemplate.CTA, SceneRole.CTA),
    ]
    out = acting.direct(rows, has_product=False)
    assert out[0]["action"] == "sunbathe"
    assert out[1] is None and out[3] is None
    assert out[2]["action"] == "jog"


def test_product_scene_keeps_product_hero_action():
    out = acting.direct([_row("Đây là bình giữ nhiệt", asset="product")], has_product=True)
    assert out[0]["action"] in acting.PRODUCT_ACTIONS


def test_variety_no_consecutive_repeat_and_three_distinct():
    rows = [_row("phơi nắng thật đã") for _ in range(5)]
    out = acting.direct(rows, has_product=False)
    actions = [a["action"] for a in out]
    assert all(x != y for x, y in zip(actions, actions[1:], strict=False))
    assert len(set(actions)) >= 3
    assert actions[0] == "sunbathe"


def test_ai_choice_kept_and_cleaned():
    row = _row("Một ngày bận rộn") | {
        "acting": {"action": "work", "setting": "office", "props": ["laptop", "rocket"]}
    }
    out = acting.direct([row], has_product=False)
    # Lời không nói tới văn phòng hay máy tính: không vẽ (khớp nội dung)
    assert out[0]["action"] == "work" and out[0]["setting"] == "studio"
    assert out[0]["props"] == []
    named = _row("Một ngày bận rộn ở văn phòng với chiếc máy tính") | {"acting": row["acting"]}
    out = acting.direct([named], has_product=False)
    assert out[0]["setting"] == "office" and out[0]["props"] == ["laptop"]
    assert acting.valid_acting({"action": "fly_to_moon"}) is None
    assert acting.valid_acting({"action": "read", "props": ["book", "x"]}) == {
        "action": "read",
        "props": ["book"],
    }


def test_suggest_again_differs_from_current_and_neighbours():
    nxt = acting.suggest_again(_row("phơi nắng"), ["jog"], False, "sunbathe")
    assert nxt["action"] not in {"sunbathe", "jog"}


# ---------- API ----------

from tests.test_storyboard import create, product_id  # noqa: E402,F401  (fixture dùng chung)


def test_create_video_directs_scenes_and_allows_edit(auth_client, product_id):  # noqa: F811
    data = create(auth_client, product_id)
    scenes = data["scenes"]
    actions = [s["acting"]["action"] for s in scenes if s["acting"]]
    assert len(actions) >= 2
    assert all(x != y for x, y in zip(actions, actions[1:], strict=False))
    sid = scenes[1]["id"]

    cat = auth_client.get("/api/acting/catalog").json()
    assert any(a["id"] == "sunbathe" for a in cat["actions"]) and len(cat["stages"]) >= 15

    res = auth_client.patch(
        f"/api/scenes/{sid}", json={"acting": {"action": "sunbathe", "setting": "beach"}}
    )
    assert res.status_code == 200, res.text
    scene = next(s for s in res.json()["scenes"] if s["id"] == sid)
    assert scene["acting"] == {"action": "sunbathe", "setting": "beach"}

    sug = auth_client.post(f"/api/scenes/{sid}/acting/suggest").json()
    assert sug["action"] != "sunbathe"

    bad = auth_client.patch(f"/api/scenes/{sid}", json={"acting": {"action": "teleport"}})
    assert bad.status_code == 422

    off = auth_client.patch(f"/api/scenes/{sid}", json={"acting": None}).json()
    assert next(s for s in off["scenes"] if s["id"] == sid)["acting"] is None


def test_scene_props_carry_acting(auth_client, product_id):  # noqa: F811
    from sqlmodel import Session

    from reelaff.models import Scene
    from reelaff.storyboard.pipeline import scene_props

    data = create(auth_client, product_id)
    sid = data["scenes"][0]["id"]
    auth_client.patch(
        f"/api/scenes/{sid}", json={"acting": {"action": "jog", "camera": "pan_right"}}
    )
    with Session(auth_client.app.state.engine) as s:
        scene = s.get(Scene, sid)
        props = scene_props(scene)
    assert props["acting"] == {"action": "jog", "camera": "pan_right"}


def test_keywords_do_not_misread_folded_words():
    from reelaff.storyboard.acting import keyword_actions

    assert (
        keyword_actions("Nhân vật chính trong chuyện này") == []
    )  # "nhan vat" không phải "ăn vặt"
    assert keyword_actions("An toàn là trên hết") == []  # "an" không phải "ăn"
    royal = keyword_actions("Nghề hầu vua đi vệ sinh")  # đi vệ sinh không phải dọn dẹp
    assert "clean" not in royal and {"rule", "toilet"} <= set(royal)
    assert keyword_actions("Tôi vừa về tới nhà") == []  # "vừa" không phải "vua"
    assert "eat" in keyword_actions("Hôm nay ăn gì")
    assert "clean" in keyword_actions("Dọn vệ sinh nhà cửa")


def test_story_actions_do_not_repeat_or_default_to_celebrate():
    """Chuyện kể không sản phẩm: không lặp hành động khi lời không đòi, không mặc định ăn mừng."""
    from reelaff.storyboard.acting import direct

    lines = [
        "Chuyện nghề hầu vua — nghe tưởng đùa mà có thật.",
        "Nhân vật chính trong chuyện này là một viên quan.",
        "Ít ai biết hậu trường của nghề này.",
        "Ông được vua tin cẩn nhất triều đình.",
        "Nhưng rồi một ngày mọi thứ thay đổi.",
        "Đoạn kết mới là chỗ khó đoán nhất.",
    ]
    roles = ["hook", "problem", "proof", "proof", "proof", "cta"]
    out = direct(
        [
            {"narration": t, "role": r, "template": "classic"}
            for t, r in zip(lines, roles, strict=True)
        ],
        False,
    )
    acts = [a["action"] for a in out if a]
    assert "celebrate" not in acts and "laugh" not in acts
    # Hành động lời không đòi thì không lặp; "vua" (nhà vua trên ngai) được lặp vì lời gọi tên
    free = [a for a in acts if a != "rule"]
    assert len(set(free)) == len(free)
    assert acts.count("rule") == 2
    # lời đọc nói tới ăn mừng thì vẫn được ăn mừng (kể cả lặp lại)
    cheer = direct(
        [
            {"narration": "Cả làng ăn mừng chiến thắng.", "role": "proof", "template": "classic"},
            {
                "narration": "Rồi mọi người lại ăn mừng lần nữa.",
                "role": "proof",
                "template": "classic",
            },
        ],
        False,
    )
    assert [a["action"] for a in cheer if a].count("celebrate") >= 1
