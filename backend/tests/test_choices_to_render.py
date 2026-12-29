"""Mọi lựa chọn trên form (người dẫn, phong cách, giọng, nhạc, nhịp) đi tới đúng bản dựng:
một video và hàng loạt, nguồn chủ đề / ý tưởng / xu hướng / video mẫu. AI giả, không gọi thật."""

import json

from sqlmodel import Session, select

from reelaff.models import Character, Idea, MusicTrack, Scene, Video
from reelaff.music import library as lib
from reelaff.storyboard.pipeline import video_props
from reelaff.storyboard.style_pick import PACING_LABEL
from tests.test_auto import get, run_all, start
from tests.test_brief_flow import make_ref
from tests.test_music import WAR, _two_per_list
from tests.test_style_pick import STORY
from tests.test_voices import ToneTTS, _use


def _check(client, vid: int, tts: ToneTTS, *, voice: str | None = None, stick: bool | None = None):
    """Bản dựng (props Remotion + giọng đã đọc) khớp đúng giá trị đã lưu / đã hiện trên form."""
    with Session(client.app.state.engine) as s:
        v = s.get(Video, vid)
        scenes = list(s.exec(select(Scene).where(Scene.video_id == vid).order_by(Scene.position)))
        props = video_props(v, None, scenes, None, s)
        host = s.get(Character, v.host_id) if v.host_id else None
        track = s.get(MusicTrack, v.music_track_id) if v.music_track_id else None
        # phong cách + người dẫn
        assert props["look"] == v.look
        if host:
            assert (
                props["mascot"]["species"] == host.species and props["mascot"]["name"] == host.name
            )
        if stick is not None:
            assert (props["mascot"]["species"] == "stickman") == stick
        # giọng: mọi câu đọc bằng đúng giọng của video
        said = {vo for vo, text in tts.calls if any(text == sc.narration for sc in scenes)}
        assert said == {v.voice}, (said, v.voice)
        if voice:
            assert v.voice == voice
        # nhạc: tệp trong bản dựng là bài dòng lý do ghi
        if track:
            assert props["music"] == track.file_name == v.music_path
            assert f"“{track.title}”" in v.style_reason
        elif v.style_reason.startswith("Tự chọn"):
            assert props["music"] is None and "không nhạc" in v.style_reason
        # nhịp: dòng lý do ghi đúng mẫu nhịp đã áp
        if v.pacing and v.style_reason.startswith("Tự chọn"):
            assert PACING_LABEL[v.pacing].lower() in v.style_reason
        # dòng lý do không nhận vơ người dẫn khác
        if host and v.style_reason.startswith("Tự chọn"):
            assert host.name in v.style_reason
        return v, props


def test_single_topic_manual_choices_reach_render(auth_client):
    tts = _use(auth_client, ToneTTS())
    _two_per_list(auth_client)
    r = auth_client.post(
        "/api/videos",
        json={"topic": "Nghề hầu vua", "script": STORY, "preset": "auto", "voice": "Trúc Ly"},
    )
    vid = r.json()["video"]["id"]
    auth_client.post(f"/api/videos/{vid}/approve-all")
    assert auth_client.post(f"/api/videos/{vid}/generate").status_code == 200
    run_all(auth_client)
    v, props = _check(auth_client, vid, tts, voice="Trúc Ly", stick=True)
    assert v.look == "whiteboard" and props["music"]


def test_single_idea_source_keeps_choices(auth_client):
    tts = _use(auth_client, ToneTTS())
    _two_per_list(auth_client)
    with Session(auth_client.app.state.engine) as s:
        idea = Idea(
            user_id=1,
            topic="Chuyện xưa",
            hook="Nghề lạ nhất triều đình",
            angle="kể chuyện",
            script_json=json.dumps(STORY.split("\n"), ensure_ascii=False),
        )
        s.add(idea)
        s.commit()
        iid = idea.id
    cat = auth_client.post(
        "/api/characters", json={"name": "Mèo Mun", "species": "cat", "voice": "Mai Anh"}
    ).json()
    r = auth_client.post(
        "/api/videos",
        json={
            "topic": "Chuyện xưa",
            "script": STORY,
            "idea_id": iid,
            "host_id": cat["id"],
            "voice": "Mai Anh",
        },
    )
    assert r.status_code == 201, r.text
    vid = r.json()["video"]["id"]
    auth_client.post(f"/api/videos/{vid}/approve-all")
    assert auth_client.post(f"/api/videos/{vid}/generate").status_code == 200
    run_all(auth_client)
    v, props = _check(auth_client, vid, tts, voice="Mai Anh", stick=False)
    assert v.idea_id == iid and props["mascot"]["species"] == "cat"


def test_auto_trend_topic_and_reference_runs(auth_client):
    """Xu hướng / nghiên cứu đi vào ô chủ đề; video mẫu đi theo reference_id; cả hai tự động."""
    tts = _use(auth_client, ToneTTS())
    _two_per_list(auth_client)
    for body in (
        {"topic": "Lịch sử nghề hầu vua", "preset": "auto"},
        {"reference_id": make_ref(auth_client), "preset": "stickman_story"},
    ):
        run = start(auth_client, **body)
        run_all(auth_client)
        run = get(auth_client, run["id"])
        assert run["status"] == "done", run
        _check(
            auth_client,
            run["video_id"],
            tts,
            stick=True if body["preset"] == "stickman_story" else None,
        )


def test_batch_topics_and_samples_each_video_consistent(auth_client):
    tts = _use(auth_client, ToneTTS())
    _two_per_list(auth_client)
    refs = [
        make_ref(auth_client, "Nghề hầu vua"),
        make_ref(auth_client, "Nghề nếm thức ăn cho vua"),
    ]
    r = auth_client.post(
        "/api/auto/batches",
        json={"topics": ["Chuyện xưa triều đình", "Mẹo giữ rau tươi"], "preset": "auto"},
    )
    assert r.status_code == 201, r.text
    r2 = auth_client.post(
        "/api/auto/batches", json={"reference_ids": refs, "preset": "stickman_story"}
    )
    assert r2.status_code == 201, r2.text
    run_all(auth_client)
    with Session(auth_client.app.state.engine) as s:
        vids = [v.id for v in s.exec(select(Video).where(Video.user_id == 1))]
    assert len(vids) >= 4
    tracks = []
    for vid in vids:
        v, _ = _check(auth_client, vid, tts)
        tracks.append(v.music_track_id)
    auto = [t for t in tracks if t]
    assert all(a != b for a, b in zip(auto, auto[1:], strict=False))  # không lặp bài liền nhau


def test_serious_topic_auto_never_fun_music_end_to_end(auth_client):
    tts = _use(auth_client, ToneTTS())
    _two_per_list(auth_client)
    r = auth_client.post(
        "/api/videos", json={"topic": "Xe tăng 30/4", "script": WAR, "preset": "auto"}
    )
    vid = r.json()["video"]["id"]
    auth_client.post(f"/api/videos/{vid}/approve-all")
    assert auth_client.post(f"/api/videos/{vid}/generate").status_code == 200
    run_all(auth_client)
    v, _ = _check(auth_client, vid, tts)
    with Session(auth_client.app.state.engine) as s:
        assert s.get(MusicTrack, v.music_track_id).list_id not in lib.NEVER_SERIOUS


def _lines(hook: str) -> list[str]:
    """Lời riêng của từng ý tưởng (để biết câu nào thuộc video nào khi kiểm giọng)."""
    return (
        [f"{hook}?"]
        + [f"{x.rstrip('.')}, {hook.lower()}." for x in STORY.split("\n")]
        + [f"Vì sao {hook.lower()} lại biến mất?"]
    )


def _idea(client, hook: str) -> int:
    with Session(client.app.state.engine) as s:
        idea = Idea(
            user_id=1,
            topic="Chuyện xưa",
            hook=hook,
            angle="kể chuyện",
            caption="Mô tả của ý tưởng",
            script_json=json.dumps(_lines(hook), ensure_ascii=False),
        )
        s.add(idea)
        s.commit()
        return idea.id


def test_idea_auto_and_batch_keep_script_host_style_voice(auth_client):
    """Ý tưởng ở chế độ tự động và hàng loạt: giữ nguyên kịch bản của ý tưởng (không viết lại,
    không lên ý tưởng khác), đúng phong cách, người dẫn và giọng đã chọn."""
    tts = _use(auth_client, ToneTTS())
    _two_per_list(auth_client)
    one = _idea(auth_client, "Nghề lạ nhất triều đình")
    run = start(auth_client, idea_id=one, preset="stickman_story", voice="Trúc Ly")
    cat = auth_client.post(
        "/api/characters", json={"name": "Mèo Mun", "species": "cat", "voice": "Mai Anh"}
    ).json()
    two = [_idea(auth_client, "Nghề nếm cơm cho vua"), _idea(auth_client, "Nghề quạt cho vua")]
    r = auth_client.post(
        "/api/auto/batches", json={"idea_ids": two, "host_id": cat["id"], "voice": "Hải Đăng"}
    )
    assert r.status_code == 201, r.text
    run_all(auth_client)
    run = get(auth_client, run["id"])
    assert run["status"] == "done", run
    assert run["idea_id"] == one and run["voice"] == "Trúc Ly"
    v, _ = _check(auth_client, run["video_id"], tts, voice="Trúc Ly", stick=True)
    batch = [get(auth_client, x["id"]) for x in r.json()["runs"]]
    with Session(auth_client.app.state.engine) as s:
        hooks = ["Nghề nếm cơm cho vua", "Nghề quạt cho vua"]
        for vid, iid, hook, expect in [(v.id, one, "Nghề lạ nhất triều đình", None)] + [
            (b["video_id"], i, h, "cat") for b, i, h in zip(batch, two, hooks, strict=True)
        ]:
            video = s.get(Video, vid)
            said = [
                sc.narration
                for sc in s.exec(
                    select(Scene).where(Scene.video_id == vid).order_by(Scene.position)
                )
            ]
            assert " ".join(said).split() == " ".join(_lines(hook)).split()  # lời của ý tưởng
            assert video.idea_id == iid and s.get(Idea, iid).status == "used"
            if expect:
                assert s.get(Character, video.host_id).species == "cat"
                assert video.voice == "Hải Đăng"
    for b in batch:
        assert b["status"] == "done", b
        _check(auth_client, b["video_id"], tts, voice="Hải Đăng", stick=False)
