"""Trình chỉnh sửa video: nhãn dán, nhân bản cảnh, nhạc nền, props xem trước, Lưu & dựng lại."""

from sqlmodel import Session

from reelaff.rebuild import advance_rebuilds
from tests.test_storyboard import create, drain, product_id, sb  # noqa: F401

MP3 = b"ID3\x03\x00\x00\x00" + b"\x00" * 256


def built(client, pid):
    vid = create(client, pid)["video"]["id"]
    client.post(f"/api/videos/{vid}/approve-all")
    client.post(f"/api/videos/{vid}/generate")
    drain(client)
    client.post(f"/api/videos/{vid}/assemble")
    drain(client)
    assert sb(client, vid)["video"]["status"] == "pending_review"
    return vid


def tick(client):
    with Session(client.app.state.engine) as s:
        return advance_rebuilds(s)


def test_stickers_keep_voice_and_reach_render(auth_client, product_id, renderer):  # noqa: F811
    vid = built(auth_client, product_id)
    s0 = sb(auth_client, vid)["scenes"][0]
    audio = s0["audio_url"]
    res = auth_client.patch(
        f"/api/scenes/{s0['id']}",
        json={"stickers": [{"text": "🔥 Hot", "x": 20, "y": 15, "size": 1.4}]},
    )
    data = res.json()
    s = data["scenes"][0]
    assert s["stickers"] == [{"text": "🔥 Hot", "x": 20.0, "y": 15.0, "size": 1.4}]
    assert s["audio_url"] == audio and s["status"] == "draft"  # chỉ đổi hình: giữ giọng
    assert data["video"]["status"] == "draft" and data["video"]["render_url"] is None
    too_many = auth_client.patch(f"/api/scenes/{s0['id']}", json={"stickers": [{"text": "a"}] * 5})
    assert too_many.status_code == 422

    # Lưu & dựng lại: chỉ cảnh đã đổi được tạo lại, rồi tự dựng video
    stills = len(renderer.stills)
    data = auth_client.post(f"/api/videos/{vid}/rebuild").json()
    assert data["video"]["rebuild_pending"] and data["scenes"][0]["status"] == "queued"
    assert all(x["status"] == "done" for x in data["scenes"][1:])
    drain(auth_client)
    assert len(renderer.stills) == stills + 1
    assert tick(auth_client) == 1
    drain(auth_client)
    data = sb(auth_client, vid)
    assert data["video"]["status"] == "pending_review" and not data["video"]["rebuild_pending"]
    assert data["video"]["render_url"].endswith("final-v2.mp4")
    assert renderer.renders[-1]["scenes"][0]["stickers"][0]["text"] == "🔥 Hot"
    # Không đổi gì thì không dựng lại
    assert auth_client.post(f"/api/videos/{vid}/rebuild").status_code == 409


def test_duplicate_scene(auth_client, product_id):  # noqa: F811
    vid = create(auth_client, product_id)["video"]["id"]
    before = sb(auth_client, vid)["scenes"]
    data = auth_client.post(f"/api/scenes/{before[1]['id']}/duplicate").json()
    after = data["scenes"]
    assert len(after) == len(before) + 1
    assert after[2]["narration"] == before[1]["narration"] and after[2]["id"] != before[1]["id"]
    assert [s["position"] for s in after] == list(range(len(after)))
    assert after[2]["status"] == "draft" and not after[2]["approved"]


def test_music_upload_volume_delete(auth_client, product_id, renderer):  # noqa: F811
    vid = built(auth_client, product_id)
    bad = auth_client.post(
        f"/api/videos/{vid}/music", files={"file": ("x.mp3", b"not audio", "audio/mpeg")}
    )
    assert bad.status_code == 422
    data = auth_client.post(
        f"/api/videos/{vid}/music", files={"file": ("nhac-cua-toi.mp3", MP3, "audio/mpeg")}
    ).json()
    v = data["video"]
    assert v["music_name"] == "nhac-cua-toi.mp3" and v["music_url"].endswith(".mp3")
    assert v["status"] == "draft"  # đổi nhạc -> cần dựng lại
    assert auth_client.get(v["music_url"]).content == MP3
    v = auth_client.patch(f"/api/videos/{vid}/music", json={"volume": 0.4}).json()["video"]
    assert v["music_volume"] == 0.4
    assert auth_client.patch(f"/api/videos/{vid}/music", json={"volume": 2}).status_code == 422

    # Mọi cảnh vẫn xong -> dựng ngay, nhạc đi vào props
    data = auth_client.post(f"/api/videos/{vid}/rebuild").json()
    assert data["video"]["status"] == "rendering"
    drain(auth_client)
    props = renderer.renders[-1]
    assert props["music"].startswith("music-") and props["musicVolume"] == 0.4

    v = auth_client.delete(f"/api/videos/{vid}/music").json()["video"]
    assert v["music_url"] is None and v["music_name"] == ""


def test_editor_props_use_urls(auth_client, product_id):  # noqa: F811
    vid = built(auth_client, product_id)
    p = auth_client.get(f"/api/videos/{vid}/editor-props").json()
    assert p["productImage"].startswith("https://")
    assert all(s["audio"].startswith(f"/api/videos/{vid}/media/") for s in p["scenes"])
    assert p["disclosure"] and p["music"] is None
    assert not any(str(s.get("image") or "").startswith("data:") for s in p["scenes"])


def test_rebuild_stops_when_scene_fails(auth_client, product_id, renderer):  # noqa: F811
    vid = built(auth_client, product_id)
    s0 = sb(auth_client, vid)["scenes"][0]
    auth_client.patch(f"/api/scenes/{s0['id']}", json={"caption": "Mới"})
    auth_client.post(f"/api/videos/{vid}/rebuild")
    renderer.fail_next = 1
    drain(auth_client)
    tick(auth_client)
    data = sb(auth_client, vid)
    assert data["scenes"][0]["status"] == "failed"
    assert not data["video"]["rebuild_pending"] and data["video"]["status"] == "draft"


def test_remotion_inlines_music(tmp_path):
    from reelaff.storyboard.pipeline import RemotionCli

    (tmp_path / "music-1.mp3").write_bytes(b"ID3")
    out = RemotionCli.inline_audio({"scenes": [], "music": "music-1.mp3"}, tmp_path)
    assert out["music"] == "data:audio/mpeg;base64,SUQz"
    assert RemotionCli.inline_audio({"scenes": [], "music": None}, tmp_path)["music"] is None
