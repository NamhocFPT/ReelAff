"""Vẹt lên ý tưởng: hồ sơ kênh, ý tưởng / kịch bản (Claude giả lập + mẫu có sẵn), nháp bài đăng."""

import json
from datetime import timedelta
from unittest.mock import MagicMock

import httpx
from sqlmodel import Session, select

from reelaff.ideas.content import finalize_lines, find_slots, remove_slots
from reelaff.ideas.ideator import ClaudeIdeator, IdeaOut, IdeasOut, ScriptsOut, VariantOut
from reelaff.ideas.persona import DEFAULT_PILLARS, Persona
from reelaff.models import Idea, Product, StockAsset, Video, utcnow
from reelaff.storyboard.split import DISCLOSURE
from tests.test_storyboard import SCRIPT, product_id  # noqa: F401


def describe_product(client, pid, **fields):
    with Session(client.app.state.engine) as s:
        p = s.get(Product, pid)
        p.description = fields.get("description", "Hai lớp thép, nắp khoá chặt, giữ lạnh 12 giờ")
        p.rating, p.sales = 4.8, 1200
        for k, v in fields.items():
            setattr(p, k, v)
        s.add(p)
        s.commit()


def fake_claude(parsed, stop="end_turn"):
    client = MagicMock()
    client.beta.messages.parse.return_value = MagicMock(stop_reason=stop, parsed_output=parsed)
    return client


def use_claude(client, claude):
    client.app.state.ctx.ideator_factory = lambda _c=None: ClaudeIdeator(claude, "claude-opus-5-5")


# ---------- Hồ sơ kênh ----------


def test_channel_defaults_save_and_validation(auth_client):
    ch = auth_client.get("/api/brand/channel").json()
    assert ch["page_name"] == "Vẹt Biết Hết" and ch["mascot_name"] == "Vẹt"
    assert ch["pillars"] == list(DEFAULT_PILLARS) and ch["target_seconds"] == 18
    assert "bình luận" in ch["closing"] and ch["saved"] is False
    body = {**ch, "pillars": [" Vẹt soi giá ", "vẹt soi giá", "Hỏi Vẹt"], "default_voice": ""}
    body.pop("saved")
    saved = auth_client.put("/api/brand/channel", json=body).json()
    assert saved["pillars"] == ["Vẹt soi giá", "Hỏi Vẹt"] and saved["saved"] is True
    for bad, msg in (
        ({"closing": "Mua ngay nha!"}, "bình luận"),
        ({"closing": "Link ở bình luận https://s.shopee.vn/x"}, "Không ghi link"),
        ({"pillars": []}, "pillars"),
        ({"default_voice": "Giọng ca sĩ"}, "preset"),
        ({"target_seconds": 90}, "target_seconds"),
    ):
        res = auth_client.put("/api/brand/channel", json={**body, **bad})
        assert res.status_code == 422 and msg in res.text, (bad, res.text)
    # Bộ nhận diện và hồ sơ kênh dùng chung tên linh vật
    auth_client.put(
        "/api/brand",
        json={"mascot_name": "Vẹt Xanh", "color": "#2BB673", "accent": "#FAD85D"},
    )
    assert auth_client.get("/api/brand/channel").json()["mascot_name"] == "Vẹt Xanh"


# ---------- Ý tưởng: mẫu có sẵn + luật 14 ngày ----------


def test_ideas_without_key_use_templates_and_14_day_rule(auth_client, product_id):  # noqa: F811
    describe_product(auth_client, product_id)
    res = auth_client.post(f"/api/products/{product_id}/ideas", json={"count": 5})
    assert res.status_code == 201, res.text
    out = res.json()
    assert out["source"] == "rules" and out["source_label"] == "Mẫu có sẵn (chưa dùng AI)"
    ideas = out["ideas"]
    assert [i["pillar"] for i in ideas] == list(DEFAULT_PILLARS)
    for i in ideas:
        assert i["hook"] and i["templates"][0] == "hook" and i["templates"][-1] == "cta"
        assert "http" not in json.dumps(i) and i["status"] == "new"
    price = next(i for i in ideas if i["pillar"] == "Vẹt soi giá")
    assert "159.000đ" in price["hook"] and price["slots"]
    top = next(i for i in ideas if i["pillar"] == "Top 3 Vẹt chọn")
    assert "nắp khoá chặt" in top["angle"]  # lấy từ mô tả thật, không bịa
    assert len(auth_client.get(f"/api/ideas?product_id={product_id}").json()) == 5

    again = auth_client.post(f"/api/products/{product_id}/ideas")
    assert again.status_code == 409 and "14 ngày" in again.json()["detail"]

    skip = auth_client.patch(f"/api/ideas/{ideas[2]['id']}", json={"status": "skipped"})
    assert skip.json()["status"] == "skipped"
    one = auth_client.post(f"/api/products/{product_id}/ideas").json()
    assert [i["pillar"] for i in one["ideas"]] == ["Vẹt mách mẹo"]
    assert set(one["skipped_pillars"]) == set(DEFAULT_PILLARS) - {"Vẹt mách mẹo"}

    with Session(auth_client.app.state.engine) as s:  # ý tưởng cũ hơn 14 ngày thì được dùng lại
        for i in s.exec(select(Idea).where(Idea.pillar == "Vẹt soi giá")).all():
            i.created_at = utcnow() - timedelta(days=15)
            s.add(i)
        s.commit()
    later = auth_client.post(f"/api/products/{product_id}/ideas").json()
    assert [i["pillar"] for i in later["ideas"]] == ["Vẹt soi giá"]
    bad = auth_client.patch(f"/api/ideas/{ideas[0]['id']}", json={"status": "xong"})
    assert bad.status_code == 422


def test_ideas_only_for_own_products(auth_client, product_id):  # noqa: F811
    from tests.conftest import register

    auth_client.post("/api/auth/logout")
    register(auth_client, email="binh@example.com", name="Bình")
    assert auth_client.post(f"/api/products/{product_id}/ideas").status_code == 404
    assert auth_client.get("/api/ideas").json() == []


# ---------- Claude (giả lập) ----------


def test_claude_ideas_prompt_has_persona_and_guardrails(auth_client, product_id):  # noqa: F811
    describe_product(auth_client, product_id)
    claude = fake_claude(
        IdeasOut(
            ideas=[
                IdeaOut(
                    pillar="vẹt soi giá",
                    hook="159k cho bình này: đáng không? https://x.vn/a",
                    angle="Soi giá rẻ nhất thị trường",
                    why="Tò mò về giá",
                    templates=["san_pham", "khong_co", "diem_noi_bat"],
                    slots=["Bạn dùng bao lâu rồi?"],
                ),
                IdeaOut(
                    pillar="Vẹt soi giá", hook="Trùng", angle="", why="", templates=[], slots=[]
                ),
                IdeaOut(
                    pillar="Chủ đề lạ", hook="Lạc đề", angle="", why="", templates=[], slots=[]
                ),
                IdeaOut(
                    pillar="Đừng mua nếu…",
                    hook="Đừng mua nếu bạn hay quên rửa",
                    angle="Nói thật",
                    why="Tạo niềm tin",
                    templates=["hook", "van_de", "cta"],
                    slots=[],
                ),
            ]
        )
    )
    use_claude(auth_client, claude)
    out = auth_client.post(f"/api/products/{product_id}/ideas", json={"count": 5}).json()
    assert out["source"] == "claude" and out["ai_error"] is None
    ideas = out["ideas"]
    assert [i["pillar"] for i in ideas] == ["Vẹt soi giá", "Đừng mua nếu…"]
    first = ideas[0]
    assert "http" not in first["hook"] and "rẻ nhất" not in first["angle"]
    assert first["templates"] == ["hook", "san_pham", "diem_noi_bat", "cta"]
    assert all(i["source"] == "claude" for i in ideas)
    kw = claude.beta.messages.parse.call_args.kwargs
    assert kw["model"] == "claude-opus-5-5" and kw["fallbacks"] == "default"
    assert kw["output_format"] is IdeasOut
    system, prompt = kw["system"], kw["messages"][0]["content"]
    for text in (
        "Vẹt Biết Hết",
        "Vẹt biết hết nè!",
        "Không giả vờ",
        "ĐIỀN TRẢI NGHIỆM THẬT",
        DISCLOSURE,
    ):
        assert text in system, text
    assert "rẻ nhất" in system  # từ cấm của kênh
    assert "Hai lớp thép" in prompt and "Vẹt soi giá, Vẹt so sánh, Vẹt mách mẹo" in prompt


def test_claude_failure_falls_back_to_templates(auth_client, product_id):  # noqa: F811
    use_claude(auth_client, fake_claude(None, stop="refusal"))
    out = auth_client.post(f"/api/products/{product_id}/ideas", json={"count": 3}).json()
    assert out["source"] == "rules" and "từ chối" in out["ai_error"]
    assert len(out["ideas"]) == 3


def test_scripts_from_idea_and_slot_gating(auth_client, product_id):  # noqa: F811
    describe_product(auth_client, product_id)
    idea = auth_client.post(f"/api/products/{product_id}/ideas", json={"count": 3}).json()["ideas"][
        0
    ]
    out = auth_client.post(f"/api/ideas/{idea['id']}/scripts").json()
    assert out["source"] == "rules" and len(out["variants"]) == 2
    v1, v2 = out["variants"]
    # câu mở đầu trước, câu quen thuộc của kênh ngay sau (quy chế kịch bản)
    assert v1["lines"][1] == "Vẹt biết hết nè!" and v1["lines"][0] != v2["lines"][0]
    assert "rules" in v1 and v1["rules"]["fmt"] == "standalone"
    for v in (v1, v2):
        assert v["lines"][-1] == "Link Vẹt để ở bình luận đầu tiên nha!"
        assert v["slots"] and all("ĐIỀN TRẢI NGHIỆM THẬT" in s for s in v["slots"])
        assert v["script"] == "\n".join(v["lines"]) and "http" not in v["script"]

    blocked = auth_client.post(
        "/api/videos", json={"product_id": product_id, "script": v1["script"]}
    )
    assert blocked.status_code == 422 and "ngoặc vuông" in blocked.text
    script = remove_slots(v1["script"]) + "\nMình dùng mỗi sáng đi làm, thấy rất tiện."
    created = auth_client.post(
        "/api/videos",
        json={
            "product_id": product_id,
            "script": script,
            "idea_id": idea["id"],
            "caption": f"{v1['caption']} https://s.shopee.vn/abc\n\n{' '.join(v1['hashtags'])}",
        },
    )
    assert created.status_code == 201, created.text
    vid = created.json()["video"]["id"]
    used = auth_client.get(f"/api/ideas?product_id={product_id}&status=used").json()
    assert [i["id"] for i in used] == [idea["id"]] and used[0]["lines"]
    with Session(auth_client.app.state.engine) as s:
        video = s.get(Video, vid)
        assert video.idea_id == idea["id"] and "http" not in video.caption
        assert "#reviewnhanh" in video.caption and "\n\n#" in video.caption


def test_claude_scripts_are_cleaned(auth_client, product_id):  # noqa: F811
    idea = auth_client.post(f"/api/products/{product_id}/ideas", json={"count": 3}).json()["ideas"][
        0
    ]
    claude = fake_claude(
        ScriptsOut(
            variants=[
                VariantOut(
                    title="Bản nhanh",
                    lines=[
                        "Bình này rẻ nhất luôn!",
                        "Xem tại https://s.shopee.vn/abc",
                        "Link ở bình luận nhé.",
                        "[ĐIỀN TRẢI NGHIỆM THẬT: bạn dùng lúc nào?]",
                    ],
                    caption="Vẹt soi giá https://x.vn",
                    hashtags=["reviewnhanh", "#Vẹt Biết Hết", "#reviewnhanh"],
                ),
                VariantOut(title="Bản 2", lines=["Hỏi thật nè"], caption="", hashtags=[]),
                VariantOut(title="Bản thừa", lines=["x"], caption="", hashtags=[]),
            ]
        )
    )
    use_claude(auth_client, claude)
    out = auth_client.post(f"/api/ideas/{idea['id']}/scripts").json()
    assert out["source"] == "claude" and len(out["variants"]) == 2
    v = out["variants"][0]
    assert v["lines"][1] == "Vẹt biết hết nè!" and v["lines"][-1].startswith("Link Vẹt")
    assert "rẻ nhất" not in v["script"] and "http" not in v["script"] + v["caption"]
    assert "Link ở bình luận nhé." not in v["lines"]  # CTA giữa bài bị bỏ, chỉ giữ câu kết
    assert v["slots"] == ["[ĐIỀN TRẢI NGHIỆM THẬT: bạn dùng lúc nào?]"]
    assert v["hashtags"] == ["#reviewnhanh", "#VẹtBiếtHết"]
    kw = claude.beta.messages.parse.call_args.kwargs
    assert kw["output_format"] is ScriptsOut and idea["hook"] in kw["messages"][0]["content"]


def test_script_suggestions_for_pillar(auth_client, product_id):  # noqa: F811
    out = auth_client.post(
        f"/api/products/{product_id}/script-suggestions", json={"pillar": "Đừng mua nếu…"}
    ).json()
    assert out["source"] == "rules" and len(out["variants"]) == 2
    assert "Đừng mua" in out["variants"][0]["script"]
    assert auth_client.get("/api/ideas").json() == []  # gợi ý nhanh không lưu ý tưởng


# ---------- Nháp bài đăng ----------


def test_post_draft_caption_and_first_comment(auth_client, product_id):  # noqa: F811
    from tests.test_storyboard import create

    vid = create(auth_client, product_id, caption="Vẹt soi bình giữ nhiệt #reviewnhanh")["video"][
        "id"
    ]
    d = auth_client.get(f"/api/videos/{vid}/post-draft").json()
    assert d["caption"].startswith("Vẹt soi bình giữ nhiệt") and d["caption"].endswith(DISCLOSURE)
    assert "http" not in d["caption"] and d["has_link"] is False
    assert "[DÁN LINK" in d["first_comment"] and DISCLOSURE in d["first_comment"]
    user_id = auth_client.get("/api/auth/me").json()["id"]
    with Session(auth_client.app.state.engine) as s:
        p = s.get(Product, product_id)
        p.aff_link = "https://s.shopee.vn/abc123"
        asset = StockAsset(
            user_id=user_id,
            provider="pexels",
            external_id="1",
            kind="video",
            file_name="pexels-1-aaaaaaaa.mp4",
            author="Lan Anh",
        )
        s.add(p)
        s.add(asset)
        video = s.get(Video, vid)
        video.caption += "\n\nCảnh nền: Lan Anh / Pexels"
        s.add(video)
        s.commit()
    d = auth_client.get(f"/api/videos/{vid}/post-draft").json()
    assert d["first_comment"].startswith("👉 Link sản phẩm: https://s.shopee.vn/abc123")
    assert d["credits"] == "Lan Anh / Pexels" and "Cảnh nền: Lan Anh / Pexels" in d["caption"]
    assert "https://" not in d["caption"]


# ---------- Khoá Claude ----------


def anthropic_host(upstream, status=200):
    def handle(request: httpx.Request) -> httpx.Response:
        if "sk-ant-sai-0000" in " ".join(request.headers.values()):
            return httpx.Response(
                401,
                json={
                    "type": "error",
                    "error": {"type": "authentication_error", "message": "invalid x-api-key"},
                },
            )
        assert request.url.path == "/v1/models"
        return httpx.Response(
            status,
            json={
                "data": [
                    {
                        "id": "claude-opus-5-5",
                        "type": "model",
                        "display_name": "Claude Opus 5.5",
                        "created_at": "2026-01-01T00:00:00Z",
                    }
                ],
                "has_more": False,
                "first_id": "claude-opus-5-5",
                "last_id": "claude-opus-5-5",
            },
        )

    upstream.hosts["api.anthropic.com"] = handle


def test_anthropic_key_checked_masked_and_used(auth_client, upstream, product_id):  # noqa: F811
    anthropic_host(upstream)
    wrong = auth_client.put("/api/integrations/anthropic", json={"secret": "sk-ant-sai-0000"})
    assert wrong.json()["saved"] is False and "từ chối" in wrong.json()["result"]["message"]
    ok = auth_client.put("/api/integrations/anthropic", json={"secret": "sk-ant-dung-12345678"})
    body = ok.json()
    assert body["saved"] is True and body["result"]["status"] == "ok"
    assert body["integration"]["secret_masked"].endswith("5678")
    assert "sk-ant-dung" not in json.dumps(auth_client.get("/api/integrations").json())
    assert any(d["value"] == "claude-opus-5-5" for d in body["result"]["details"])
    seen = []
    auth_client.app.state.ctx.ideator_factory = lambda c=None: seen.append(c)  # noqa: E731
    auth_client.post(f"/api/products/{product_id}/ideas", json={"count": 3})
    assert seen and seen[0] is not None  # có khoá -> ideator nhận client Claude thật (SDK)


# ---------- Hàm thuần ----------


def test_slot_helpers_and_finalize():
    text = "Câu một.\n[ĐIỀN TRẢI NGHIỆM THẬT: dùng lúc nào?]\nCâu ba [ghi chú] xong."
    assert find_slots(text) == ["[ĐIỀN TRẢI NGHIỆM THẬT: dùng lúc nào?]", "[ghi chú]"]
    assert remove_slots(text) == "Câu một.\nCâu ba xong."
    p = Persona(avoid_words=("cam kết",))
    lines = finalize_lines(
        ["Cam kết chính hãng www.abc.vn", "Ok"], p.opening, p.closing, p.avoid_words
    )
    assert (
        lines[1] == p.opening
        and lines[-1] == p.closing
        and "cam kết" not in " ".join(lines).lower()
    )
    assert (
        finalize_lines([f"x{i}" for i in range(20)], "", "Bye ở bình luận")[-1] == "Bye ở bình luận"
    )
    assert len(finalize_lines([f"x{i}" for i in range(20)], "", "Bye ở bình luận")) == 8
