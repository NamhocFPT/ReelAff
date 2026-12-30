"""Cảnh khớp nội dung + chuyển cảnh theo mạch (bằng code, không AI)."""

from reelaff.storyboard import visual_match as vm
from reelaff.storyboard.acting import ACTIONS, direct, plan_transitions

# (lời cảnh, chủ đề video, hoạt cảnh đang có, các thẻ đáng bị đánh dấu)
FIXTURES: list[tuple[str, str, dict, set[str]]] = [
    # Ví dụ của chủ dự án: nhà vua, nhà vệ sinh của vua, vụ kiện vì nắp lon
    ("Nhà vua ngồi trên ngai vàng giữa triều đình.", "", {"action": "rule"}, set()),
    ("Người hầu đứng chờ ngoài cửa.", "", {"action": "tell", "costume": "crown"}, {"crown"}),
    ("Nghề hầu vua đi vệ sinh có thật.", "", {"action": "toilet"}, set()),
    ("Anh ta kiện hãng nước ngọt vì cái nắp lon.", "", {"action": "judge"}, set()),
    (
        "Anh ta bật nắp lon và bị đứt tay.",
        "",
        {"action": "judge"},
        {"courtroom", "gavel", "scales"},
    ),
    ("Anh ta bật nắp lon và bị đứt tay.", "", {"action": "open_can"}, set()),
    ("Phiên tòa xử vụ kiện kéo dài ba tháng.", "", {"action": "judge"}, set()),
    # Chủ đề cả video cho phép đạo cụ / nơi chốn (nhà vệ sinh của vua)
    ("Ông ấy ngồi xuống chờ.", "Nghề hầu vua đi vệ sinh", {"action": "toilet"}, set()),
    # Từ bỏ dấu dễ nhầm: "vừa" không phải "vua", "mua" không phải "mưa"
    ("Tôi vừa về tới nhà.", "", {"action": "rule"}, {"palace", "throne", "crown"}),
    ("Mua ngay hôm nay.", "", {"action": "umbrella"}, {"rain", "umbrella"}),
    ("Hôm nay trời mưa to quá.", "", {"action": "umbrella"}, set()),
    # AI / người dùng chọn hình lời không nói tới
    ("Một ngày bận rộn.", "", {"action": "work"}, {"office", "desk", "laptop"}),
    ("Nhân vật chính là một viên quan.", "", {"action": "eat"}, {"kitchen", "food"}),
    ("Ông lão đọc cuốn nhật ký cũ.", "", {"action": "read"}, {"living_room"}),
    ("Tiết kiệm 50k mỗi ngày.", "", {"action": "save_money"}, {"living_room"}),
    ("Cánh cổng đổ sập.", "", {"action": "gate_fall"}, {"street"}),
    # Đúng cả: không báo nhầm
    ("Bin tìm thấy chìa khoá dưới gốc bàng.", "", {"action": "tell", "setting": "outdoor"}, set()),
    ("Cô ấy ngủ một giấc thật dài.", "", {"action": "sleep"}, set()),
    ("Ăn mừng chiến thắng!", "", {"action": "celebrate"}, set()),
    ("Đi biển phơi nắng thật đã.", "", {"action": "sunbathe"}, set()),
]


def _flags(line: str, topic: str, acting: dict) -> set[str]:
    out = vm.check([{"narration": line, "acting": acting}], topic, ACTIONS)
    return {p["tag"] for p in out["problems"]}


def score():
    """(đúng, báo nhầm, bỏ sót) trên bộ mẫu."""
    hit = false_alarm = missed = 0
    for line, topic, acting, want in FIXTURES:
        got = _flags(line, topic, acting)
        hit += len(got & want)
        false_alarm += len(got - want)
        missed += len(want - got)
    return hit, false_alarm, missed


def test_fixture_count_and_owner_examples():
    assert len(FIXTURES) >= 15
    lines = " ".join(f[0] for f in FIXTURES)
    assert "vua" in lines and "nắp lon" in lines and "vệ sinh" in lines


def test_each_fixture_flags_exactly_the_mismatches():
    for line, topic, acting, want in FIXTURES:
        assert _flags(line, topic, acting) == want, (line, acting)
    hit, false_alarm, missed = score()
    assert (false_alarm, missed) == (0, 0) and hit == sum(len(f[3]) for f in FIXTURES)


def test_flag_says_tag_and_reason():
    out = vm.check(
        [{"narration": "Người hầu đứng chờ ngoài cửa.", "acting": {"action": "rule"}}], "", ACTIONS
    )
    reasons = [p["reason"] for p in out["problems"]]
    assert any("vương miện" in r and "crown" in r for r in reasons)
    assert all(p["gate"] and p["index"] == 0 and p["part"] == "visual" for p in out["problems"])


def test_planner_never_invents_props_for_any_fixture():
    """Bộ chọn hoạt cảnh theo luật: hình nào vẽ ra cũng phải qua được kiểm khớp nội dung."""
    rows = [{"narration": f[0], "role": "proof", "template": "classic"} for f in FIXTURES]
    for story in (False, True):
        out = direct(rows, has_product=not story, topic="")
        scenes = [
            {"narration": r["narration"], "acting": a} for r, a in zip(rows, out, strict=True)
        ]
        assert vm.check(scenes, "", ACTIONS)["problems"] == []


def test_planner_draws_what_the_line_names():
    rows = [
        {"narration": t, "role": "proof", "template": "classic"}
        for t in (
            "Ngày xưa có một ông vua rất sợ bóng tối.",
            "Năm 2019, một người kiện hãng nước ngọt vì cái nắp lon.",
            "Anh ta bật nắp lon và bị đứt tay.",
            "Người hầu phải theo vua vào nhà vệ sinh.",
        )
    ]
    out = direct(rows, has_product=False)
    assert out[0]["costume"] == "crown" and out[0]["setting"] == "palace"
    assert "throne" in out[0]["props"]
    assert out[1]["setting"] == "courtroom" and "gavel" in out[1]["props"]
    assert out[2]["props"] == ["can"]
    assert out[3]["action"] == "toilet" and out[3]["setting"] == "bathroom"


def test_neutral_scene_stays_at_the_named_place():
    rows = [
        {"narration": t, "role": "proof", "template": "classic"}
        for t in ("Phiên tòa bắt đầu lúc tám giờ.", "Mọi người im lặng chờ đợi.")
    ]
    out = direct(rows, has_product=False)
    assert out[0]["setting"] == "courtroom" and out[1]["setting"] == "courtroom"
    # Không đánh dấu: nơi chốn được gọi tên ở câu trước và giữ tới khi đổi
    scenes = [{"narration": r["narration"], "acting": a} for r, a in zip(rows, out, strict=True)]
    assert vm.check(scenes, "", ACTIONS)["problems"] == []


def test_transitions_follow_the_story():
    rows = [
        {"narration": "Ngày xưa có một ông vua rất sợ bóng tối.", "role": "hook"},
        {"narration": "Ông bắt người hầu canh cửa cả đêm.", "role": "proof"},
        {"narration": "Năm 2019, một người kiện hãng nước ngọt.", "role": "proof"},
        {"narration": "Phiên tòa kéo dài ba tháng.", "role": "proof"},
        {"narration": "Thẩm phán đọc bản án.", "role": "proof"},
    ]
    acts = direct([r | {"template": "classic"} for r in rows], has_product=False)
    tr = plan_transitions(rows, acts)
    assert tr[0] == "cut"
    assert tr[2] == "fade"  # đổi thời gian -> mờ qua đen
    assert tr[3] == "cut"  # cùng phiên toà -> cắt thẳng
    assert set(tr) <= {"cut", "slide", "fade", "zoom"}


def test_place_change_slides():
    a = {"setting": "palace"}
    b = {"setting": "courtroom"}
    assert vm.transition_for(a, b, "Ở một nơi khác", False, False) == "slide"
    assert vm.transition_for(a, a, "Ông nói tiếp", False, False) == "cut"
    assert vm.transition_for(a, a, "Hôm sau ông lại tới", False, False) == "fade"


def test_twin_neighbour_scenes_are_flagged():
    same = {"action": "tell", "setting": "studio", "props": [], "camera": "zoom_in"}
    scenes = [
        {"narration": "Câu một.", "acting": same, "template": "classic", "transition": "cut"},
        {"narration": "Câu hai.", "acting": same, "template": "classic", "transition": "cut"},
        {"narration": "Câu ba.", "acting": same, "template": "classic", "transition": "slide"},
    ]
    w = vm.check(scenes, "", ACTIONS)["warnings"]
    assert [x["index"] for x in w] == [1] and not w[0]["gate"]
