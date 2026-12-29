"""Viết nội dung chính: AI (giả) + mẫu dự phòng điền từ dữ liệu thật, luật giữ nguyên."""

from dataclasses import replace

from sqlmodel import Session

from reelaff.ai.llm import AIError
from reelaff.ideas.content import SLOT_LABEL
from reelaff.ideas.main_content import (
    FALLBACK_NOTE,
    MainOut,
    PointOut,
    SectionOut,
    ai_main,
    fix_names,
    rules_main,
)
from reelaff.ideas.persona import Persona
from reelaff.models import Product
from reelaff.storyboard.split import DISCLOSURE

PERSONA = Persona(avoid_words=("rẻ nhất",))


def product(**kw):
    base = dict(
        shopee_item_id="1",
        name="Bình giữ nhiệt inox 500ml (nhiều màu)",
        price=159000,
        rating=4.8,
        sales=1200,
        description="Giữ nóng 12 giờ; Inox 304; Nắp chống tràn, có quai xách",
        aff_link="https://s.shopee.vn/abc",
    )
    return Product(**{**base, **kw})


class FakeLLM:
    provider = "gemini"
    model = "fake"

    def __init__(self, out=None, error=None):
        self.out, self.error, self.calls = out, error, []

    def parse(self, system, prompt, schema, effort="medium"):
        self.calls.append((system, prompt, schema))
        if self.error:
            raise self.error
        return self.out


AI_OUT = MainOut(
    hook="Bình 500ml này giữ nóng được bao lâu?",
    points=[
        PointOut(title="Giữ nóng 12 giờ", detail="Theo mô tả, giữ nóng tới 12 giờ."),
        PointOut(title="Inox 304", detail="Lòng bình làm từ inox 304."),
        PointOut(title="Nắp chống tràn", detail="Có nắp chống tràn và quai xách."),
        PointOut(title="Giá", detail="Khoảng 159.000đ, rẻ nhất phân khúc."),
        PointOut(title="Thừa", detail="Ý thứ năm bị cắt ở độ dài vừa."),
    ],
    example="Mang theo đi làm, rót trà nóng lúc 3 giờ chiều.",
    tip="Mẹo: tráng nước nóng trước khi rót để giữ nhiệt lâu hơn.",
    cta="Link ở bình luận đầu tiên nha!",
    narration=[
        "Bình 500ml này giữ nóng được bao lâu?",
        "Theo mô tả, giữ nóng tới 12 giờ, xem link https://x.y nha.",
        "Lòng bình bằng inox 304.",
        "Mình đã dùng thử rồi, rất ổn.",
        "Mẹo: tráng nước nóng trước khi rót.",
        "Bấm mua ngay ở giỏ hàng!",
    ],
    caption="Bình giữ nhiệt cho dân văn phòng. Link ở bình luận nha",
    hashtags=["binhgiunhiet", "#vanphong"],
)


def test_ai_main_full_structure_and_guardrails():
    llm = FakeLLM(AI_OUT)
    c = ai_main(llm, PERSONA, product(), notes="Màu xanh rêu đẹp", length="medium", mode="auto")
    system, prompt, schema = llm.calls[0]
    assert schema is MainOut and "CHỈ dùng thông tin có trong dữ liệu" in system
    assert "CHẾ ĐỘ TỰ ĐỘNG" in system and "Màu xanh rêu đẹp" in prompt and "Inox 304" in prompt
    assert "đúng 4 ý chính" in prompt
    assert len(c.points) == 4 and c.source == "gemini"
    assert all("rẻ nhất" not in p.detail for p in c.points)  # từ cấm bị lọc
    text = "\n".join(c.narration)
    assert "http" not in text and "đã dùng thử" not in text  # không link, không bịa trải nghiệm
    assert "mua ngay" not in text.lower()
    # câu mở đầu đứng đầu, câu quen thuộc của kênh ngay sau (quy chế kịch bản)
    assert c.narration[1] == PERSONA.opening and c.narration[-1] == c.cta
    assert "bình luận" in c.cta  # lời mời link chỉ ở câu cuối
    assert c.first_comment.startswith("👉 Link sản phẩm: https://s.shopee.vn/abc")
    assert DISCLOSURE in c.first_comment and c.disclosure == DISCLOSURE
    assert "bình luận nha" not in c.caption.split("\n")[0] and "http" not in c.caption
    assert c.hashtags == ["#binhgiunhiet", "#vanphong"]
    out = c.out()
    assert out["script"] == text and out["seconds"] > 0 and out["slots"] == []


def test_rules_main_uses_real_product_data_and_notes():
    c = rules_main(PERSONA, product(), notes="Rửa được bằng máy rửa bát\nHợp đi học", length="long")
    details = [p.detail for p in c.points]
    assert "Giữ nóng 12 giờ" in details and "Inox 304" in details
    assert "Rửa được bằng máy rửa bát" in details
    assert len(c.points) == 5 and c.note == FALLBACK_NOTE and c.source == "rules"
    assert c.example == "Rửa được bằng máy rửa bát"  # ghi chú thật làm ví dụ
    script = "\n".join(c.narration)
    assert "giữ nóng 12 giờ" in script.lower() and "bình luận" in c.narration[-1]
    assert "Thứ nhất" in script and "Mẹo:" in script  # mẹo vẫn có chỗ trong lời đọc
    assert len(c.narration) <= 8


def test_rules_main_manual_slots_and_auto_neutral():
    bare = product(description="", rating=0, sales=0, price=0)
    manual = rules_main(PERSONA, bare, length="short")
    assert SLOT_LABEL in "\n".join(manual.narration)  # trải nghiệm thật để trống cho người dùng
    auto = rules_main(PERSONA, bare, length="short", mode="auto")
    assert "[" not in "\n".join(auto.narration)
    assert "Mình đã dùng" not in "\n".join(auto.narration)


def test_rules_main_topic_is_substantive_without_links():
    c = rules_main(PERSONA, None, topic="Ngủ trưa đúng cách", notes="Ngủ 20 phút là vừa")
    assert len(c.points) == 4 and c.points[0].detail == "Ngủ 20 phút là vừa"
    script = "\n".join(c.narration)
    assert "bình luận" not in script and "link" not in script.lower()
    assert "Theo dõi" in c.narration[-1] and c.first_comment == "" and c.disclosure == ""


# ---------- API ----------


def _product_id(client) -> int:
    uid = client.get("/api/auth/me").json()["id"]
    with Session(client.app.state.engine) as s:
        p = product(user_id=uid)
        s.add(p)
        s.commit()
        return p.id


def _connect_gemini(client):
    res = client.put(
        "/api/integrations/gemini", json={"secret": "AIzaFakeKeyForTests123", "force": True}
    )
    assert res.status_code == 200, res.text


def test_api_without_key_uses_fallback(auth_client):
    pid = _product_id(auth_client)
    res = auth_client.post("/api/writer/main", json={"product_id": pid, "length": "short"})
    assert res.status_code == 200, res.text
    d = res.json()
    assert d["source"] == "rules" and d["note"] == FALLBACK_NOTE and d["ai_error"] == ""
    assert len(d["points"]) == 3 and d["length_label"] == "Ngắn ~20 giây"
    assert d["first_comment"].startswith("👉 Link sản phẩm")
    assert auth_client.post("/api/writer/main", json={}).status_code == 422


def test_api_with_gemini_and_error_fallback(auth_client, gemini_box):
    pid = _product_id(auth_client)
    gemini_box["llm"] = FakeLLM(AI_OUT)
    _connect_gemini(auth_client)
    d = auth_client.post("/api/writer/main", json={"product_id": pid}).json()
    assert d["source"] == "gemini" and len(d["points"]) == 4 and d["ai_error"] == ""

    gemini_box["llm"] = FakeLLM(error=AIError("Dự án của khoá Gemini này chưa bật gói miễn phí"))
    d2 = auth_client.post("/api/writer/main", json={"product_id": pid}).json()
    assert d2["source"] == "rules" and "chưa bật gói miễn phí" in d2["ai_error"]


def test_api_rewrite_section(auth_client, gemini_box):
    d = auth_client.post("/api/writer/main", json={"topic": "Ngủ trưa"}).json()
    # Không khoá: lấy phương án khác của mẫu cho đúng phần đó
    r = auth_client.post(
        "/api/writer/rewrite",
        json={"topic": "Ngủ trưa", "content": d, "section": "hook", "variant": 1},
    ).json()
    assert r["hook"] != d["hook"] and r["points"] == d["points"]

    gemini_box["llm"] = FakeLLM(
        SectionOut(points=[PointOut(title="Đặt báo thức", detail="Báo thức sau 20 phút.")])
    )
    _connect_gemini(auth_client)
    r2 = auth_client.post(
        "/api/writer/rewrite",
        json={"topic": "Ngủ trưa", "content": d, "section": "points", "index": 1},
    ).json()
    assert r2["points"][1]["title"] == "Đặt báo thức"
    assert r2["points"][0] == d["points"][0] and r2["source"] == "gemini"


def test_fix_names_keeps_real_mascot_and_page_names():
    p = Persona()  # Vẹt / Vẹt Biết Hết
    assert (
        fix_names("Theo dõi Vẹt Vàng để đón xem thêm nhé!", p)
        == "Theo dõi Vẹt Biết Hết để đón xem thêm nhé!"
    )
    assert (
        fix_names("Vẹt Biết Hết nè! Vẹt Xanh Lá soi giúp bạn.", p)
        == "Vẹt Biết Hết nè! Vẹt soi giúp bạn."
    )
    assert fix_names("Vẹt chỉ bạn mẹo này", p) == "Vẹt chỉ bạn mẹo này"
    assert fix_names("Vẹt Vàng nói: Rửa nhẹ tay", p) == "Vẹt nói: Rửa nhẹ tay"
    host = replace(p, mascot_name="Mèo Mun", page_name="Nhà Mèo Mun")
    assert fix_names("Theo dõi Mèo Mun Béo nhé, Mèo Mun Béo kể bạn nghe", host) == (
        "Theo dõi Nhà Mèo Mun nhé, Mèo Mun kể bạn nghe"
    )


def test_ai_main_prompt_names_host_and_output_is_corrected():
    out = AI_OUT.model_copy(
        update={
            "caption": "Vẹt Vàng mách bạn 3 mẹo. Theo dõi Vẹt Vàng nhé!",
            "narration": [
                "Vẹt Vàng đây!",
                "Theo mô tả, giữ nóng tới 12 giờ.",
                "Link ở bình luận đầu tiên nha!",
            ],
        }
    )
    llm = FakeLLM(out)
    c = ai_main(llm, Persona(), product(), length="short", mode="manual")
    system = llm.calls[0][0]
    assert (
        "linh vật / người dẫn tên đúng là “Vẹt”" in system and "Fanpage là “Vẹt Biết Hết”" in system
    )
    everything = "\n".join([c.caption, *c.narration])
    assert "Vẹt Vàng" not in everything
    assert "Theo dõi Vẹt Biết Hết" in c.caption
