"""Trình chỉnh sửa nâng cao: mẫu nhịp, kiểu chữ, chuyển cảnh, phụ đề từng chữ, cắt đoạn,
lệnh AI (xem trước -> áp dụng), phương án, lịch sử phiên bản (hoàn tác)."""

import shutil

import pytest
from sqlmodel import Session, select

from reelaff.editor_tools import Word, clean_words, cut_words, shorten_plan
from reelaff.models import AiUsage, Integration, IntegrationProvider, Scene
from tests.test_editor import built
from tests.test_storyboard import product_id, sb  # noqa: F401


def connect_fake_ai(client, llm):
    client.app.state.ctx.gemini_factory = lambda key: llm
    uid = client.get("/api/auth/me").json()["id"]
    with Session(client.app.state.engine) as s:
        s.add(
            Integration(
                user_id=uid,
                provider=IntegrationProvider.GEMINI,
                public_id="",
                secret_enc=client.app.state.ctx.box.encrypt("AIzaFake123456"),
            )
        )
        s.commit()


def test_clean_and_cut_words():
    ws = [Word(text="Xin", start=0, end=0.4), Word(text="chào", start=0.4, end=0.9)]
    assert clean_words(ws, 1.0)[1] == {"text": "chào", "start": 0.4, "end": 0.9}
    with pytest.raises(ValueError, match="chồng"):
        clean_words([Word(text="a", start=0.5, end=1), Word(text="b", start=0.2, end=0.6)], 2)
    with pytest.raises(ValueError, match="vượt"):
        clean_words([Word(text="a", start=0, end=3)], 1.0)
    words = [
        {"text": "một", "start": 0.0, "end": 0.5},
        {"text": "hai", "start": 0.5, "end": 1.0},
        {"text": "ba", "start": 1.0, "end": 1.5},
    ]
    assert cut_words(words, 0.5, 1.0) == [
        {"text": "một", "start": 0.0, "end": 0.5},
        {"text": "ba", "start": 0.5, "end": 1.0},
    ]


def test_shorten_plan_keeps_first_and_last():
    scenes = [Scene(id=i, video_id=1, narration="x", duration=6.0) for i in range(1, 6)]
    ops, note = shorten_plan(scenes, 18, lambda s: s.duration)
    deleted = [o["scene_id"] for o in ops if o.get("delete")]
    assert 1 not in deleted and 5 not in deleted and len(deleted) == 2
    assert "18" in note


def test_preset_transition_text_style_reach_render(auth_client, product_id, renderer):  # noqa: F811
    vid = built(auth_client, product_id)
    presets = auth_client.get("/api/editor/presets").json()
    assert {p["id"] for p in presets["pacing"]} == {"nhip_nhanh", "review_chi_tiet", "ke_chuyen"}
    data = auth_client.post(f"/api/videos/{vid}/preset", json={"preset": "ke_chuyen"}).json()
    assert data["scenes"][0]["transition"] == "cut"
    assert data["scenes"][1]["transition"] in ("slide", "fade")
    assert data["scenes"][0]["text_style"]["position"] == "middle"
    assert all(s["audio_url"] for s in data["scenes"])  # không đọc lại giọng
    s1 = data["scenes"][1]["id"]
    bad = auth_client.patch(f"/api/scenes/{s1}", json={"transition": "spin"})
    assert bad.status_code == 422
    ok = auth_client.patch(
        f"/api/scenes/{s1}",
        json={"text_style": {"size": 1.3, "color": "#FFCC00", "position": "top"}},
    )
    assert ok.status_code == 200
    props = auth_client.get(f"/api/videos/{vid}/editor-props").json()
    assert props["scenes"][1]["textStyle"]["color"] == "#FFCC00"
    assert props["scenes"][1]["transition"] in ("slide", "fade")


def test_edit_words_keeps_voice(auth_client, product_id):  # noqa: F811
    vid = built(auth_client, product_id)
    s0 = sb(auth_client, vid)["scenes"][0]
    words = s0["words"]
    assert words
    words[0]["text"] = "Sửa"
    res = auth_client.put(f"/api/scenes/{s0['id']}/words", json={"words": words})
    assert res.status_code == 200, res.text
    s = res.json()["scenes"][0]
    assert s["words"][0]["text"] == "Sửa" and s["timing_source"] == "manual"
    assert s["audio_url"] == s0["audio_url"] and s["narration"] == s0["narration"]
    assert res.json()["video"]["status"] == "draft"
    words[0]["end"] = 999
    assert (
        auth_client.put(f"/api/scenes/{s0['id']}/words", json={"words": words}).status_code == 422
    )


@pytest.mark.skipif(shutil.which("ffmpeg") is None, reason="cần ffmpeg")
def test_cut_range_trims_audio_and_words(auth_client, product_id):  # noqa: F811
    vid = built(auth_client, product_id)
    s0 = sb(auth_client, vid)["scenes"][0]
    words = s0["words"]
    assert len(words) >= 3
    a, b = words[1]["start"], words[1]["end"]
    res = auth_client.post(f"/api/scenes/{s0['id']}/cut", json={"start": a, "end": b})
    assert res.status_code == 200, res.text
    s = res.json()["scenes"][0]
    assert len(s["words"]) == len(words) - 1
    assert words[1]["text"] not in s["narration"].split()[:2] or len(s["narration"]) < len(
        s0["narration"]
    )
    assert s["audio_url"] != s0["audio_url"] and s["status"] == "draft"
    bad = auth_client.post(f"/api/scenes/{s0['id']}/cut", json={"start": 0, "end": 99})
    assert bad.status_code == 422


def test_ai_command_rules_shorten_preview_then_apply_and_undo(auth_client, product_id):  # noqa: F811
    vid = built(auth_client, product_id)
    before = sb(auth_client, vid)["scenes"]
    v0 = auth_client.post(f"/api/videos/{vid}/versions", json={"label": "Mở"}).json()
    res = auth_client.post(f"/api/videos/{vid}/ai-command", json={"prompt": "rút gọn còn 8 giây"})
    assert res.status_code == 200, res.text
    out = res.json()
    assert out["source"] == "rules" and out["estimate"]["vnd"] == 0
    assert out["edits"] and out["preview"]
    # xem trước chưa đổi gì
    assert len(sb(auth_client, vid)["scenes"]) == len(before)
    applied = auth_client.post(f"/api/videos/{vid}/apply-edits", json={"edits": out["edits"]})
    assert applied.status_code == 200, applied.text
    after = applied.json()["scenes"]
    auth_client.post(f"/api/videos/{vid}/versions", json={"label": "Rút gọn"})
    assert len(after) <= len(before)
    # hoàn tác = khôi phục bản trước
    restored = auth_client.post(f"/api/videos/{vid}/versions/{v0['id']}/restore").json()
    assert [s["narration"] for s in restored["scenes"]] == [s["narration"] for s in before]
    assert all(s["audio_url"] for s in restored["scenes"])  # file giọng cũ vẫn dùng lại
    versions = auth_client.get(f"/api/videos/{vid}/versions").json()
    assert [v["label"] for v in versions][:2] == ["Rút gọn", "Mở"]
    # lưu bản mới sau khi hoàn tác -> bỏ các bản "tương lai"
    auth_client.patch(f"/api/scenes/{restored['scenes'][0]['id']}", json={"caption": "Mới"})
    auth_client.post(f"/api/videos/{vid}/versions", json={"label": "Sửa", "after_id": v0["id"]})
    labels = [v["label"] for v in auth_client.get(f"/api/videos/{vid}/versions").json()]
    assert labels == ["Sửa", "Mở"]


class FakeEditLLM:
    provider = "gemini"

    def __init__(self):
        self.calls = []

    def parse(self, system, prompt, schema, effort="medium"):
        self.calls.append((schema.__name__, system))
        if schema.__name__ == "AiEditPlan":
            return schema(
                summary="Mở mạnh hơn",
                edits=[
                    {
                        "index": 1,
                        "narration": "Khoan đã! Xem cái này https://x.y",
                        "transition": "zoom",
                    },
                    {"index": 99, "narration": "bỏ qua"},
                ],
            )
        return schema(
            options=[
                {"index": 1, "narration": "Phương án một", "caption": "Một"},
                {"index": 1, "narration": "Phương án hai", "caption": "Hai"},
            ]
        )


def test_ai_command_with_llm_and_variations(auth_client, product_id):  # noqa: F811
    vid = built(auth_client, product_id)
    s0 = sb(auth_client, vid)["scenes"][0]
    assert (
        auth_client.post(
            f"/api/videos/{vid}/ai-command", json={"prompt": "làm câu mở mạnh hơn"}
        ).status_code
        == 409
    )
    llm = FakeEditLLM()
    connect_fake_ai(auth_client, llm)
    est = auth_client.post(
        f"/api/videos/{vid}/ai-command", json={"prompt": "làm câu mở mạnh hơn", "dry_run": True}
    ).json()
    assert est["estimate"]["input_tokens"] > 0 and not llm.calls
    out = auth_client.post(
        f"/api/videos/{vid}/ai-command", json={"prompt": "làm câu mở mạnh hơn"}
    ).json()
    assert len(out["edits"]) == 1
    ch = out["edits"][0]["changes"]
    assert "http" not in ch["narration"] and ch["transition"] == "zoom"
    assert "Vẹt" in llm.calls[0][1]  # tên người dẫn đúng được đưa vào prompt
    var = auth_client.post(f"/api/scenes/{s0['id']}/variations", json={"kind": "text"}).json()
    assert [o["caption"] for o in var["options"]] == ["Một", "Hai"]
    act = auth_client.post(f"/api/scenes/{s0['id']}/variations", json={"kind": "acting"}).json()
    assert len(act["options"]) == 3
    tr = auth_client.post(f"/api/scenes/{s0['id']}/variations", json={"kind": "transition"}).json()
    assert all(o["transition"] != "cut" for o in tr["options"])
    with Session(auth_client.app.state.engine) as s:
        rows = s.exec(select(AiUsage)).all()
        assert {r.feature for r in rows} == {
            "/api/videos/:id/ai-command",
            "/api/scenes/:id/variations",
        }
    # áp dụng lệnh AI
    res = auth_client.post(f"/api/videos/{vid}/apply-edits", json={"edits": out["edits"]})
    assert res.json()["scenes"][0]["transition"] == "zoom"
    assert res.json()["scenes"][0]["narration"].startswith("Khoan đã!")
