"""Chuỗi giữ thiết lập cho mọi tập: giọng cố định của từng nhân vật, phong cách hình, khung hình.
Tập ngoài chuỗi giữ thiết lập riêng. Đổi giọng khi tập cũ đã có tiếng thì hỏi trước."""

from sqlmodel import Session, select

from reelaff.models import Scene, Video
from reelaff.tts.engine import PRESET_VOICES
from tests.test_storyboard import drain

V1, V2, V3 = PRESET_VOICES[1], PRESET_VOICES[2], PRESET_VOICES[3]
SCRIPT = "Que: Hôm nay kể chuyện gặt lúa.\nMây: Gặt bằng gì thế?\nQue: Bằng liềm, từng nắm một."


def chars(client):
    return client.get("/api/characters").json()["characters"]


def make_series(client, **extra):
    cs = chars(client)
    host, guest = cs[0]["id"], cs[1]["id"]
    body = {"name": "Chuyện làng", "host_id": host, "guest_id": guest, **extra}
    res = client.post("/api/series", json=body)
    assert res.status_code == 201, res.text
    return res.json(), host, guest


def new_video(client, series_id=None, **extra):
    body = {"topic": "Gặt lúa", "script": SCRIPT, **extra}
    if series_id:
        body["series_id"] = series_id
    res = client.post("/api/videos", json=body)
    assert res.status_code == 201, res.text
    return res.json()["video"]["id"]


def get(client, vid) -> Video:
    with Session(client.app.state.engine) as db:
        return db.get(Video, vid)


def test_series_voice_and_style_apply_to_every_new_episode(auth_client):
    s, host, guest = make_series(auth_client)
    # đặt giọng sau khi biết id (chưa có tập nào nên không cần hỏi)
    body = {
        "name": s["name"],
        "host_id": host,
        "guest_id": guest,
        "voices": {str(host): V1, str(guest): V2},
        "look": "mono",
        "aspect": "1:1",
    }
    res = auth_client.put(f"/api/series/{s['id']}", json=body)
    assert res.status_code == 200, res.text
    assert res.json()["voices"] == {str(host): V1, str(guest): V2}
    # người dùng chọn giọng khác ở form: chuỗi vẫn giữ giọng cố định của nhân vật
    ids = [new_video(auth_client, s["id"], voice=V3) for _ in range(3)]
    for n, vid in enumerate(ids, 1):
        v = get(auth_client, vid)
        assert v.episode == n
        assert (v.voice, v.friend_voice) == (V1, V2)
        assert (v.look, v.aspect) == ("mono", "1:1")
    detail = auth_client.get(f"/api/series/{s['id']}").json()
    assert [e["episode"] for e in detail["episode_list"]] == [1, 2, 3]
    cast = {c["id"]: c for c in detail["cast"]}
    assert cast[host]["voice"] == V1 and cast[host]["from"] == "series"
    assert cast[guest]["voice"] == V2 and cast[guest]["role"] == "guest"


def test_video_outside_series_keeps_its_own_settings(auth_client):
    s, host, guest = make_series(auth_client)
    auth_client.put(
        f"/api/series/{s['id']}",
        json={
            "name": "Chuyện làng",
            "host_id": host,
            "guest_id": guest,
            "voices": {str(host): V1},
            "look": "mono",
        },
    )
    vid = new_video(auth_client, None, voice=V3, host_id=host, aspect="16:9")
    v = get(auth_client, vid)
    assert v.series_id is None and v.voice == V3 and v.aspect == "16:9"
    assert v.look != "mono"


def test_series_rejects_non_preset_voice(auth_client):
    cs = chars(auth_client)
    res = auth_client.post(
        "/api/series",
        json={"name": "X", "host_id": cs[0]["id"], "voices": {str(cs[0]["id"]): "giong-la"}},
    )
    assert res.status_code == 422


def test_changing_voice_asks_before_rereading_voiced_episodes(auth_client):
    s, host, guest = make_series(auth_client)
    base = {"name": "Chuyện làng", "host_id": host, "guest_id": guest}
    auth_client.put(f"/api/series/{s['id']}", json={**base, "voices": {str(host): V1}})
    vid = new_video(auth_client, s["id"])
    auth_client.post(f"/api/videos/{vid}/approve-all")
    auth_client.post(f"/api/videos/{vid}/generate")
    drain(auth_client)
    with Session(auth_client.app.state.engine) as db:
        voiced = [sc for sc in db.exec(select(Scene).where(Scene.video_id == vid)) if sc.audio_path]
        assert voiced and all(
            sc.voice_used in (V1, None) or sc.speaker == "friend" for sc in voiced
        )

    change = {**base, "voices": {str(host): V2}}
    ask = auth_client.put(f"/api/series/{s['id']}", json=change)
    assert ask.status_code == 409
    detail = ask.json()["detail"]
    assert detail["code"] == "voice_reread" and detail["episodes"] == 1 and detail["scenes"] >= 1
    # chưa đồng ý thì không đổi gì
    assert auth_client.get(f"/api/series/{s['id']}").json()["voices"] == {str(host): V1}
    assert get(auth_client, vid).voice == V1

    # chỉ tập mới: tập cũ giữ giọng và tiếng cũ
    res = auth_client.put(f"/api/series/{s['id']}", json={**change, "reapply": "new"})
    assert res.status_code == 200 and "revoiced" not in res.json()
    assert get(auth_client, vid).voice == V1
    assert get(auth_client, new_video(auth_client, s["id"])).voice == V2

    # cả tập cũ: đổi giọng, các cảnh đã có tiếng về nháp chờ đọc lại (app không tự đọc lại)
    back = {**base, "voices": {str(host): V3}, "reapply": "all"}
    res = auth_client.put(f"/api/series/{s['id']}", json=back)
    assert res.status_code == 200, res.text
    assert res.json()["revoiced"]["changed"] == 2
    assert get(auth_client, vid).voice == V3
    with Session(auth_client.app.state.engine) as db:
        host_scenes = [
            sc
            for sc in db.exec(select(Scene).where(Scene.video_id == vid))
            if sc.speaker != "friend"
        ]
        assert host_scenes and all(sc.audio_path is None for sc in host_scenes)


def test_host_name_prefix_is_not_read_aloud():
    from reelaff.freeform import split_free

    script = "Tèo: Ngày xưa gặt lúa thế nào?\nMai: Cả làng ra đồng.\nTèo: Gặt bằng liềm à?"
    drafts = split_free(script, "Mai", True, "", host_name="Tèo")
    assert [d.narration for d in drafts] == [
        "Ngày xưa gặt lúa thế nào?",
        "Cả làng ra đồng.",
        "Gặt bằng liềm à?",
    ]
    assert [d.speaker for d in drafts] == ["mascot", "friend", "mascot"]
