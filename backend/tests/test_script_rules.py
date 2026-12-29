"""Quy chế kịch bản: kịch bản mẫu tốt / dở (có cả chuyện nghề hầu vua và xe tăng 30/4).

Đếm bản tốt bị đánh trượt và bản dở lọt qua; cả hai phải bằng 0.
"""

import pytest

from reelaff.ideas.script_rules import (
    arrange,
    check,
    merge_fixed,
    rules_fix,
    strip_greeting,
)

ROYAL_SRC = (
    "Groom of the Stool là chức quan hầu vua Henry VIII đi vệ sinh. Người giữ chức thân cận vua "
    "nhất, giữ tiền riêng và bí mật. Henry Norris giữ chức này, bị xử tử năm 1536."
)
TANK_SRC = (
    "Trưa 30/4/1975 xe tăng 843 tới cổng phụ Dinh Độc Lập và bị kẹt; xe 390 húc đổ cổng chính. "
    "Năm 2012 hai xe được công nhận bảo vật quốc gia. Hai tổ lái tranh luận nhiều năm."
)
NEXT_TANK = "Tổ lái xe 843 kể lại vì sao xe bị kẹt ở cổng phụ."

ROYAL_GOOD = [
    "Vua Henry VIII có người hầu chuyên lau chùi sau khi vua đi vệ sinh.",
    "Chức đó tên là Groom of the Stool, quan hầu phòng vệ sinh.",
    "Nghe như việc hèn mọn, nhưng người giữ chức này lại thân cận vua nhất.",
    "Họ được nghe chuyện riêng, giữ tiền riêng và cả bí mật của nhà vua.",
    "Vì vậy chức này thường trao cho quý tộc mà vua tin tuyệt đối.",
    "Henry Norris từng giữ chức đó nhiều năm.",
    "Nhưng năm 1536, chính ông bị xử tử vì bị buộc tội phản bội.",
    "Thân cận nhất hoá ra lại nguy hiểm nhất?",
]
TANK_GOOD = [
    "Chiếc xe tăng húc đổ cổng Dinh Độc Lập không phải chiếc tới đầu tiên.",
    "Trưa 30/4/1975, nhiều xe tăng cùng lao về Dinh Độc Lập.",
    "Xe 390 húc đổ cổng chính, hình ảnh ai cũng nhớ.",
    "Nhưng trước đó ít phút, xe 843 đã tới cổng phụ.",
    "Xe 843 bị kẹt lại, nên xe 390 vào trước.",
    "Năm 2012, cả hai xe được công nhận là bảo vật quốc gia.",
    "Vậy bức ảnh nổi tiếng chụp chiếc xe nào?",
]


def plan(payoff: int, quote: str, ending: str, kind="mystery", tensions=None, n=8):
    tensions = tensions or [2, 2, 3, 3, 4, 4, 5, 3][:n]
    return {
        "hooks": [
            {
                "type": kind,
                "text": "a",
                "promise": "p",
                "payoff_scene": payoff,
                "payoff_quote": quote,
            },
            {
                "type": "question",
                "text": "b",
                "promise": "p",
                "payoff_scene": payoff,
                "payoff_quote": quote,
            },
            {
                "type": "number",
                "text": "c",
                "promise": "p",
                "payoff_scene": payoff,
                "payoff_quote": quote,
            },
        ],
        "chosen": 0,
        "beats": [
            {"scene": i + 1, "type": "new_info", "new_info": f"ý {i}", "tension": t}
            for i, t in enumerate(tensions)
        ],
        "ending": {"type": "standalone", "line": ending},
    }


GOOD = {
    "hầu vua (tốt)": dict(lines=ROYAL_GOOD, source=ROYAL_SRC),
    "hầu vua có khai báo": dict(
        lines=ROYAL_GOOD,
        source=ROYAL_SRC,
        plan=plan(7, "chính ông bị xử tử", "Thân cận nhất hoá ra lại nguy hiểm nhất?"),
    ),
    "xe tăng (tốt)": dict(lines=TANK_GOOD, source=TANK_SRC, serious=True),
    "xe tăng có khai báo": dict(
        lines=TANK_GOOD,
        source=TANK_SRC,
        serious=True,
        plan=plan(4, "xe 843 đã tới cổng phụ", "Vậy bức ảnh nổi tiếng chụp chiếc xe nào?", n=7),
    ),
    "xe tăng, tập 1 có phần sau": dict(
        lines=TANK_GOOD[:6] + ["Nhưng vì sao xe 843 lại kẹt ở cổng phụ đúng lúc đó?"],
        source=TANK_SRC,
        serious=True,
        fmt="episode",
        next_outline=NEXT_TANK,
    ),
    "xe tăng, tập cuối": dict(
        lines=TANK_GOOD[:6]
        + ["Từ đó, hai chiếc xe cùng nằm trong bảo tàng, cuộc tranh luận khép lại."],
        source=TANK_SRC,
        serious=True,
        fmt="final",
    ),
    "kết bằng chi tiết gợi tò mò": dict(
        lines=TANK_GOOD[:6] + ["Chiếc xe 390 hiện vẫn nổ máy được trong Bảo tàng Lịch sử Quân sự."],
        source=TANK_SRC,
        serious=True,
    ),
    "sản phẩm, có link ở cuối": dict(
        lines=[
            "Bình giữ nhiệt 500ml mà giữ lạnh tới 24 giờ?",
            "Theo mô tả, thân bình làm từ inox 304.",
            "Nắp kín có gioăng, lật ngược không rò nước.",
            "Quai xách gắn liền nắp, mang đi làm tiện.",
            "Giữ lạnh 24 giờ là con số hãng công bố, nên thử với đá viên.",
            "Bạn mang nước đi làm bằng bình gì?",
            "Link ở bình luận đầu tiên nha!",
        ],
        source="Bình giữ nhiệt inox 304 500ml giữ lạnh 24 giờ, nắp kín có gioăng, quai xách.",
    ),
    "mẹo ngủ trưa": dict(
        lines=[
            "Ngủ trưa quá 30 phút làm bạn mệt hơn.",
            "Lúc đó cơ thể đã vào giấc sâu.",
            "Bị đánh thức giữa giấc sâu nên đầu óc nặng nề.",
            "Đặt báo thức 20 phút trước khi nằm.",
            "Nằm nghiêng bên phải để dễ thở hơn.",
            "Uống một ngụm nước ngay khi dậy.",
            "Bạn thường ngủ trưa bao nhiêu phút?",
            "Theo dõi Vẹt Biết Hết để xem thêm nha!",
        ],
        topic="Mẹo ngủ trưa",
    ),
    "câu quen thuộc của kênh đứng sau câu mở đầu": dict(
        lines=[TANK_GOOD[0], "Vẹt biết hết nè!", *TANK_GOOD[1:]],
        source=TANK_SRC,
        serious=True,
        greetings=("Vẹt biết hết nè!",),
    ),
    "câu hỏi mở đầu được trả lời ở nửa sau": dict(
        lines=[
            "Vì sao mèo hay ngủ tới 16 tiếng mỗi ngày?",
            "Tổ tiên của mèo là thợ săn đêm.",
            "Một cú vồ mồi tốn rất nhiều sức.",
            "Mèo nhà vẫn giữ nhịp sống đó dù không cần săn.",
            "Ngủ nhiều là cách mèo dành sức cho cú vồ tiếp theo.",
            "Mèo nhà bạn ngủ mấy tiếng một ngày?",
        ],
        topic="Mèo ngủ nhiều",
    ),
}

BAD = {
    "chào trước câu mở đầu": dict(
        lines=["Xin chào các bạn, hôm nay mình kể chuyện nghề hầu vua.", *ROYAL_GOOD[1:]],
        source=ROYAL_SRC,
        parts={"hook"},
    ),
    "hầu vua: bản luật dự phòng của video thử": dict(
        lines=[
            "Vẹt biết hết nè!",
            "Chuyện nghề hầu vua đi vệ sinh — nghe tưởng đùa mà có thật.",
            "Nhân vật chính trong chuyện này: Henry, Groom, Stool.",
            "Ít ai biết hậu trường của nghề hầu vua đi vệ sinh.",
            "Đoạn kết mới là chỗ bất ngờ nhất.",
            "Theo dõi Vẹt Biết Hết để xem thêm nha!",
        ],
        source=ROYAL_SRC,
        greetings=("Vẹt biết hết nè!",),
        parts={"hook", "ending"},
    ),
    "xe tăng: gợi ý cũ “Que đây!”": dict(
        lines=["Que đây! Lịch sử có nhầm lẫn về chiếc xe tăng húc cổng.", *TANK_GOOD[1:]],
        source=TANK_SRC,
        serious=True,
        names=("Que",),
        parts={"hook"},
    ),
    "câu mở đầu quá dài": dict(
        lines=[
            "Có một câu chuyện lịch sử rất dài mà ít người biết về những chiếc xe tăng trong ngày "
            "30/4/1975 tại Sài Gòn năm ấy.",
            *TANK_GOOD[1:],
        ],
        source=TANK_SRC,
        serious=True,
        parts={"hook"},
    ),
    "câu mở đầu chung chung": dict(
        lines=["Đây là một điều rất thú vị mà bạn nên nghe.", *ROYAL_GOOD[1:]],
        source=ROYAL_SRC,
        parts={"hook"},
    ),
    "xin like / share": dict(
        lines=[*ROYAL_GOOD, "Nhớ like và share video cho bạn bè nha!"],
        source=ROYAL_SRC,
        parts={"banned"},
    ),
    "bình luận chữ X": dict(
        lines=[*ROYAL_GOOD[:-1], "Bình luận chữ CÓ nếu muốn nghe phần 2!"],
        source=ROYAL_SRC,
        parts={"banned", "ending"},
    ),
    "nhử xem đến cuối": dict(
        lines=["Xem đến cuối video để biết sự thật về Henry Norris!", *ROYAL_GOOD[1:]],
        source=ROYAL_SRC,
        parts={"banned"},
    ),
    "tập có phần sau chỉ hẹn chung chung": dict(
        lines=[*TANK_GOOD[:6], "Đón xem phần sau nhé!"],
        source=TANK_SRC,
        serious=True,
        fmt="episode",
        next_outline=NEXT_TANK,
        parts={"ending"},
    ),
    "video lẻ hứa phần sau": dict(
        lines=[*TANK_GOOD[:6], "Phần sau mình kể tiếp chuyện tổ lái nha!"],
        source=TANK_SRC,
        serious=True,
        parts={"ending"},
    ),
    "tập cuối vẫn nhử tập sau": dict(
        lines=[*TANK_GOOD[:6], "Tập sau còn bất ngờ hơn!"],
        source=TANK_SRC,
        serious=True,
        fmt="final",
        parts={"ending"},
    ),
    "câu mở đầu nói số không có trong nội dung": dict(
        lines=["Henry Norris bị xử tử năm 1540 vì một chiếc chậu.", *ROYAL_GOOD[1:]],
        source=ROYAL_SRC,
        parts={"hook"},
    ),
    "AI khai trả lời quá sớm": dict(
        lines=ROYAL_GOOD,
        source=ROYAL_SRC,
        plan=plan(2, "Groom of the Stool", "Thân cận nhất hoá ra lại nguy hiểm nhất?"),
        parts={"payoff"},
    ),
    "AI trích câu không có trong cảnh": dict(
        lines=ROYAL_GOOD,
        source=ROYAL_SRC,
        plan=plan(7, "nhà vua tha bổng ông", "Thân cận nhất hoá ra lại nguy hiểm nhất?"),
        parts={"payoff"},
    ),
    "giật gân về cái chết": dict(
        lines=[*TANK_GOOD[:3], "Cảnh chết thảm kinh hoàng nhất ngày 30/4.", *TANK_GOOD[3:]],
        source=TANK_SRC,
        serious=True,
        parts={"facts"},
    ),
    "kết bằng câu hỏi chung chung": dict(
        lines=[*ROYAL_GOOD[:-1], "Bạn thấy sao?"],
        source=ROYAL_SRC,
        parts={"ending"},
    ),
    "câu hỏi mở đầu không được trả lời": dict(
        lines=[
            "Vì sao vua Henry VIII sợ bị đầu độc?",
            "Groom of the Stool là chức quan hầu phòng vệ sinh.",
            "Người giữ chức này giữ tiền riêng của nhà vua.",
            "Họ được chọn từ các gia đình quý tộc.",
            "Chức này tồn tại tới thế kỷ 19.",
            "Ngày nay nó chỉ còn là chuyện lạ trong sách sử, phải không?",
        ],
        source=ROYAL_SRC + " Chức này tồn tại tới thế kỷ 19.",
        parts={"payoff"},
    ),
    "câu sáo rỗng": dict(
        lines=["Trong thế giới hiện đại ngày nay, ai cũng bận rộn.", *ROYAL_GOOD[1:]],
        source=ROYAL_SRC,
        parts={"banned"},
    ),
}


def _check(case: dict):
    c = {k: v for k, v in case.items() if k not in ("lines", "parts")}
    return check(case["lines"], **c)


def test_fixture_counts_no_false_results():
    assert len(GOOD) + len(BAD) >= 20
    wrongly_failed = {k: _check(c).summary() for k, c in GOOD.items() if not _check(c).ok}
    wrongly_passed = [k for k, c in BAD.items() if _check(c).ok]
    print(
        f"\n{len(GOOD)} tốt, {len(BAD)} dở; "
        f"đánh trượt nhầm {len(wrongly_failed)}, lọt nhầm {len(wrongly_passed)}"
    )
    assert wrongly_failed == {}
    assert wrongly_passed == []


@pytest.mark.parametrize("name", list(BAD))
def test_bad_scripts_fail_for_the_right_reason(name):
    case = BAD[name]
    v = _check(case)
    assert not v.ok
    found = {p.part for p in v.problems}
    assert case["parts"] <= found, (found, v.summary())
    # luôn chỉ ra đúng câu và lý do
    assert all(p.reason for p in v.problems)


def test_greeting_fix_and_catchphrase_after_hook():
    # gợi ý một bấm cho bản nháp xe tăng: bỏ lời chào, mở bằng nội dung
    assert strip_greeting("Que đây! Lịch sử có nhầm lẫn về chiếc xe tăng.", ("Que",)) == (
        "Lịch sử có nhầm lẫn về chiếc xe tăng."
    )
    assert strip_greeting("Vẹt Vàng đây! Xe 390 húc cổng.", ("Vẹt",)) == "Xe 390 húc cổng."
    assert strip_greeting("Xe 390 húc cổng chính.", ("Que",)) == "Xe 390 húc cổng chính."
    assert arrange(["Vẹt biết hết nè!", "Xe 390 húc cổng.", "Ý hai."], "Vẹt biết hết nè!") == [
        "Xe 390 húc cổng.",
        "Vẹt biết hết nè!",
        "Ý hai.",
    ]
    fixed = rules_fix(
        ["Vẹt biết hết nè!", "Xe 390 húc cổng.", "Nhớ like và share nha!", "Ý cuối?"],
        opening="Vẹt biết hết nè!",
    )
    assert fixed == ["Xe 390 húc cổng.", "Vẹt biết hết nè!", "Ý cuối?"]


def test_merge_only_failing_scenes():
    v = _check(BAD["kết bằng câu hỏi chung chung"])
    new = ["X"] * len(ROYAL_GOOD)
    merged = merge_fixed([*ROYAL_GOOD[:-1], "Bạn thấy sao?"], new, v)
    assert merged[:-1] == ROYAL_GOOD[:-1] and merged[-1] == "X"


def test_real_audio_length_overrides_estimate():
    lines = ROYAL_GOOD
    assert check(lines, source=ROYAL_SRC, durations=[2.8] + [3.0] * 7).ok
    v = check(lines, source=ROYAL_SRC, durations=[4.6] + [3.0] * 7)
    assert not v.ok and "đo từ giọng đọc" in v.problems[0].reason


def test_hook_type_repeat_is_a_warning():
    v = check(
        ROYAL_GOOD,
        source=ROYAL_SRC,
        plan=plan(7, "chính ông bị xử tử", "Thân cận nhất hoá ra lại nguy hiểm nhất?"),
        recent_hook_types=("mystery",),
    )
    assert v.ok and any("Cùng kiểu mở đầu" in w.reason for w in v.warnings)
