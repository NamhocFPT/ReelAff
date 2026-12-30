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


# --- B2 sức khoẻ & khoa học ---


def test_catalog_has_health_group():
    c = json.loads(CATALOG.read_text(encoding="utf-8"))
    assert {"hospital", "lab"} <= {s["id"] for s in c["stages"]}
    assert {"checkup", "medicine", "sick", "stretch", "experiment"} <= {
        a["id"] for a in c["actions"]
    }


def test_health_keywords():
    assert acting.keyword_actions("Bác sĩ khám bệnh cho bé")[0] == "checkup"
    assert acting.keyword_actions("Nhớ uống thuốc đúng giờ")[0] == "medicine"
    assert acting.keyword_actions("Cậu bé bị sốt cao cả đêm")[0] == "sick"
    assert acting.keyword_actions("Cứ một tiếng nên đứng dậy vươn vai")[0] == "stretch"
    assert acting.keyword_actions("Các nhà khoa học làm thí nghiệm")[0] == "experiment"
    assert acting.keyword_actions("Mức tạ quá nhẹ không phá vỡ sợi cơ")[0] == "lift"


def test_health_lookalikes_do_not_trigger():
    # thuộc ≠ thuốc, sót ≠ sốt, tám/tâm ≠ tắm, tiếng/đầu tiên ≠ tiền,
    # gia đình ≠ giá, thuốc lá ≠ thuốc
    cases = {
        "Cuốn sách này thuộc về tôi": "medicine",
        "Đừng bỏ sót chi tiết nào": "sick",
        "Ngồi tám tiếng mỗi ngày": "bath",
        "Tâm trạng tốt hơn hẳn": "bath",
        "Đầu tiên hãy nghe tiếng chuông": "save_money",
        "Cả gia đình cùng ăn tối": "save_money",
        "Hút thuốc lá có hại": "medicine",
    }
    for line, action in cases.items():
        assert action not in acting.keyword_actions(line), line
    assert not vm.prop_ok("pill", "Hút thuốc lá có hại")
    assert not vm.prop_ok("thermometer", "Đừng bỏ sót")


def test_hospital_scene_in_place():
    lines = [
        "Vì sao trẻ hay sốt về đêm?",
        "Khi bị sốt, cơ thể đang chống lại vi khuẩn.",
        "Bác sĩ khám bệnh và đo nhiệt độ cơ thể.",
        "Các nhà khoa học soi vi khuẩn dưới kính hiển vi.",
        "Nhớ uống thuốc theo đơn của bác sĩ.",
        "Bạn đã từng phải nằm viện chưa?",
    ]
    out = acting.direct(rows(lines), has_product=False, topic="Sốt về đêm")
    acts = [o["action"] for o in out]
    assert {"sick", "checkup", "experiment", "medicine"} <= set(acts)
    assert out[acts.index("checkup")]["setting"] == "hospital"
    assert out[acts.index("experiment")]["setting"] == "lab"
    assert "microscope" in out[acts.index("experiment")]["props"]


def test_then_is_not_exam():
    # "thì" / "hơn thì" bỏ dấu thành "thi" / "on thi"
    for line in ["Hoàng hôn thì ánh sáng ngả đỏ", "Khỏi bệnh rồi thì vươn vai"]:
        assert "study" not in acting.keyword_actions(line), line
    assert "study" in acting.keyword_actions("Sắp thi rồi mà chưa ôn thi")
    # "vì sao" (nghĩ) đứng trước trong câu nhưng "sốt" cụ thể hơn
    out = acting.direct(rows(["Vì sao trẻ hay sốt về đêm?", "Ai cũng từng như vậy."]), False)
    assert out[0]["action"] == "sick"


def test_money_catalog_and_keywords():
    for a in ["count_money", "pay", "budget", "invest", "piggy"]:
        assert a in acting.ACTIONS
    cases = {
        "Nhận lương xong mình đếm tiền ngay": "count_money",
        "Ra chợ mặc cả từng nghìn": "pay",
        "Chia lương vào ba cái hũ": "budget",
        "Đầu tư cổ phiếu cần kiên nhẫn": "invest",
        "Hồi nhỏ ai cũng có ống heo": "piggy",
    }
    for line, action in cases.items():
        assert action in acting.keyword_actions(line), line
    # bỏ dấu dễ nhầm: "lượng", "hư", "dấu từ"
    for line, action in {
        "Chất lượng ngủ quan trọng": "count_money",
        "Đồ chơi bị hư rồi": "budget",
        "Đánh dấu từng bước": "invest",
    }.items():
        assert action not in acting.keyword_actions(line), line


def test_money_scenes_share_a_place():
    lines = [
        "Lương về là tiêu hết thì làm sao?",
        "Hãy chia lương vào ba cái hũ ngay khi nhận.",
        "Năm mươi phần trăm cho chi tiêu thiết yếu.",
        "Ba mươi phần trăm cho điều bạn thích.",
        "Hai mươi phần trăm để dành và đầu tư.",
        "Bạn đã thử cách này chưa?",
    ]
    out = acting.direct(rows(lines), has_product=False, topic="Chia lương")
    settings = {o["setting"] for o in out}
    assert "studio" not in settings, out
    assert "jars" in out[1]["props"]
    report = vm.check(
        [{"narration": line, "acting": a} for line, a in zip(lines, out, strict=True)],
        topic="Chia lương",
        specs=acting.ACTIONS,
    )
    assert not report["problems"], report["problems"]


def test_action_home_needs_two_concrete_scenes():
    specs = acting.ACTIONS
    assert vm.action_home([{"action": "budget"}], specs) is None
    assert vm.action_home([{"action": "think"}, {"action": "think"}], specs) is None
    assert vm.action_home([{"action": "harvest"}, {"action": "harvest"}], specs) == "rice_field"
