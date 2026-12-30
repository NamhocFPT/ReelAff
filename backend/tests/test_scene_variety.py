"""Cảnh đa dạng hơn mà vẫn khớp lời: nền nhẹ hợp cả video, không kéo nơi chốn trong video liệt kê,
"tắm nắng" là ngoài trời, hành động chung tối đa 2 lần,
cụ thể trước chung, không lặp video trước."""

from reelaff.storyboard import acting
from reelaff.storyboard import visual_match as vm


def rows(lines, template="story", **extra):
    out = []
    for i, x in enumerate(lines):
        role = "hook" if i == 0 else "cta" if i == len(lines) - 1 else "proof"
        out.append(
            {"narration": x, "caption": "", "visual": "", "role": role, "template": template}
        )
    for i, a in extra.get("ai", {}).items():
        out[i]["acting"] = a
    return out


EXAM = [
    "Sắp thi mà học mãi không vào?",
    "Thứ nhất, ra ngoài tắm nắng nhẹ giúp giải tỏa lo âu.",
    "Thứ hai, chia bài thành từng phần nhỏ hai mươi lăm phút.",
    "Thứ ba, tự kiểm tra bằng câu hỏi thay vì đọc lại.",
    "Cuối cùng, làm đề thi cũ để quen dạng bài.",
    "Môn nào làm bạn lo nhất mùa thi này?",
]


def test_sunbathing_is_outdoors_not_bathroom():
    assert vm.named_stage("Ra ngoài tắm nắng nhẹ") == "outdoor"
    assert vm.named_stage("Tắm biển buổi sáng") == "beach"
    assert vm.named_stage("Tắm xong lau khô người") == "bathroom"


def test_list_video_does_not_carry_place_to_next_point():
    assert vm.is_list(EXAM)
    out = acting.direct(rows(EXAM), has_product=False, topic="Mẹo ôn thi")
    assert out[1]["setting"] == "outdoor"
    assert all(o["setting"] != "outdoor" for o in out[2:])


def test_night_is_only_the_line_that_says_so():
    lines = [
        "Tập mãi không lên cơ?",
        "Thức khuya liên tục làm sụt hormone.",
        "Dùng mức tạ quá nhẹ thì cơ không lớn.",
        "Ăn thiếu đạm cũng vậy.",
    ]
    out = acting.direct(rows(lines), has_product=False)
    assert out[1]["setting"] == "night"
    assert all(o["setting"] != "night" for o in out[2:])


def test_ai_soft_stage_kept_when_it_fits_the_video_but_not_loud_ones():
    ai = {
        2: {"action": "study", "setting": "classroom"},
        3: {"action": "think", "setting": "palace"},
    }
    out = acting.direct(rows(EXAM, ai=ai), has_product=False, topic="Mẹo ôn thi")
    assert out[2]["setting"] == "classroom"  # lời không gọi tên lớp, nhưng cả video nói chuyện thi
    assert out[3]["setting"] != "palace"  # cung điện phải được chính câu nói tới
    # kiểm "Khớp nội dung" chấp nhận đúng như lúc chọn
    scenes = [{"narration": x, "acting": a} for x, a in zip(EXAM, out, strict=True)]
    assert vm.check(scenes, "Mẹo ôn thi", acting.ACTIONS)["problems"] == []


def test_ai_soft_stage_dropped_when_video_never_mentions_it():
    lines = ["Vì sao nước biển mặn?", "Sông chở muối ra biển.", "Muối ở lại.", "Bạn nếm thử chưa?"]
    out = acting.direct(rows(lines, ai={1: {"action": "think", "setting": "kitchen"}}), False)
    assert out[1]["setting"] != "kitchen"


def test_generic_action_at_most_twice_per_video():
    lines = [f"Câu thứ {i} nói chung chung không có gì cụ thể." for i in range(10)]
    out = acting.direct(rows(lines), has_product=False)
    acts = [o["action"] for o in out]
    for a in acting.GENERIC:
        assert acts.count(a) <= 2, acts
    assert all(x != y for x, y in zip(acts, acts[1:], strict=False))


def test_concrete_line_beats_generic_ai_choice():
    lines = ["Sáng nay thế nào?", "Vào bếp nấu ăn cho cả nhà.", "Xong rồi.", "Bạn nấu món gì?"]
    out = acting.direct(rows(lines, ai={1: {"action": "think"}}), has_product=False)
    assert out[1]["action"] == "cook"


def test_next_video_avoids_previous_generic_set():
    lines = ["Câu một.", "Câu hai.", "Câu ba.", "Câu bốn."]
    first = [o["action"] for o in acting.direct(rows(lines), has_product=False)]
    second = [o["action"] for o in acting.direct(rows(lines), False, recent=tuple(first))]
    assert set(second) != set(first)
