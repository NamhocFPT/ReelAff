import json

import pytest
from sqlmodel import Session, select

from reelaff.models import Job, Product, Scene, SceneAsset, SceneRole, SceneStatus
from reelaff.storyboard.pipeline import (
    InvalidTransitionError,
    estimate_words,
    process_next,
    recover_interrupted,
    transition,
)
from reelaff.storyboard.split import (
    CTA_NARRATION,
    DISCLOSURE,
    SceneDraft,
    enforce_rules,
    estimate_duration,
    split_by_rules,
    split_script,
)
from tests.fakes import FakeSplitter

SCRIPT = (
    "Đá vẫn còn sau hai mươi bốn giờ? "
    "Mùa hè mang nước đi làm mà về tới nơi đã nóng hết, khó chịu lắm. "
    "Bình giữ nhiệt này có hai lớp thép, nắp khoá chặt nên không đổ. "
    "Mình bỏ đá lúc sáng, tối mở ra vẫn còn lạnh. "
    "Link sản phẩm mình để ở bình luận đầu tiên nhé!"
)


# ---------- Chia cảnh bằng luật ----------


def test_rule_split_structure_and_durations():
    scenes = split_by_rules(SCRIPT)
    assert 4 <= len(scenes) <= 8
    assert scenes[0].role == SceneRole.HOOK and scenes[-1].role == SceneRole.CTA
    assert scenes[1].role == SceneRole.PROBLEM and scenes[1].asset == SceneAsset.ICON
    assert all(3 <= s.duration <= 8 for s in scenes)
    assert scenes[-1].caption == "Link ở bình luận đầu tiên 👇"


def test_rule_split_removes_links_and_adds_cta():
    scenes = split_by_rules(
        "Cái quạt mini này mát thật. Mua ở https://s.shopee.vn/abc123 nhé. "
        "Pin dùng cả ngày, sạc bằng cổng USB-C, gập gọn bỏ túi."
    )
    text = " ".join(s.narration + s.caption for s in scenes)
    assert "http" not in text and "shopee.vn" not in text
    assert scenes[-1].narration == CTA_NARRATION  # không có lời kêu gọi -> tự thêm


def test_rule_split_splits_long_sentences_to_reach_four():
    scenes = split_by_rules(
        "Chiếc chảo này chống dính rất tốt, rửa chỉ cần tráng nước là sạch, "
        "đáy dày nên nóng đều, dùng được cả bếp từ. Link ở bình luận đầu tiên."
    )
    assert len(scenes) >= 4


def test_rule_split_merges_down_to_eight():
    script = " ".join(f"Câu số {i} nói về sản phẩm." for i in range(12)) + " Link ở bình luận nhé."
    scenes = split_by_rules(script)
    assert len(scenes) == 8 and scenes[-1].role == SceneRole.CTA


def test_enforce_rules_strips_shopee_logo_and_clamps():
    out = enforce_rules(
        [
            SceneDraft(SceneRole.HOOK, "Mở đầu nè", "Mở đầu", "Logo Shopee ở góc", duration=1),
            SceneDraft(SceneRole.CTA, "Link ở bình luận nhé", "Link", "Nút", duration=20),
        ]
    )
    assert "shopee" not in out[0].visual.lower()
    assert out[0].duration == 3 and out[1].duration == 8


def test_estimate_duration_bounds():
    assert estimate_duration("ngắn") == 3
    assert estimate_duration(" ".join(["từ"] * 60)) == 8


# ---------- Claude chia cảnh, lỗi thì dùng luật ----------


def test_split_uses_claude_then_falls_back_to_rules():
    drafts = [
        SceneDraft(SceneRole.HOOK, "Câu mở đầu hay", "Mở đầu", "ảnh", duration=4),
        SceneDraft(SceneRole.CTA, "Link ở bình luận đầu tiên nhé", "Link 👇", "ảnh", duration=4),
    ]
    scenes, source = split_script(SCRIPT, "Bình", FakeSplitter(drafts))
    assert source == "claude" and scenes[0].narration == "Câu mở đầu hay"
    scenes, source = split_script(SCRIPT, "Bình", FakeSplitter(error=RuntimeError("429")))
    assert source == "rules" and len(scenes) >= 4
    assert split_script(SCRIPT, "Bình", None)[1] == "rules"


class _FakeParsed:
    def __init__(self, parsed, stop="end_turn"):
        self.parsed_output, self.stop_reason = parsed, stop


class _FakeAnthropic:
    def __init__(self, response):
        self.calls = []
        outer = self

        class _Messages:
            def parse(self, **kwargs):
                outer.calls.append(kwargs)
                return response

        class _Beta:
            messages = _Messages()

        self.beta = _Beta()


def test_claude_splitter_request_shape_and_refusal():
    from reelaff.storyboard.split import (
        ClaudeSceneSplitter,
        SceneOut,
        SceneSplitError,
        StoryboardOut,
    )

    out = StoryboardOut(
        scenes=[
            SceneOut(
                role="hook",
                narration="Xem nè https://x.vn/a",
                caption="Xem",
                visual="Logo shopee",
                asset="product",
                duration=4,
                template="hook",
            ),
            SceneOut(
                role="proof",
                narration="Trước thì nóng, giờ vẫn còn đá",
                caption="Trước / sau",
                visual="hai cột",
                asset="product",
                duration=4,
                template="so_sanh",
                bullets=["Nước nóng", "Còn đá", "thừa", "thừa nữa"],
            ),
            SceneOut(
                role="cta",
                narration="Link ở bình luận nhé",
                caption="Link",
                visual="nút",
                asset="icon",
                icon="👇",
                duration=4,
                template="san_pham",
            ),
        ]
    )
    fake = _FakeAnthropic(_FakeParsed(out))
    scenes = ClaudeSceneSplitter(client=fake, model="claude-opus-5-5").split(SCRIPT, "Bình")
    call = fake.calls[0]
    assert call["model"] == "claude-opus-5-5" and call["output_format"] is StoryboardOut
    assert call["fallbacks"] == "default" and "server-side-fallback-2026-07-01" in call["betas"]
    assert "http" not in scenes[0].narration and "shopee" not in scenes[0].visual.lower()
    assert scenes[2].icon == "👇"
    # cảnh cuối luôn là Kêu gọi; giữ mẫu + ý của Claude cho cảnh giữa (tối đa 3 ý)
    assert [d.template.value for d in scenes] == ["hook", "so_sanh", "cta"]
    assert scenes[1].bullets == ("Nước nóng", "Còn đá", "Thừa")
    assert scenes[2].pose.value == "point_down"
    with pytest.raises(SceneSplitError):
        ClaudeSceneSplitter(client=_FakeAnthropic(_FakeParsed(None, "refusal"))).split(SCRIPT, "x")


# ---------- Trạng thái ----------


def test_state_transitions():
    scene = Scene(video_id=1, narration="x")
    with pytest.raises(InvalidTransitionError):
        transition(scene, SceneStatus.DONE)
    for st in (
        SceneStatus.QUEUED,
        SceneStatus.GENERATING_VOICE,
        SceneStatus.GENERATING_SUBTITLES,
        SceneStatus.RENDERING,
        SceneStatus.DONE,
    ):
        transition(scene, st)
    transition(scene, SceneStatus.QUEUED)  # tạo lại cảnh đã xong


def test_estimate_words_cover_audio():
    words = estimate_words("Xin chào các bạn", 2.0)
    assert len(words) == 4 and words[0].start == 0 and abs(words[-1].end - 2.0) < 0.01


# ---------- API ----------


@pytest.fixture
def product_id(auth_client):
    user_id = auth_client.get("/api/auth/me").json()["id"]
    with Session(auth_client.app.state.engine) as s:
        p = Product(
            user_id=user_id,
            shopee_item_id="111",
            name="Bình giữ nhiệt 500ml",
            price=159000,
            image_url="https://down-vn.img.susercontent.com/file/a",
        )
        s.add(p)
        s.commit()
        return p.id


def create(client, product_id, **extra):
    res = client.post("/api/videos", json={"product_id": product_id, "script": SCRIPT, **extra})
    assert res.status_code == 201, res.text
    return res.json()


def drain(client):
    with Session(client.app.state.engine) as s:
        while process_next(s, client.app.state.ctx.pipeline):
            pass
    return client


def sb(client, vid):
    return client.get(f"/api/videos/{vid}/storyboard").json()


def test_create_video_splits_by_rules(auth_client, product_id):
    data = create(auth_client, product_id)
    v = data["video"]
    assert v["split_source"] == "rules" and v["aspect"] == "9:16" and v["voice"] == "Thùy Dung"
    assert 4 <= data["summary"]["scene_count"] <= 8
    assert all(s["status"] == "draft" and not s["approved"] for s in data["scenes"])
    assert [s["position"] for s in data["scenes"]] == list(range(len(data["scenes"])))


def test_create_validation(auth_client, product_id):
    bad = auth_client.post(
        "/api/videos", json={"product_id": product_id, "script": SCRIPT, "aspect": "4:3"}
    )
    assert bad.status_code == 422
    voice = auth_client.post(
        "/api/videos", json={"product_id": product_id, "script": SCRIPT, "voice": "Giọng ca sĩ"}
    )
    assert voice.status_code == 422
    assert (
        auth_client.post("/api/videos", json={"product_id": 999, "script": SCRIPT}).status_code
        == 404
    )


def test_other_user_cannot_see_video(auth_client, product_id):
    vid = create(auth_client, product_id)["video"]["id"]
    auth_client.post("/api/auth/logout")
    from tests.conftest import register

    register(auth_client, email="binh@example.com", name="Bình")
    assert auth_client.get(f"/api/videos/{vid}/storyboard").status_code == 404


def test_generate_requires_approval(auth_client, product_id):
    vid = create(auth_client, product_id)["video"]["id"]
    res = auth_client.post(f"/api/videos/{vid}/generate")
    assert res.status_code == 409 and "chưa duyệt" in res.json()["detail"]


def test_full_flow_generate_assemble(auth_client, product_id, renderer):
    vid = create(auth_client, product_id)["video"]["id"]
    auth_client.post(f"/api/videos/{vid}/approve-all")
    data = auth_client.post(f"/api/videos/{vid}/generate").json()
    assert all(s["status"] == "queued" for s in data["scenes"])
    assert data["summary"]["busy"] == data["summary"]["scene_count"]
    # Đang tạo thì không sửa cấu trúc được
    first = data["scenes"][0]["id"]
    assert auth_client.patch(f"/api/scenes/{first}", json={"caption": "x"}).status_code == 409

    data = sb(drain(auth_client), vid)
    assert data["summary"]["done"] == data["summary"]["scene_count"]
    s0 = data["scenes"][0]
    assert s0["attempts"] == 1 and s0["timing_source"] == "estimated"
    assert s0["audio_url"].endswith(".wav") and s0["preview_url"].endswith(".png")
    assert s0["effective_duration"] >= s0["duration"]
    assert auth_client.get(s0["preview_url"]).status_code == 200
    assert len(renderer.stills) == data["summary"]["scene_count"]

    auth_client.post(f"/api/videos/{vid}/assemble")
    data = sb(drain(auth_client), vid)
    assert data["video"]["status"] == "pending_review"  # vào hàng chờ duyệt, chưa đăng
    props = renderer.renders[-1]
    assert props["disclosure"] == DISCLOSURE and props["aspect"] == "9:16"
    assert len(props["scenes"]) == data["summary"]["scene_count"]
    assert all(sc["audio"] and sc["words"] for sc in props["scenes"])
    assert data["video"]["render_url"].endswith("final-v1.mp4")


def test_failed_scene_retry_touches_only_that_scene(auth_client, product_id, renderer):
    vid = create(auth_client, product_id)["video"]["id"]
    auth_client.post(f"/api/videos/{vid}/approve-all")
    auth_client.post(f"/api/videos/{vid}/generate")
    renderer.fail_next = 1  # ảnh xem trước của cảnh đầu lỗi
    data = sb(drain(auth_client), vid)
    failed = [s for s in data["scenes"] if s["status"] == "failed"]
    assert len(failed) == 1 and failed[0]["error"].startswith("Dựng ảnh xem trước thất bại")
    others_before = {s["id"]: s["audio_url"] for s in data["scenes"] if s["status"] == "done"}

    # Chỉ thử lại được cảnh lỗi
    done_id = next(iter(others_before))
    assert auth_client.post(f"/api/scenes/{done_id}/retry").status_code == 409
    auth_client.post(f"/api/scenes/{failed[0]['id']}/retry")
    data = sb(drain(auth_client), vid)
    assert data["summary"]["done"] == data["summary"]["scene_count"]
    retried = next(s for s in data["scenes"] if s["id"] == failed[0]["id"])
    assert retried["attempts"] == 2 and retried["error"] is None
    assert {
        s["id"]: s["audio_url"] for s in data["scenes"] if s["id"] in others_before
    } == others_before


def test_regenerate_one_scene_keeps_others(auth_client, product_id):
    vid = create(auth_client, product_id)["video"]["id"]
    auth_client.post(f"/api/videos/{vid}/approve-all")
    auth_client.post(f"/api/videos/{vid}/generate")
    before = sb(drain(auth_client), vid)["scenes"]
    target = before[2]["id"]
    data = auth_client.post(f"/api/scenes/{target}/regenerate").json()
    assert [s["status"] for s in data["scenes"]].count("queued") == 1
    queued = next(s for s in data["scenes"] if s["id"] == target)
    assert queued["elapsed_seconds"] is None  # không hiện thời gian của lần chạy trước
    after = sb(drain(auth_client), vid)["scenes"]
    for b, a in zip(before, after, strict=True):
        if b["id"] == target:
            assert a["attempts"] == 2 and a["audio_url"] != b["audio_url"]
        else:
            assert a["attempts"] == 1 and a["audio_url"] == b["audio_url"]


def test_edit_resets_scene_and_needs_approval(auth_client, product_id):
    vid = create(auth_client, product_id)["video"]["id"]
    auth_client.post(f"/api/videos/{vid}/approve-all")
    auth_client.post(f"/api/videos/{vid}/generate")
    scene = sb(drain(auth_client), vid)["scenes"][1]
    data = auth_client.patch(
        f"/api/scenes/{scene['id']}", json={"narration": "Lời mới hoàn toàn."}
    ).json()
    edited = next(s for s in data["scenes"] if s["id"] == scene["id"])
    assert edited["status"] == "draft" and not edited["approved"] and edited["audio_url"] is None
    # Chỉ đổi trạng thái duyệt thì không mất kết quả
    data = auth_client.patch(f"/api/scenes/{scene['id']}", json={"approved": True}).json()
    assert next(s for s in data["scenes"] if s["id"] == scene["id"])["approved"]


def test_duration_validation(auth_client, product_id):
    scene = create(auth_client, product_id)["scenes"][0]["id"]
    assert auth_client.patch(f"/api/scenes/{scene}", json={"duration": 2}).status_code == 422
    assert auth_client.patch(f"/api/scenes/{scene}", json={"duration": 9}).status_code == 422
    assert auth_client.patch(f"/api/scenes/{scene}", json={"duration": 5}).status_code == 200


def test_summary_warnings_on_length(auth_client, product_id):
    data = create(auth_client, product_id)
    total = data["summary"]["total_duration"]
    assert total == sum(s["effective_duration"] for s in data["scenes"])
    for s in data["scenes"]:
        auth_client.patch(f"/api/scenes/{s['id']}", json={"duration": 8})
    data = sb(auth_client, data["video"]["id"])
    assert any("rút gọn" in w or "xem hết" in w for w in data["summary"]["warnings"])


def test_reorder_add_split_merge_delete(auth_client, product_id):
    data = create(auth_client, product_id)
    vid = data["video"]["id"]
    ids = [s["id"] for s in data["scenes"]]
    data = auth_client.post(f"/api/videos/{vid}/reorder", json={"scene_ids": ids[::-1]}).json()
    assert [s["id"] for s in data["scenes"]] == ids[::-1]
    assert (
        auth_client.post(f"/api/videos/{vid}/reorder", json={"scene_ids": ids[:2]}).status_code
        == 422
    )

    n = len(ids)
    data = auth_client.post(
        f"/api/videos/{vid}/scenes", json={"after_id": ids[0], "narration": "Cảnh thêm."}
    ).json()
    assert len(data["scenes"]) == n + 1 and data["scenes"][-1]["narration"] == "Cảnh thêm."

    long_id = next(s["id"] for s in data["scenes"] if "," in s["narration"])
    data = auth_client.post(f"/api/scenes/{long_id}/split").json()
    assert len(data["scenes"]) == n + 2

    first = data["scenes"][0]
    data = auth_client.post(f"/api/scenes/{first['id']}/merge-next").json()
    assert len(data["scenes"]) == n + 1 and data["scenes"][0]["narration"].startswith(
        first["narration"]
    )
    assert auth_client.post(f"/api/scenes/{data['scenes'][-1]['id']}/merge-next").status_code == 409

    data = auth_client.delete(f"/api/scenes/{data['scenes'][0]['id']}").json()
    assert len(data["scenes"]) == n
    assert [s["position"] for s in data["scenes"]] == list(range(n))


def test_change_voice_resets_outputs_keeps_approval(auth_client, product_id):
    vid = create(auth_client, product_id)["video"]["id"]
    auth_client.post(f"/api/videos/{vid}/approve-all")
    auth_client.post(f"/api/videos/{vid}/generate")
    drain(auth_client)
    data = auth_client.patch(f"/api/videos/{vid}", json={"voice": "Hải Đăng"}).json()
    assert data["video"]["voice"] == "Hải Đăng"
    assert all(s["status"] == "draft" and s["approved"] for s in data["scenes"])


def test_resplit_with_claude_source(auth_client, product_id, splitter_box):
    vid = create(auth_client, product_id)["video"]["id"]
    splitter_box["splitter"] = FakeSplitter(
        [
            SceneDraft(SceneRole.HOOK, "Một", "Một", "ảnh", duration=4),
            SceneDraft(SceneRole.CTA, "Link ở bình luận nhé", "Link", "ảnh", duration=4),
        ]
    )
    data = auth_client.post(f"/api/videos/{vid}/resplit", json={"script": SCRIPT}).json()
    assert data["video"]["split_source"] == "claude" and len(data["scenes"]) == 2
    assert any("Nên có 4–8 cảnh" in w for w in data["summary"]["warnings"])


def test_media_rejects_bad_names(auth_client, product_id):
    vid = create(auth_client, product_id)["video"]["id"]
    assert auth_client.get(f"/api/videos/{vid}/media/..%2Fsecret.txt").status_code == 404
    assert auth_client.get(f"/api/videos/{vid}/media/khong-co.png").status_code == 404


def test_stale_job_skipped_and_recovery(auth_client, product_id):
    vid = create(auth_client, product_id)["video"]["id"]
    auth_client.post(f"/api/videos/{vid}/approve-all")
    auth_client.post(f"/api/videos/{vid}/generate")
    engine = auth_client.app.state.engine
    with Session(engine) as s:
        scenes = s.exec(select(Scene).where(Scene.video_id == vid)).all()
        scenes[0].status = SceneStatus.DRAFT  # bị sửa trong lúc chờ
        scenes[1].status = SceneStatus.GENERATING_VOICE  # đang chạy thì backend tắt
        s.add_all(scenes[:2])
        s.commit()
        assert recover_interrupted(s) == 1
        s.refresh(scenes[1])
        assert scenes[1].status == SceneStatus.FAILED and "khởi động lại" in scenes[1].error
    data = sb(drain(auth_client), vid)
    assert data["scenes"][0]["status"] == "draft" and data["scenes"][0]["attempts"] == 0
    with Session(engine) as s:
        assert all(json.loads(j.payload_json) for j in s.exec(select(Job)).all())


def test_media_root_is_absolute(monkeypatch, tmp_path):
    from reelaff.storyboard.pipeline import PipelineDeps

    monkeypatch.chdir(tmp_path)
    deps = PipelineDeps(
        media_root="data/media", tts_factory=None, transcriber_factory=None, renderer=None
    )
    assert deps.media_root.is_absolute() and deps.media_root == tmp_path / "data" / "media"


def test_remotion_inline_audio(tmp_path):
    from reelaff.storyboard.pipeline import RemotionCli

    (tmp_path / "a.wav").write_bytes(b"RIFF")
    props = {"scenes": [{"audio": "a.wav"}, {"audio": None}, {"audio": "https://x/b.wav"}]}
    out = RemotionCli.inline_audio(props, tmp_path)["scenes"]
    assert out[0]["audio"] == "data:audio/wav;base64,UklGRg=="
    assert out[1]["audio"] is None and out[2]["audio"] == "https://x/b.wav"
    assert props["scenes"][0]["audio"] == "a.wav"  # không sửa props gốc


def test_remotion_error_line_strips_colors_and_stack():
    from reelaff.storyboard.pipeline import remotion_error_line

    log = (
        "\x1b[33m- Failed renders\x1b[39m\n"
        "\x1b[31mError: Error while downloading http://localhost:3001/public/a.wav\x1b[39m\n"
        "\x1b[31m    at makeAssetDownloadError (x.js:6:12)\x1b[39m\n"
    )
    assert (
        remotion_error_line(log)
        == "Error: Error while downloading http://localhost:3001/public/a.wav"
    )
    assert remotion_error_line("") == "không rõ lỗi"


def test_remotion_externalizes_big_backgrounds(tmp_path):
    import base64

    from reelaff.storyboard.pipeline import INLINE_LIMIT, RemotionCli

    raw = b"\x00" * (INLINE_LIMIT + 10)
    big = "data:video/mp4;base64," + base64.b64encode(raw).decode()
    small = "data:image/jpeg;base64,AAAA"
    props = {
        "scenes": [
            {"background": {"src": big, "kind": "video"}},
            {"background": {"src": small}},
            {},
        ]
    }
    out = RemotionCli.externalize_media(props, tmp_path)["scenes"]
    name = out[0]["background"]["src"]
    assert name.startswith("bg-") and name.endswith(".mp4")
    assert (tmp_path / name).read_bytes() == raw
    assert out[1]["background"]["src"] == small and out[2] == {}
    assert props["scenes"][0]["background"]["src"] == big  # không sửa props gốc


def test_remotion_retries_on_another_port_when_page_not_responding(tmp_path, monkeypatch):
    from reelaff.storyboard import pipeline

    calls = []

    class Res:
        def __init__(self, code, err=""):
            self.returncode, self.stderr, self.stdout = code, err, ""

    def fake_run(cmd, **kw):
        calls.append(cmd)
        assert "127.0.0.1" in kw["env"]["NO_PROXY"]
        if len(calls) == 1:
            return Res(1, 'Error: Visited "http://localhost:3002/index.html" but got no response.')
        return Res(0)

    monkeypatch.setattr(pipeline.subprocess, "run", fake_run)
    monkeypatch.setattr(pipeline.RemotionCli, "_bin", lambda self: "remotion")
    cli = pipeline.RemotionCli(tmp_path)
    cli.render({"scenes": []}, tmp_path / "out.mp4", tmp_path)
    assert len(calls) == 2
    assert any(a.startswith("--port=") for a in calls[1]) and not any(
        a.startswith("--port=") for a in calls[0]
    )

    calls.clear()
    monkeypatch.setattr(
        pipeline.subprocess, "run", lambda cmd, **kw: calls.append(cmd) or Res(1, "got no response")
    )
    import pytest

    with pytest.raises(pipeline.RemotionError, match="sau 2 lần thử"):
        cli.render({"scenes": []}, tmp_path / "out.mp4", tmp_path)
    assert len(calls) == 2


def test_prepare_backgrounds_shrinks_and_trims(tmp_path, monkeypatch):
    from reelaff.storyboard import pipeline

    (tmp_path / "bg.mp4").write_bytes(b"x")
    seen = {}

    def fake(exe, src, out, seconds):
        seen.update(src=src.name, seconds=seconds)
        out.write_bytes(b"small")
        return True

    monkeypatch.setattr(pipeline, "_ffmpeg", lambda: "ffmpeg")
    monkeypatch.setattr(pipeline, "_transcode_bg", fake)
    props = {
        "scenes": [
            {"duration": 4, "background": {"src": "bg.mp4", "kind": "video", "duration": 59}},
            {"duration": 3},
        ]
    }
    out = pipeline.RemotionCli.prepare_backgrounds(props, tmp_path)["scenes"]
    bg = out[0]["background"]
    assert bg["src"].startswith("bgp-") and bg["blurred"] is True and bg["duration"] == 4.5
    assert seen == {"src": "bg.mp4", "seconds": 4.5}
    assert out[1] == {"duration": 3}

    # Không có ffmpeg: giữ nguyên
    monkeypatch.setattr(pipeline, "_ffmpeg", lambda: None)
    assert pipeline.RemotionCli.prepare_backgrounds(props, tmp_path) == props


def test_transcode_bg_real_ffmpeg(tmp_path):
    import shutil
    import subprocess

    import pytest

    from reelaff.storyboard.pipeline import _ffmpeg, _transcode_bg

    exe = _ffmpeg()
    if not exe or not shutil.which("ffprobe"):
        pytest.skip("không có ffmpeg")
    src = tmp_path / "src.mp4"
    subprocess.run(
        [
            exe,
            "-y",
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            "testsrc=size=1280x720:rate=25",
            "-t",
            "3",
            str(src),
        ],
        check=True,
    )
    out = tmp_path / "out.mp4"
    assert _transcode_bg(exe, src, out, 1.5)
    info = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-select_streams",
            "v:0",
            "-show_entries",
            "stream=width,height",
            "-of",
            "csv=p=0",
            str(out),
        ],
        capture_output=True,
        text=True,
        check=True,
    ).stdout.strip()
    assert info == "854,480"
