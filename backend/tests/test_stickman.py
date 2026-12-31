"""Người que kể chuyện: nhân vật, mẫu video, âm thanh tự tổng hợp, bộ đăng bài + ảnh bìa."""

import io
import wave

from PIL import Image
from sqlmodel import Session, select

from reelaff.models import Character, Scene, Video
from reelaff.publishing.kit import cover_title, engagement_question, make_cover
from reelaff.storyboard.acting import ACTING_TEMPLATES
from reelaff.storyboard.pipeline import video_props
from reelaff.storyboard.sfx import KINDS, sfx_props, wav_bytes
from tests.test_freeform import create_free
from tests.test_queue import _rendered


def test_sfx_are_synthesized_short_mono_wavs(tmp_path):
    for k in KINDS:
        with wave.open(io.BytesIO(wav_bytes(k))) as w:
            assert w.getnchannels() == 1 and 0.05 < w.getnframes() / w.getframerate() < 1.0
    assert wav_bytes("pop") == wav_bytes("pop")  # cố định
    props = sfx_props(tmp_path)
    assert set(props) == set(KINDS) and all(
        v.startswith("data:audio/wav;base64,") for v in props.values()
    )
    assert (tmp_path / "sfx" / "ding.wav").is_file()


def test_character_hair_and_species(auth_client):
    opts = auth_client.get("/api/characters").json()
    assert any(s["id"] == "stickman" for s in opts["species"])
    assert {h["id"] for h in opts["hairs"]} >= {"none", "short", "bun"}
    body = {
        "name": "Que",
        "species": "stickman",
        "hair": "bun",
        "color": "#1F2937",
        "accent": "#E63946",
    }
    ch = auth_client.post("/api/characters", json=body)
    assert ch.status_code == 201, ch.text
    assert ch.json()["hair"] == "bun" and ch.json()["species_label"] == "Người que"
    bad = auth_client.post("/api/characters", json={**body, "hair": "mohawk"})
    assert bad.status_code == 422


def test_stickman_story_preset(auth_client, settings):
    sb = create_free(auth_client, preset="stickman_story")
    v = sb["video"]
    assert v["look"] == "whiteboard" and v["sfx"] is True
    with Session(auth_client.app.state.engine) as s:
        video = s.get(Video, v["id"])
        host = s.get(Character, video.host_id)
        assert host.species == "stickman" and host.name == "Que"
        scenes = s.exec(select(Scene).where(Scene.video_id == video.id)).all()
        assert all(sc.template in ACTING_TEMPLATES and sc.acting_json for sc in scenes)
        props = video_props(video, None, list(scenes), None, s)
        assert props["look"] == "whiteboard" and set(props["sfx"]) == set(KINDS)
        assert props["mascot"]["species"] == "stickman" and props["mascot"]["hair"] == "short"
    # lần sau dùng lại đúng người que đó, không tạo thêm
    again = create_free(auth_client, preset="stickman_story")["video"]["id"]
    with Session(auth_client.app.state.engine) as s:
        assert s.get(Video, again).host_id == video.host_id
    # đổi phong cách trong trình chỉnh sửa
    r = auth_client.patch(f"/api/videos/{v['id']}", json={"look": "paint", "sfx": False})
    assert r.status_code == 200 and r.json()["video"]["look"] == "paint"
    assert auth_client.patch(f"/api/videos/{v['id']}", json={"look": "neon"}).status_code == 422


def test_choosing_stickman_host_forces_whiteboard_and_rig(auth_client):
    stick = auth_client.post(
        "/api/characters",
        json={
            "name": "Que Ngố",
            "species": "stickman",
            "hair": "curly",
            "color": "#1F2937",
            "accent": "#E63946",
        },
    ).json()
    for preset in ("", "auto"):
        sb = create_free(auth_client, host_id=stick["id"], preset=preset)
        v = sb["video"]
        assert v["host_species"] == "stickman" and v["host_name"] == "Que Ngố"
        assert v["host_rig"]["species"] == "stickman" and v["host_rig"]["hair"] == "curly"
        assert v["look"] == "whiteboard" and v["sfx"] is True
        assert any(h["id"] == stick["id"] and h["species"] == "stickman" for h in sb["hosts"])
    # tạo video mặc định (Vẹt) rồi đổi người dẫn sang Người que ngay trên trang Phân cảnh
    plain = create_free(auth_client, preset="")["video"]
    assert plain["look"] == "color" and plain["host_species"] != "stickman"
    r = auth_client.patch(f"/api/videos/{plain['id']}", json={"host_id": stick["id"]})
    switched = r.json()["video"]
    assert (
        switched["host_species"] == "stickman"
        and switched["look"] == "whiteboard"
        and switched["sfx"] is True
    )
    # Tư thế riêng của người que + poseCustom + tốc độ đọc kiểu CapCut (0.5..2.0)
    sb_scenes = auth_client.get(f"/api/videos/{plain['id']}/storyboard").json()["scenes"]
    sc_id = sb_scenes[0]["id"]
    p_res = auth_client.patch(f"/api/scenes/{sc_id}", json={"pose": "hands_hips"})
    assert p_res.status_code == 200 and p_res.json()["scenes"][0]["pose"] == "hands_hips"
    ep = auth_client.get(f"/api/videos/{plain['id']}/editor-props").json()
    assert ep["scenes"][0]["pose"] == "hands_hips" and ep["scenes"][0]["poseCustom"] is True
    sp = auth_client.patch(f"/api/videos/{plain['id']}", json={"speech_rate": 1.75})
    assert sp.status_code == 200 and sp.json()["video"]["speech_rate"] == 1.75


def test_publishing_kit_and_cover(auth_client, tmp_path):
    assert cover_title("", "Vẹt biết hết nè! Nửa đêm hai giờ sáng vua gọi bạn dậy đi vệ sinh.") == (
        "Nửa đêm hai giờ sáng vua gọi bạn dậy đi…"
    )
    assert "Que" in engagement_question("Nghề hầu vua", "Que")
    frame = tmp_path / "f.png"
    Image.new("RGB", (1920, 1080), "#3366aa").save(frame)
    out = make_cover(frame, "NGHỀ LẠ NHẤT LỊCH SỬ", "#E63946", tmp_path / "c.jpg")
    assert Image.open(out).size == (1080, 1920)
    vid = create_free(auth_client)["video"]["id"]
    _rendered(auth_client, vid)
    p = auth_client.get(f"/api/videos/{vid}/tiktok").json()
    assert p["post_title"] and p["description"] and "?" in p["pinned_comment"]
    assert "http" not in p["description"] and p["cover_url"] == f"/api/videos/{vid}/cover.jpg"
    img = auth_client.get(p["cover_url"])  # chưa có file video thật -> nền trơn + tiêu đề
    assert img.status_code == 200 and img.headers["content-type"] == "image/jpeg"
    assert Image.open(io.BytesIO(img.content)).size == (1080, 1920)
