"""Kiểm "đúng chủ đề" (miễn phí): kịch bản lạc khỏi chủ đề / lời video mẫu thì Cần sửa."""

import pytest

from reelaff.ideas.script_rules import check, topic_drift

RICE_SRC = (
    "Anh nông dân cầm dao đi gặt lúa, cả xóm cười. Dao thẳng, sắc, nhà nào cũng có, sao không "
    "dùng? Nhưng thân lúa mảnh và mềm, đẩy dao vào, lúa rạp xuống né, cắt từng cây một. Ở Trung "
    "Quốc khoảng 10.000 năm trước, người ta gặt lúa bằng mảnh đá sắc, cắt từng bông. Lưỡi liềm "
    "cong, móc cả nắm thân, kéo về phía mình, răng cưa nhỏ cứa đứt hết. Ở Bắc Bộ, "
    "cái hái cắt được cả cụm năm "
    "mươi khóm. Giờ máy gặt lo gần hết, lúa đổ rạp sau bão, máy không vào được, lại cầm liềm."
)
RICE_TOPIC = "Lịch sử công cụ gặt lúa qua các thời kỳ"

GYM = [
    "Tập mãi không lên cơ? Vì sao vậy?",
    "Nguyên nhân đầu tiên là ăn uống thiếu protein khiến cơ không có nguyên liệu để phát triển.",
    "Thứ hai, thức khuya liên tục làm sụt giảm hormone tăng trưởng trong lúc ngủ.",
    "Thứ ba, dùng mức tạ quá nhẹ không đủ sức ép để phá vỡ và tái tạo sợi cơ.",
    "Cuối cùng, cứ tập mãi một bài quen thuộc khiến cơ thể lờn và ngưng phát triển.",
    "Mẹo nhỏ là hãy tăng dần mức tạ và ghi chép lại khẩu phần ăn mỗi ngày.",
    "Theo dõi Vẹt Biết Hết để xem thêm nha!",
]
RICE_GOOD = [
    "Cầm dao đi gặt lúa, cả xóm cười anh nông dân!",
    "Thân lúa mềm, dao đẩy vào là lúa rạp xuống.",
    "Mười nghìn năm trước, người ta gặt bằng mảnh đá sắc, cắt từng bông.",
    "Rồi lưỡi liềm cong ra đời, móc cả nắm thân, răng cưa cứa đứt.",
    "Ở Bắc Bộ, cái hái cắt một lần cả cụm lúa.",
    "Ông bà bạn ngày xưa gặt bằng cái hái hay cái liềm?",
]
RICE_ANGLE = [  # góc kể khác, ít trùng câu nhưng vẫn đúng chủ đề
    "Vì sao cái liềm lại cong mà không thẳng như con dao?",
    "Bí mật nằm ở cách cây lúa đứng trên ruộng.",
    "Lưỡi cong ôm trọn một nắm thân rồi kéo về.",
    "Răng cưa nhỏ giúp cứa đứt mà không làm đổ bông.",
    "Máy gặt hiện đại cũng bắt chước đường cong ấy.",
    "Nhà bạn còn giữ chiếc liềm nào không?",
]
COFFEE = [
    "Uống cà phê lúc đói có hại không?",
    "Cà phê kích thích dạ dày tiết nhiều axit.",
    "Khi bụng rỗng, axit làm niêm mạc dạ dày khó chịu.",
    "Ăn nhẹ một lát bánh trước khi uống sẽ đỡ hơn.",
    "Cà phê sữa cũng dịu hơn cà phê đen.",
    "Bạn hay uống cà phê vào lúc nào?",
]
EXAM = [
    "Sắp thi mà học mãi không vào?",
    "Hãy chia bài thành từng phần nhỏ hai mươi lăm phút.",
    "Tự kiểm tra bằng câu hỏi thay vì đọc lại.",
    "Ngủ đủ giấc trước ngày thi để não ghi nhớ.",
    "Làm đề cũ để quen dạng bài.",
    "Môn nào làm bạn lo nhất mùa thi này?",
]
BOTTLE_SRC = (
    "Bình giữ nhiệt inox 304 dung tích 500ml, giữ nóng 12 giờ, giữ lạnh 24 giờ, nắp chống tràn, "
    "vỏ sơn tĩnh điện chống trầy, phù hợp mang đi học đi làm, rửa dễ, không mùi kim loại."
)
BOTTLE = [
    "Cà phê sáng nay vẫn nóng tới chiều nhờ chiếc bình này.",
    "Bình inox 304, giữ nóng 12 giờ, giữ lạnh 24 giờ.",
    "Nắp chống tràn, bỏ balo đi làm không lo đổ.",
    "Vỏ sơn tĩnh điện, va chạm không trầy.",
    "Rửa dễ, không có mùi kim loại.",
    "Bạn hay mang nước nóng hay nước lạnh?",
]
KING = [
    "Ngày xưa có người được trả lương cao chỉ để theo vua vào nhà vệ sinh.",
    "Vua nước Anh thời Tudor có một chức quan riêng lo việc này.",
    "Người hầu ấy mang khăn, nước và giữ bí mật sức khỏe của vua.",
    "Đổi lại, họ được ở gần vua hơn cả các quan lớn.",
    "Có người còn được phong tước nhờ công việc lạ lùng ấy.",
    "Bạn có nhận làm nghề này không?",
]
KING_SRC = (
    "Nghề hầu vua đi vệ sinh thời Tudor ở Anh: người hầu được gọi là Groom of the Stool, lo khăn, "
    "nước rửa, theo dõi sức khỏe của vua, được tin cậy, ở gần vua, có quyền lực và được phong tước."
)

# (tên, kịch bản, chủ đề, nguồn, có phải lạc chủ đề)
FIXTURES = [
    ("mẫu gặt lúa → kịch bản tăng cơ", GYM, RICE_TOPIC, RICE_SRC, True),
    ("mẫu gặt lúa → kịch bản gặt lúa", RICE_GOOD, RICE_TOPIC, RICE_SRC, False),
    ("mẫu gặt lúa → góc kể khác về liềm", RICE_ANGLE, RICE_TOPIC, RICE_SRC, False),
    ("chủ đề gặt lúa (không nguồn) → tăng cơ", GYM, RICE_TOPIC, "", True),
    ("chủ đề gặt lúa (không nguồn) → gặt lúa", RICE_GOOD, RICE_TOPIC, "", False),
    ("chủ đề tăng cơ → tăng cơ", GYM, "Tại sao tập mãi không lên cơ?", "", False),
    ("chủ đề cà phê → thi cử", EXAM, "Uống cà phê lúc đói có hại không", "", True),
    ("chủ đề cà phê → cà phê", COFFEE, "Uống cà phê lúc đói có hại không", "", False),
    ("chủ đề mẹo thi → thi cử", EXAM, "Mẹo ôn thi hiệu quả", "", False),
    ("chủ đề mẹo thi → cà phê", COFFEE, "Mẹo ôn thi hiệu quả", "", True),
    ("sản phẩm bình giữ nhiệt → đúng", BOTTLE, "Bình giữ nhiệt", BOTTLE_SRC, False),
    ("sản phẩm bình giữ nhiệt → tăng cơ", GYM, "Bình giữ nhiệt", BOTTLE_SRC, True),
    ("mẫu hầu vua → đúng", KING, "Nghề lạ: Hầu vua đi vệ sinh thời xưa", KING_SRC, False),
    ("mẫu hầu vua → gặt lúa", RICE_GOOD, "Nghề lạ: Hầu vua đi vệ sinh thời xưa", KING_SRC, True),
    ("không có chủ đề lẫn nguồn → bỏ qua", GYM, "", "", False),
]


@pytest.mark.parametrize(
    ("name", "lines", "topic", "source", "bad"), FIXTURES, ids=[f[0] for f in FIXTURES]
)
def test_fixture(name, lines, topic, source, bad):
    got = topic_drift(lines, topic, source, names=("Vẹt Biết Hết",))
    assert bool(got) is bad, (name, got)


def test_score_report():
    flagged = [f for f in FIXTURES if topic_drift(f[1], f[2], f[3], ("Vẹt Biết Hết",))]
    bad = [f for f in FIXTURES if f[4]]
    correct = [f for f in flagged if f[4]]
    false_alarm = [f for f in flagged if not f[4]]
    assert (len(correct), len(false_alarm), len(bad)) == (len(bad), 0, 6)


def test_gate_marks_needs_fix_with_reason():
    v = check(GYM, topic=RICE_TOPIC, source=RICE_SRC, names=("Vẹt Biết Hết",))
    p = next(p for p in v.problems if p.part == "topic")
    assert not v.ok and p.gate
    assert "Lạc chủ đề" in p.reason and "lúa" in p.reason and p.index is not None
    assert v.out()["problems"][0]["part_label"] == "Đúng chủ đề" or any(
        x["part_label"] == "Đúng chủ đề" for x in v.out()["problems"]
    )


def test_on_topic_passes_gate_part():
    v = check(RICE_GOOD, topic=RICE_TOPIC, source=RICE_SRC)
    assert not any(p.part == "topic" for p in v.problems)
