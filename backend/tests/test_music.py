"""Thư viện nhạc nền: nhạc tự tạo có tiếng, giấy phép bắt buộc, ghi công, chọn theo nội dung,
không lặp bài, chuyện nghiêm túc không nhạc vui, bật/tắt, tải bài của bạn lên."""

import math
import struct
import wave
from pathlib import Path

import numpy as np
from sqlmodel import Session, select

from reelaff.models import MusicTrack, Video
from reelaff.music import library as lib
from reelaff.music.generate import RATE, RECIPES, render
from tests.test_freeform import create_free
from tests.test_style_pick import STORY

TIPS = (
    "Mẹo nhanh giữ rau tươi cả tuần trong tủ lạnh.\n"
    "Bọc rau bằng khăn giấy khô rồi cho vào hộp kín.\n"
    "Thử ngay hôm nay nhé."
)
WAR = (
    "Ngày 30 tháng 4 năm 1975, chiếc xe tăng 390 húc đổ cổng chính Dinh Độc Lập.\n"
    "Chiến tranh kết thúc sau nhiều năm mất mát.\n"
    "Sự kiện lịch sử này được nhắc lại mỗi năm."
)


def _wav(path: Path, secs: float = 2.0) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(16000)
        w.writeframes(
            b"".join(
                struct.pack("<h", int(6000 * math.sin(i / 7))) for i in range(int(16000 * secs))
            )
        )


def _root(client) -> Path:
    return client.app.state.ctx.pipeline.media_root


def _add(client, list_id: str, title: str, **kw) -> int:
    name = f"t-{list_id}-{title}.wav".replace(" ", "_")
    _wav(lib.music_dir(_root(client)) / name)
    kw.setdefault("source", "generated")
    kw.setdefault("license_name", lib.GENERATED_LICENSE)
    with Session(client.app.state.engine) as s:
        t = MusicTrack(slug=name, list_id=list_id, title=title, file_name=name, duration=2, **kw)
        s.add(t)
        s.commit()
        return t.id


def _two_per_list(client) -> None:
    for lid in lib.LISTS:
        _add(client, lid, f"{lid} A")
        _add(client, lid, f"{lid} B")


# ---------- Nhạc tự tạo ----------


def test_every_generated_track_is_a_real_non_silent_loop():
    assert len(RECIPES) == 24
    assert {r.list_id for r in RECIPES} == set(lib.LISTS)
    for lid in lib.LISTS:
        assert sum(r.list_id == lid for r in RECIPES) == 4
    for r in RECIPES[::5]:  # một phần để test nhanh; cả 24 bản kiểm tra ở test seed
        s = render(r)
        secs = len(s) / RATE
        rms = float(np.sqrt(np.mean(s**2)))
        assert 10 <= secs <= 40, (r.title, secs)
        assert 0.1 <= rms <= 0.14 and float(np.abs(s).max()) <= 0.95  # có tiếng, không vỡ


def test_seed_writes_all_tracks_with_licence_and_hash_once(tmp_path):
    from sqlalchemy import create_engine
    from sqlmodel import SQLModel

    from reelaff.music.library import seed_generated

    engine = create_engine(f"sqlite:///{tmp_path / 'm.db'}")
    SQLModel.metadata.create_all(engine)
    with Session(engine) as s:
        assert seed_generated(s, tmp_path) == 24
        assert seed_generated(s, tmp_path) == 0  # chạy lại không tạo trùng
        rows = s.exec(select(MusicTrack)).all()
    assert len(rows) == 24
    for t in rows:
        assert t.license_name and t.sha256 and t.duration > 5 and not lib.license_problem(t)
        assert (tmp_path / "music" / t.file_name).is_file()
        assert not lib.needs_credit(t)


# ---------- Giấy phép ----------


def test_track_without_licence_data_is_never_used():
    base = dict(slug="x", list_id="ke_chuyen", title="X", file_name="x.wav")
    assert lib.license_problem(MusicTrack(**base, license_name=""))
    assert lib.license_problem(
        MusicTrack(**base, source="incompetech", license_name=lib.CC_BY, license_url=lib.CC_BY_URL)
    )  # thiếu nguồn
    cc = MusicTrack(
        **base,
        source="incompetech",
        source_url="https://incompetech.com/x",
        license_name=lib.CC_BY,
        license_url=lib.CC_BY_URL,
    )
    assert "ghi công" in lib.license_problem(cc)
    cc.credit_text = lib.kevin_credit("X")
    assert lib.license_problem(cc) == "" and lib.needs_credit(cc)
    assert lib.license_problem(MusicTrack(**base, source="upload", license_name="Của tôi"))


def test_unlicensed_track_is_skipped_by_auto_pick(auth_client):
    _add(auth_client, "nang_dong", "Không giấy phép", license_name="")
    ok = _add(auth_client, "nang_dong", "Có giấy phép")
    v = create_free(auth_client, script=TIPS, topic="Mẹo giữ rau", preset="auto")["video"]
    assert v["music_track_id"] == ok


# ---------- Chọn theo nội dung ----------


def test_mood_mapping_story_tips_and_serious(auth_client):
    _two_per_list(auth_client)
    story = create_free(auth_client, script=STORY, topic="Chuyện xưa", preset="auto")["video"]
    tips = create_free(auth_client, script=TIPS, topic="Mẹo giữ rau", preset="auto")["video"]
    war = create_free(auth_client, script=WAR, topic="Xe tăng 30/4", preset="auto")["video"]
    with Session(auth_client.app.state.engine) as s:
        lid = {
            v["id"]: s.get(MusicTrack, s.get(Video, v["id"]).music_track_id).list_id
            for v in (story, tips, war)
        }
    assert lid[story["id"]] in ("ke_chuyen", "trang_trong")
    assert lid[tips["id"]] == "nang_dong"
    assert lid[war["id"]] in lib.SERIOUS_LISTS and lid[war["id"]] not in lib.NEVER_SERIOUS
    assert "nhạc “" in war["style_reason"]  # dòng lý do nêu đúng tên bài


def test_serious_story_never_gets_fun_music_even_if_only_fun_exists(auth_client):
    _add(auth_client, "vui_nhon", "Vui")
    _add(auth_client, "nang_dong", "Nhanh")
    war = create_free(auth_client, script=WAR, topic="Xe tăng 30/4", preset="auto")["video"]
    assert war["music_track_id"] is None and "không nhạc" in war["style_reason"]


def test_no_repeat_in_consecutive_videos(auth_client):
    _add(auth_client, "nang_dong", "Một")
    _add(auth_client, "nang_dong", "Hai")
    ids = [
        create_free(auth_client, script=TIPS, topic=f"Mẹo {i}", preset="auto")["video"][
            "music_track_id"
        ]
        for i in range(4)
    ]
    assert all(a != b for a, b in zip(ids, ids[1:], strict=False)), ids


def test_banned_track_is_skipped_and_favourite_first(auth_client):
    a = _add(auth_client, "nang_dong", "A")
    b = _add(auth_client, "nang_dong", "B")
    c = _add(auth_client, "nang_dong", "C")
    assert auth_client.put(f"/api/music/{a}/pref", json={"banned": True}).json()["banned"]
    assert auth_client.put(f"/api/music/{c}/pref", json={"favorite": True}).json()["favorite"]
    v = create_free(auth_client, script=TIPS, topic="Mẹo 1", preset="auto")["video"]
    assert v["music_track_id"] == c
    v2 = create_free(auth_client, script=TIPS, topic="Mẹo 2", preset="auto")["video"]
    assert v2["music_track_id"] == b  # không lặp bài vừa dùng, không bao giờ bài đã cấm


def test_music_off_by_request_or_setting(auth_client):
    _two_per_list(auth_client)
    v = create_free(auth_client, script=TIPS, topic="Mẹo", preset="auto", music="off")["video"]
    assert v["music_track_id"] is None and "tắt nhạc" in v["style_reason"]
    assert auth_client.put("/api/music/settings", json={"auto_music": False}).json() == {
        "auto_music": False
    }
    v = create_free(auth_client, script=TIPS, topic="Mẹo 2", preset="auto")["video"]
    assert v["music_track_id"] is None


def test_existing_video_music_is_not_changed(auth_client):
    old = create_free(auth_client, script=TIPS, topic="Mẹo cũ")["video"]  # thư viện còn trống
    assert old["music_track_id"] is None
    _two_per_list(auth_client)
    lib_now = auth_client.get("/api/music").json()
    assert len(lib_now["tracks"]) == 12 and lib_now["lists"][0]["count"] == 2
    again = auth_client.get(f"/api/videos/{old['id']}/storyboard").json()["video"]
    assert again["music_track_id"] is None  # video đã có không bị gắn nhạc sau


def test_hand_picked_style_still_gets_auto_music(auth_client):
    _two_per_list(auth_client)
    v = create_free(auth_client, script=TIPS, topic="Mẹo")["video"]  # phong cách mặc định
    assert v["music_track_id"] and v["style_reason"].startswith("Nhạc tự chọn: “")
    s = create_free(auth_client, script=WAR, topic="Xe tăng", preset="stickman_story")["video"]
    with Session(auth_client.app.state.engine) as ses:
        assert ses.get(MusicTrack, s["music_track_id"]).list_id not in lib.NEVER_SERIOUS
    off = create_free(auth_client, script=TIPS, topic="Mẹo 3", music="off")["video"]
    assert off["music_track_id"] is None


# ---------- Ghi công ----------


def _cc_track(client) -> int:
    return _add(
        client,
        "nang_dong",
        "Bài CC",
        source="incompetech",
        source_url="https://incompetech.com/music/royalty-free/x",
        license_name=lib.CC_BY,
        license_url=lib.CC_BY_URL,
        credit_text=lib.kevin_credit("Bài CC"),
    )


def test_cc_by_credit_is_added_and_survives_caption_edits(auth_client):
    tid = _cc_track(auth_client)
    v = create_free(auth_client, script=TIPS, topic="Mẹo giữ rau")["video"]
    sb = auth_client.post(f"/api/videos/{v['id']}/music-track", json={"track_id": tid})
    assert sb.status_code == 200, sb.text
    with Session(auth_client.app.state.engine) as s:
        vv = s.get(Video, v["id"])
        assert vv.music_credit == lib.kevin_credit("Bài CC")
        assert vv.caption.rstrip().endswith("Nhạc: " + lib.kevin_credit("Bài CC"))
        # bạn sửa caption và xoá dòng ghi công -> lúc đăng vẫn gắn lại
        vv.post_caption = "Caption tôi tự viết"
        s.add(vv)
        s.commit()
    assert lib.with_music_credit("Caption tôi tự viết", lib.kevin_credit("Bài CC")).endswith(
        "Nhạc: " + lib.kevin_credit("Bài CC")
    )
    # bỏ nhạc -> bỏ luôn dòng ghi công
    auth_client.post(f"/api/videos/{v['id']}/music-track", json={"track_id": None})
    with Session(auth_client.app.state.engine) as s:
        vv = s.get(Video, v["id"])
        assert vv.music_credit == "" and "Nhạc:" not in (vv.caption or "")


def test_generated_track_needs_no_credit(auth_client):
    tid = _add(auth_client, "nang_dong", "Tự tạo")
    v = create_free(auth_client, script=TIPS, topic="Mẹo")["video"]
    auth_client.post(f"/api/videos/{v['id']}/music-track", json={"track_id": tid})
    with Session(auth_client.app.state.engine) as s:
        vv = s.get(Video, v["id"])
        assert vv.music_credit == "" and "Nhạc:" not in (vv.caption or "")


def test_credit_line_helper_is_idempotent():
    c = lib.kevin_credit("A")
    once = lib.with_music_credit("Xin chào\n\n#tag", c)
    assert lib.with_music_credit(once, c) == once
    assert lib.with_music_credit(once, "") == "Xin chào\n\n#tag"


# ---------- Tải bài của bạn lên ----------


def _wav_bytes() -> bytes:
    p = Path(__file__).parent / "_tmp_up.wav"
    _wav(p, 1.0)
    data = p.read_bytes()
    p.unlink()
    return data


def test_upload_requires_rights_and_lands_in_list(auth_client):
    files = {"file": ("bai.wav", _wav_bytes(), "audio/wav")}
    r = auth_client.post(
        "/api/music/upload",
        files=files,
        data={"title": "Bài của tôi", "list_id": "nhe_nhang", "rights": "false"},
    )
    assert r.status_code == 422 and "quyền" in r.text
    r = auth_client.post(
        "/api/music/upload",
        files={"file": ("bai.wav", _wav_bytes(), "audio/wav")},
        data={"title": "Bài của tôi", "list_id": "nhe_nhang", "rights": "true"},
    )
    assert r.status_code == 201, r.text
    t = r.json()
    assert t["mine"] and t["usable"] and t["list_id"] == "nhe_nhang" and t["duration"] > 0.5
    assert auth_client.get(t["url"]).status_code == 200


def test_own_lists_crud(auth_client):
    a = _add(auth_client, "hoi_hop", "A")
    r = auth_client.post("/api/music/lists", json={"name": "Kênh lịch sử", "track_ids": [a, a]})
    assert r.status_code == 201 and r.json()["track_ids"] == [a]
    lid = r.json()["id"]
    assert auth_client.get("/api/music").json()["my_lists"][0]["name"] == "Kênh lịch sử"
    assert (
        auth_client.put(f"/api/music/lists/{lid}", json={"name": "Đổi", "track_ids": []}).json()[
            "track_ids"
        ]
        == []
    )
    assert auth_client.delete(f"/api/music/lists/{lid}").status_code == 204


def test_tiktok_pack_and_publish_carry_the_credit(auth_client):
    from tests.test_queue import _new_free

    tid = _cc_track(auth_client)
    vid = _new_free(auth_client)
    with Session(auth_client.app.state.engine) as s:
        v = s.get(Video, vid)
        t = s.get(MusicTrack, tid)
        from reelaff.models import User

        lib.attach(
            s,
            s.get(User, v.user_id),
            v,
            t,
            _root(auth_client),
            auth_client.app.state.ctx.pipeline.media_dir(vid),
        )
        v.post_caption = "Tôi viết lại caption, quên ghi công #meohay"
        s.add(v)
        s.commit()
    p = auth_client.get(f"/api/videos/{vid}/tiktok").json()
    line = "Nhạc: " + lib.kevin_credit("Bài CC")
    assert p["music_credit"] == line
    assert p["caption"].rstrip().endswith(line) and line in p["description"]
    assert p["caption"].count("Nhạc:") == 1


def test_mix_preview_ducks_music_under_voice(auth_client):
    import shutil as sh

    import pytest

    from reelaff.tts.previews import wav_stats
    from tests.test_voices import ToneTTS, _use

    if not sh.which("ffmpeg"):
        pytest.skip("máy test không có ffmpeg")
    _use(auth_client, ToneTTS())
    tid = _add(auth_client, "nhe_nhang", "Nền")
    r = auth_client.post(f"/api/music/{tid}/mix-preview", json={"voice": "Trúc Ly"})
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["status"] == "ready" and d["voice"] == "Trúc Ly"
    audio = auth_client.get(d["url"])
    assert audio.status_code == 200
    out = lib.music_dir(_root(auth_client)) / "mix" / d["url"].rsplit("/", 1)[1]
    secs, rms = wav_stats(out)
    assert 8 <= secs <= 9.5 and rms > 0.02
