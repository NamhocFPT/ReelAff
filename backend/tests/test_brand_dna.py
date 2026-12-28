"""Brand DNA: phân tích bài của bạn (có/không AI), lưu phiên bản, bật lại bản cũ, đưa vào prompt."""

from sqlmodel import Session

from reelaff.api.brand import get_kit
from reelaff.brand_dna import BrandDna, describe_dna, heuristic_dna
from reelaff.ideas.persona import persona_of
from reelaff.models import User
from tests.test_editor_pro import connect_fake_ai

POSTS = """Bạn có biết vì sao bình nước của bạn hay có mùi? 😱 Vẹt soi giúp nè.
Rửa bằng baking soda là xong. Lưu lại để dùng nha!

3 mẹo giữ đá lâu tan 🧊 Vẹt thử rồi mới nói.
Mẹo số 1 cực đơn giản. Link Vẹt để ở bình luận đầu tiên nha #vetbiethet #meovat

Có ai từng mua nhầm nồi chiên quá to chưa? 🤔 Vẹt soi giúp nè.
Chọn dung tích theo số người ăn. Lưu lại và chia sẻ cho bạn bè nha #vetbiethet https://x.y/z
"""


def test_heuristic_dna_counts_own_posts():
    dna, stats = heuristic_dna(POSTS)
    assert stats["posts"] == 3 and stats["emoji_per_post"] >= 1
    assert dna.emoji == "light" and dna.sentence_length == "short"
    assert "vẹt soi" in dna.vocabulary or "soi giúp" in dna.vocabulary
    assert any("câu hỏi" in h for h in dna.hook_styles)
    assert {"Mời xem link / hỏi thêm ở bình luận", "Nhắc lưu lại bài"} <= set(dna.cta_styles)
    assert "#vetbiethet" in dna.vocabulary
    assert "http" not in str(dna.model_dump())


def test_dna_validation_and_prompt_text():
    dna = BrandDna(
        tone_words=["hóm hỉnh", "hóm hỉnh", "thẳng thắn"],
        banned=["rẻ nhất"],
        palette=["#fad85d", "xanh", "#2BB673"],
        cta_styles=["Xem link https://a.b ở bình luận"],
        notes="Ghi chú www.x.com",
    )
    assert dna.tone_words == ["hóm hỉnh", "thẳng thắn"]
    assert dna.palette == ["#FAD85D", "#2BB673"]
    assert "http" not in dna.cta_styles[0] and "www" not in dna.notes
    text = describe_dna(dna)
    assert "Brand DNA" in text and "rẻ nhất" in text


def test_save_versions_activate_and_inject(auth_client):
    c = auth_client
    assert c.get("/api/brand/dna").json()["active"] is None
    a = c.put("/api/brand/dna", json={"dna": {"tone_words": ["hóm hỉnh"], "banned": ["siêu rẻ"]}})
    assert a.status_code == 200, a.text
    b = c.put(
        "/api/brand/dna",
        json={"dna": {"tone_words": ["điềm tĩnh"], "emoji": "none"}, "note": "Bớt emoji"},
    ).json()
    assert [v["number"] for v in b["versions"]] == [2, 1]
    assert b["active"]["tone_words"] == ["điềm tĩnh"] and "điềm tĩnh" in b["prompt_preview"]
    # lưu y hệt -> không tạo bản mới
    same = c.put("/api/brand/dna", json={"dna": b["active"], "note": "x"}).json()
    assert len(same["versions"]) == 2
    v1 = b["versions"][1]["id"]
    on = c.post(f"/api/brand/dna/versions/{v1}/activate").json()
    assert on["active"]["tone_words"] == ["hóm hỉnh"] and on["active_version_id"] == v1
    uid = c.get("/api/auth/me").json()["id"]
    with Session(c.app.state.engine) as s:
        persona = persona_of(get_kit(s, s.get(User, uid)))
    assert "hóm hỉnh" in persona.describe() and "siêu rẻ" in persona.avoid_words
    off = c.post("/api/brand/dna/off").json()
    assert off["active"] is None and len(off["versions"]) == 2
    assert c.post("/api/brand/dna/versions/99999/activate").status_code == 404


def test_analyze_without_and_with_ai(auth_client):
    c = auth_client
    r = c.post("/api/brand/dna/analyze", json={"posts": POSTS}).json()
    assert r["source"] == "rules" and r["stats"]["posts"] == 3 and r["dna"]["emoji"] == "light"
    assert c.get("/api/brand/dna").json()["versions"] == []  # chỉ là bản nháp

    class FakeLLM:
        provider = "gemini"

        def parse(self, system, prompt, schema, effort="medium"):
            assert "Vẹt soi giúp" in prompt and "http" not in prompt
            return schema(
                tone_words=["hóm hỉnh", "gần gũi"],
                hook_styles=["Câu hỏi gây tò mò: “Bạn có biết…?”"],
                banned=["cam kết"],
                emoji="light",
            )

    connect_fake_ai(c, FakeLLM())
    r = c.post("/api/brand/dna/analyze", json={"posts": POSTS}).json()
    assert r["source"] == "gemini" and r["dna"]["tone_words"] == ["hóm hỉnh", "gần gũi"]
    assert r["dna"]["vocabulary"]  # lấy từ phần đếm khi AI để trống
    assert r["estimate"]["input_tokens"] > 0
    assert c.post("/api/brand/dna/analyze", json={"posts": "ngắn"}).status_code == 422
