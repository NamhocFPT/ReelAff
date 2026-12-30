"""Nhóm cảnh mới theo chủ đề (B1 lịch sử & nông nghiệp): lời nhắc tới gặt, cấy, cuốc, gánh, rèn,
bảo tàng thì nhân vật diễn đúng việc đó ở đúng nơi; từ gần giống (lửa, cuộc họp) không kéo nhầm."""

import json
from pathlib import Path

from reelaff.storyboard import acting
from reelaff.storyboard import visual_match as vm

CATALOG = Path(__file__).resolve().parents[2] / "video" / "src" / "acting" / "catalog.json"


def rows(lines):
    return [
        {
            "narration": x,
            "caption": "",
            "visual": "",
            "role": "hook" if i == 0 else "cta" if i == len(lines) - 1 else "proof",
            "template": "story",
        }
        for i, x in enumerate(lines)
    ]


def test_catalog_has_farm_and_history_group():
    c = json.loads(CATALOG.read_text(encoding="utf-8"))
    stages = {s["id"] for s in c["stages"]}
    assert {"rice_field", "village", "museum", "workshop"} <= stages
    ids = {a["id"] for a in c["actions"]}
    assert {"harvest", "plant", "dig", "carry", "forge", "exhibit"} <= ids
    for a in c["actions"]:
        assert a["stage"] in stages
        assert set(a["props"]) <= set(c["props"])
        assert a["id"] in acting.ACTIONS


def test_keywords_pick_the_farm_action():
    assert acting.keyword_actions("Nông dân gặt lúa từ sáng sớm")[0] == "harvest"
    assert acting.keyword_actions("Các bà cấy mạ dưới mưa phùn")[0] == "plant"
    assert acting.keyword_actions("Ông cuốc đất cả buổi chiều")[0] == "dig"
    assert acting.keyword_actions("Mẹ gánh hàng ra chợ")[0] == "carry"
    assert acting.keyword_actions("Người thợ rèn liềm bên lò rèn")[0] == "forge"
    assert acting.keyword_actions("Cổ vật này đang nằm trong bảo tàng")[0] == "exhibit"


def test_lookalike_words_do_not_trigger():
    # "lửa", "cuộc họp", "gặp", "đe doạ" không phải lúa / cuốc / gặt / đe rèn
    for line in ["Ngọn lửa bùng lên", "Cuộc họp kéo dài", "Tôi gặp anh ấy", "Hắn đe doạ mọi người"]:
        hits = acting.keyword_actions(line)
        assert not {"harvest", "plant", "dig", "forge"} & set(hits), line
        assert not vm.prop_ok("rice", line)
        assert not vm.prop_ok("anvil", line)


def test_rice_video_stays_in_the_field():
    lines = [
        "Ngày xưa gặt lúa vất vả thế nào?",
        "Cả làng ra đồng từ lúc gà gáy.",
        "Người ta gặt lúa bằng liềm, từng nắm một.",
        "Lúa được bó lại rồi gánh về sân.",
        "Trâu kéo cày, người cấy mạ.",
        "Bạn đã từng ra đồng chưa?",
    ]
    out = acting.direct(rows(lines), has_product=False, topic="Mùa gặt ngày xưa")
    acts = [o["action"] for o in out]
    assert "harvest" in acts and "carry" in acts
    assert sum(o["setting"] == "studio" for o in out) == 0
    harvest = out[acts.index("harvest")]
    assert harvest["setting"] == "rice_field"
    assert "sickle" in harvest["props"]


def test_new_stages_are_named_by_words():
    assert vm.named_stage("Một buổi chiều ở làng quê") == "village"
    assert vm.named_stage("Hiện vật trưng bày trong bảo tàng") == "museum"
    assert vm.named_stage("Cánh đồng lúa chín vàng") == "rice_field"


def test_going_to_the_fields_is_not_money():
    for line in [
        "Cả làng ra đồng từ lúc gà gáy",
        "Cánh đồng rộng mênh mông",
        "Hoạt động ngoài trời",
    ]:
        assert "save_money" not in acting.keyword_actions(line), line
        assert not vm.prop_ok("coins", line), line
    assert "save_money" in acting.keyword_actions("Mỗi bó lúa bán được năm nghìn đồng")
    assert vm.prop_ok("coins", "Giá chỉ ba trăm đồng")
