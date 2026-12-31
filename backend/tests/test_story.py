"""Truyện nhiều tập: dàn nhân vật + giọng cố định, dàn ý duyệt trước, từng tập theo quy chế,
trí nhớ truyện, mỗi câu một giọng, thứ tự lên lịch. Không có lần gọi AI thật nào (AI giả)."""

from datetime import timedelta

from sqlmodel import Session, select

from reelaff.models import Scene, Video, VideoStatus, utcnow
from reelaff.story import assign_voices, normalize_lines
from tests.test_references import _connect_gemini
from tests.test_storyboard import drain

OUTLINE = {
    "title": "Chiếc chìa khoá đồng",
    "logline": "Ba bạn nhỏ lần theo chiếc chìa khoá đồng tới bí mật của thư viện trường.",
    "episodes": [
        {
            "title": "Chiếc chìa khoá lạ",
            "summary": "Bin tìm thấy chiếc chìa khoá đồng dưới gốc bàng sau trường. Na thấy "
            "hình con cá khắc trên chìa.",
            "question": "Chìa khoá mở cửa nào?",
            "cliff": "Cánh cửa sắt khoá kín dưới tầng hầm thư viện",
        },
        {
            "title": "Tầng hầm thư viện",
            "summary": "Ba bạn xuống tầng hầm thư viện, mở cánh cửa sắt và thấy cuốn nhật ký cũ.",
            "question": "Ai viết cuốn nhật ký?",
            "cliff": "Trang cuối nhật ký ghi tên ông Tư bảo vệ",
        },
        {
            "title": "Bí mật của ông Tư",
            "summary": "Ông Tư kể chuyện cuốn nhật ký và trả chìa khoá về chỗ cũ.",
            "question": "Vì sao ông Tư giữ bí mật?",
            "cliff": "",
        },
    ],
}

EP1 = [
    ("Bin", "Dưới gốc bàng có một chiếc chìa khoá đồng.", "surprised", "chỉ tay"),
    ("Na", "Đưa tớ xem nào, trên chìa có khắc hình con cá.", "happy", ""),
    ("Mít", "Hình con cá là dấu của thư viện trường mình.", "excited", "đọc sách"),
    ("Người dẫn truyện", "Ba bạn chạy một mạch tới thư viện.", "neutral", "chạy"),
    ("Bin", "Cửa trước thư viện không có ổ nào vừa với chìa.", "sad", ""),
    ("Na", "Vậy chiếc chìa khoá đồng này mở cửa nào?", "neutral", "suy nghĩ"),
    ("Mít", "Nó mở cánh cửa sắt dưới tầng hầm thư viện!", "excited", ""),
    (
        "Người dẫn truyện",
        "Nhưng sau cánh cửa sắt dưới tầng hầm thư viện là cái gì?",
        "neutral",
        "",
    ),
]


def _plan(lines, payoff=7, ending="next_episode"):
    return {
        "hooks": [
            {
                "type": "mystery",
                "text": lines[0][1],
                "promise": "Chiếc chìa khoá đồng mở cửa nào?",
                "payoff_scene": payoff,
                "payoff_quote": lines[payoff - 1][1][:30],
            },
            {
                "type": "question",
                "text": "Chìa khoá đồng này mở cửa nào?",
                "promise": "Cửa nào?",
                "payoff_scene": payoff,
                "payoff_quote": lines[payoff - 1][1][:30],
            },
            {
                "type": "story_open",
                "text": "Bin vừa đào được một thứ lạ.",
                "promise": "Thứ gì?",
                "payoff_scene": 1,
                "payoff_quote": lines[0][1][:20],
            },
        ],
        "chosen": 0,
        "beats": [
            {"scene": i + 1, "type": "new_info", "new_info": t[:40], "tension": min(5, 1 + i // 2)}
            for i, (_, t, _, _) in enumerate(lines)
        ],
        "ending": {"type": ending, "line": lines[-1][1]},
    }


def _ep(lines, **kw):
    return {
        "lines": [{"speaker": s, "text": t, "emotion": e, "action": a} for s, t, e, a in lines],
        "caption": "Chiếc chìa khoá đồng dưới gốc bàng",
        "plan": _plan(lines, **kw),
        "memory": {
            "facts": ["Bin tìm thấy chìa khoá đồng khắc hình con cá"],
            "relations": ["Bin, Na, Mít là bạn cùng lớp"],
            "open_threads": ["Sau cánh cửa sắt dưới tầng hầm là gì?"],
        },
    }


class FakeStoryLLM:
    provider = "gemini"
    model = "fake"

    def __init__(self, episodes):
        self.calls: list[str] = []
        self.prompts: list[str] = []
        self.episodes = list(episodes)

    def parse(self, system, prompt, schema, effort="medium"):
        self.calls.append(schema.__name__)
        self.prompts.append(prompt)
        if schema.__name__ == "OutlineOut":
            return schema(**OUTLINE)
        return schema(**self.episodes.pop(0))


def _chars(client):
    ids = []
    for name, species in (("Bin", "stickman"), ("Na", "cat"), ("Mít", "dog")):
        res = client.post("/api/characters", json={"name": name, "species": species})
        assert res.status_code == 201, res.text
        ids.append(res.json()["id"])
    return ids


def _story(client, ids, **kw):
    body = {
        "name": "Chiếc chìa khoá đồng",
        "premise": "Ba bạn nhỏ tìm thấy chiếc chìa khoá đồng ở trường.",
        "cast": [
            {"character_id": ids[0], "gender": "Nam", "role": "cậu bé tò mò"},
            {"character_id": ids[1], "gender": "Nữ", "role": "cô bạn tinh ý"},
            {"character_id": ids[2], "gender": "Nam", "role": "cậu bạn mê sách"},
        ],
        **kw,
    }
    res = client.post("/api/stories", json=body)
    assert res.status_code == 201, res.text
    return res.json()


def _llm(client, gemini_box, episodes):
    gemini_box["llm"] = FakeStoryLLM(episodes)
    client.app.state.ctx.gemini_factory = lambda key: gemini_box["llm"]
    _connect_gemini(client)
    return gemini_box["llm"]


def _approved_outline(client, sid):
    res = client.post(f"/api/stories/{sid}/outline")
    assert res.status_code == 200, res.text
    res = client.post(f"/api/stories/{sid}/outline/approve")
    assert res.status_code == 200, res.text
    return res.json()


# ---------- Giọng ----------


def test_voices_differ_and_match_gender():
    info = {
        "A": {"gender": "Nam", "style": "Phong cách tự nhiên"},
        "B": {"gender": "Nữ", "style": "Phong cách tự nhiên"},
        "C": {"gender": "Nam", "style": "Phong cách kể chuyện"},
        "D": {"gender": "Nữ", "style": "Phong cách tin tức"},
    }
    cast = [
        {"name": "Bin", "gender": "Nam"},
        {"name": "Na", "gender": "Nữ"},
        {"name": "Mít", "gender": "Nam"},
    ]
    narrator = {"on": True, "voice": ""}
    warns = assign_voices(cast, narrator, info)
    voices = [m["voice"] for m in cast]
    assert len(set(voices)) == 3
    assert info[cast[0]["voice"]]["gender"] == "Nam" and info[cast[1]["voice"]]["gender"] == "Nữ"
    assert narrator["voice"] == "D"  # giọng còn lại duy nhất
    assert warns == []


def test_shared_voice_is_warned(auth_client):
    ids = _chars(auth_client)
    st = _story(
        auth_client,
        ids,
        cast=[
            {"character_id": ids[0], "voice": "Thiện Minh"},
            {"character_id": ids[1], "voice": "Thiện Minh"},
        ],
    )
    assert any("cùng giọng Thiện Minh" in w for w in st["voice_warnings"])


def test_create_story_assigns_distinct_voices(auth_client):
    st = _story(auth_client, _chars(auth_client))
    voices = [m["voice"] for m in st["cast"]] + [st["narrator"]["voice"]]
    assert len(set(voices)) == 4 and all(voices)
    assert st["cast"][1]["voice_info"]["gender"] == "Nữ"
    assert st["voice_warnings"] == []
    assert [e["fmt"] for e in st["episodes"]] == ["episode", "episode", "final"]


def test_cast_size_is_limited(auth_client):
    ids = _chars(auth_client)
    res = auth_client.post("/api/stories", json={"name": "X", "cast": [{"character_id": ids[0]}]})
    assert res.status_code == 422


# ---------- Dàn ý -> từng tập ----------


def test_outline_first_then_episodes_in_order(auth_client, gemini_box):
    llm = _llm(auth_client, gemini_box, [_ep(EP1)])
    st = _story(auth_client, _chars(auth_client))
    sid = st["id"]
    est = auth_client.get(f"/api/stories/{sid}/estimate", params={"step": "episode"}).json()
    assert est["calls_max"] == 2 and est["vnd_max"] > 0
    # Chưa duyệt dàn ý: không viết tập
    assert auth_client.post(f"/api/stories/{sid}/episodes/1/write").status_code == 409
    st = _approved_outline(auth_client, sid)
    assert st["outline_approved"] and st["outline"]["episodes"][0]["title"] == "Chiếc chìa khoá lạ"
    # Tập 2 trước tập 1: không được
    assert auth_client.post(f"/api/stories/{sid}/episodes/2/write").status_code == 409
    st = auth_client.post(f"/api/stories/{sid}/episodes/1/write").json()
    ep = st["episodes"][0]
    assert ep["rules"]["ok"], ep["rules"]
    assert ep["state"] == "written" and not ep["rewritten"]
    assert llm.calls == ["OutlineOut", "EpisodeOut"]
    assert {ln["speaker"] for ln in ep["lines"]} == {m["key"] for m in st["cast"]} | {"narrator"}
    # Người duyệt tập 1 -> trí nhớ truyện -> tập 2 nhận trí nhớ trong lời nhắc
    st = auth_client.post(f"/api/stories/{sid}/episodes/1/approve").json()
    assert st["memory"][0]["episode"] == 1
    assert "chìa khoá đồng khắc hình con cá" in st["memory"][0]["facts"][0]
    llm.episodes += [_ep(EP1), _ep(EP1)]  # tập 2 (lời mẫu chưa hợp dàn ý tập 3 -> viết lại 1 lần)
    auth_client.post(f"/api/stories/{sid}/episodes/2/write")
    assert "Tập 1 · Đã xảy ra: Bin tìm thấy chìa khoá đồng" in llm.prompts[-2]


def test_failing_episode_rewritten_once_then_needs_fix(auth_client, gemini_box):
    bad = [("Bin", "Xin chào các bạn, hôm nay tụi mình kể chuyện.", "happy", "")] + EP1[1:]
    llm = _llm(auth_client, gemini_box, [_ep(bad), _ep(bad)])
    sid = _story(auth_client, _chars(auth_client))["id"]
    _approved_outline(auth_client, sid)
    st = auth_client.post(f"/api/stories/{sid}/episodes/1/write").json()
    ep = st["episodes"][0]
    assert llm.calls.count("EpisodeOut") == 2  # viết + đúng MỘT lần viết lại
    assert ep["state"] == "needs_fix" and ep["rewritten"]
    assert any(p["part"] == "hook" for p in ep["rules"]["problems"])
    # Chưa đạt: không duyệt được, không tạo video được
    assert auth_client.post(f"/api/stories/{sid}/episodes/1/approve").status_code == 409
    # Sửa tay (kiểm bằng code, không gọi AI) -> đạt
    lines = [{"speaker": s, "text": t, "emotion": e, "action": a} for s, t, e, a in EP1]
    st = auth_client.put(f"/api/stories/{sid}/episodes/1", json={"lines": lines}).json()
    assert st["episodes"][0]["state"] == "written"
    assert llm.calls.count("EpisodeOut") == 2


def test_rewrite_fixes_episode(auth_client, gemini_box):
    bad = [("Bin", "Xin chào các bạn, hôm nay tụi mình kể chuyện.", "happy", "")] + EP1[1:]
    llm = _llm(auth_client, gemini_box, [_ep(bad), _ep(EP1)])
    sid = _story(auth_client, _chars(auth_client))["id"]
    _approved_outline(auth_client, sid)
    ep = auth_client.post(f"/api/stories/{sid}/episodes/1/write").json()["episodes"][0]
    assert llm.calls.count("EpisodeOut") == 2
    assert ep["state"] == "written" and ep["rewritten"]
    assert ep["lines"][0]["text"] == EP1[0][1]


def test_unknown_speaker_is_flagged_and_blocks(auth_client, gemini_box):
    odd = EP1[:2] + [("Cô giáo", "Các em làm gì ở đây?", "surprised", "")] + EP1[3:]
    _llm(auth_client, gemini_box, [_ep(odd), _ep(odd)])
    sid = _story(auth_client, _chars(auth_client))["id"]
    _approved_outline(auth_client, sid)
    ep = auth_client.post(f"/api/stories/{sid}/episodes/1/write").json()["episodes"][0]
    assert ep["state"] == "needs_fix"
    assert any("Cô giáo" in p["reason"] for p in ep["rules"]["problems"])
    # "Vẫn dùng" không bỏ qua được người nói lạ
    assert auth_client.post(f"/api/stories/{sid}/episodes/1/accept").status_code == 409


def test_normalize_lines_maps_names_and_narrator():
    cast = [{"key": "c1", "name": "Bin"}, {"key": "c2", "name": "Na"}]
    lines, flags = normalize_lines(
        [
            {"speaker": "bin", "text": "A"},
            {"speaker": "Người dẫn truyện", "text": "B"},
            {"speaker": "Tí", "text": "C"},
        ],
        cast,
        True,
    )
    assert [ln["speaker"] for ln in lines] == ["c1", "narrator", "?Tí"]
    assert flags and "Tí" in flags[0]


def test_no_key_outline_skeleton_and_manual_episode(auth_client):
    sid = _story(auth_client, _chars(auth_client))["id"]
    st = auth_client.post(f"/api/stories/{sid}/outline").json()
    assert st["outline_by"] == "rules" and "Chưa có khoá AI" in st["note"]
    # Khung trống: chưa duyệt được
    assert auth_client.post(f"/api/stories/{sid}/outline/approve").status_code == 422
    auth_client.put(f"/api/stories/{sid}/outline", json=OUTLINE)
    assert auth_client.post(f"/api/stories/{sid}/outline/approve").status_code == 200
    res = auth_client.post(f"/api/stories/{sid}/episodes/1/write")
    assert res.status_code == 409 and "bằng tay" in res.json()["detail"]
    lines = [{"speaker": s, "text": t, "emotion": e, "action": a} for s, t, e, a in EP1]
    st = auth_client.put(f"/api/stories/{sid}/episodes/1", json={"lines": lines}).json()
    assert st["episodes"][0]["rules"]["ok"], st["episodes"][0]["rules"]


# ---------- Video: mỗi câu một giọng ----------


def _ep1_video(client, gemini_box):
    _llm(client, gemini_box, [_ep(EP1)])
    st = _story(client, _chars(client))
    sid = st["id"]
    _approved_outline(client, sid)
    client.post(f"/api/stories/{sid}/episodes/1/write")
    client.post(f"/api/stories/{sid}/episodes/1/approve")
    res = client.post(f"/api/stories/{sid}/episodes/1/video")
    assert res.status_code == 200, res.text
    return sid, res.json()


def test_episode_video_each_line_uses_its_speaker_voice(auth_client, gemini_box, renderer):
    sid, st = _ep1_video(auth_client, gemini_box)
    vid = st["video_id"]
    voices = {m["key"]: m["voice"] for m in st["cast"]} | {"narrator": st["narrator"]["voice"]}
    sb = auth_client.get(f"/api/videos/{vid}/storyboard").json()
    assert sb["video"]["title"].startswith("Chiếc chìa khoá đồng · Tập 1/3")
    assert {c["key"] for c in sb["video"]["story_cast"]} == set(voices)
    auth_client.post(f"/api/videos/{vid}/approve-all")
    auth_client.post(f"/api/videos/{vid}/generate")
    drain(auth_client)
    with Session(auth_client.app.state.engine) as s:
        scenes = s.exec(select(Scene).where(Scene.video_id == vid).order_by(Scene.position)).all()
        video = s.get(Video, vid)
        assert video.caption.startswith("Chiếc chìa khoá đồng – Tập 1/3")
    assert len(scenes) == len(EP1)
    for sc in scenes:
        assert sc.template == "cast"
        assert sc.audio_path and sc.voice_used == voices[sc.speaker], (sc.speaker, sc.voice_used)
    # Ảnh xem trước nhận đủ dàn nhân vật + người nói của cảnh
    props = renderer.stills[-1]
    assert {m["key"] for m in props["cast"]} == set(voices)
    assert props["scenes"][0]["speaker"] in voices


def test_voice_change_after_first_video_asks_first(auth_client, gemini_box):
    sid, st = _ep1_video(auth_client, gemini_box)
    cast = [
        {"character_id": m["character_id"], "gender": m["gender"], "voice": m["voice"]}
        for m in st["cast"]
    ]
    cast[0]["voice"] = next(
        v
        for v in ("Adam bựa", "Hải Đăng", "Quang Sơn")
        if v not in {m["voice"] for m in st["cast"]}
    )
    body = {
        "name": st["name"],
        "premise": st["premise"],
        "narrator_voice": st["narrator"]["voice"],
        "cast": cast,
    }
    res = auth_client.put(f"/api/stories/{sid}", json=body)
    assert res.status_code == 409 and res.json()["detail"]["code"] == "voice_reread"
    key = st["cast"][0]["key"]
    old = st["cast"][0]["voice"]
    # chỉ tập mới: tập 1 giữ giọng đã chốt, chuỗi lưu giọng mới cho các tập sau
    res = auth_client.put(f"/api/stories/{sid}", json={**body, "reapply": "new"})
    assert res.status_code == 200
    assert res.json()["cast"][0]["voice"] == cast[0]["voice"]
    with Session(auth_client.app.state.engine) as s:
        from reelaff.storyboard.pipeline import story_cast

        _, voices = story_cast(s, s.get(Video, st["video_id"]))
        assert voices[key] == old
    detail = auth_client.get(f"/api/series/{sid}").json()
    assert detail["mode"] == "story"
    assert {m["id"]: m["voice"] for m in detail["cast"]}[cast[0]["character_id"]] == cast[0][
        "voice"
    ]
    # cả tập cũ: tập 1 chuyển sang giọng mới
    cast[0]["voice"] = next(
        v for v in ("Quang Sơn", "Adam bựa", "Hải Đăng") if v not in (old, cast[0]["voice"])
    )
    res = auth_client.put(f"/api/stories/{sid}", json={**body, "cast": cast, "reapply": "all"})
    assert res.status_code == 200 and res.json()["revoiced"]["changed"] == 1
    with Session(auth_client.app.state.engine) as s:
        _, voices = story_cast(s, s.get(Video, st["video_id"]))
        assert voices[key] == cast[0]["voice"]


def test_scene_speaker_must_be_in_cast(auth_client, gemini_box):
    _, st = _ep1_video(auth_client, gemini_box)
    vid = st["video_id"]
    sb = auth_client.get(f"/api/videos/{vid}/storyboard").json()
    sc = sb["scenes"][0]
    other = st["cast"][1]["key"]
    assert auth_client.patch(f"/api/scenes/{sc['id']}", json={"speaker": other}).status_code == 200
    assert (
        auth_client.patch(f"/api/scenes/{sc['id']}", json={"speaker": "c9999"}).status_code == 422
    )


def test_episode_two_cannot_be_scheduled_before_episode_one(auth_client, gemini_box):
    from reelaff.story import schedule_order_error

    sid, st = _ep1_video(auth_client, gemini_box)
    with Session(auth_client.app.state.engine) as s:
        v1 = s.get(Video, st["video_id"])
        v2 = Video(
            user_id=v1.user_id, title="Tập 2", series_id=sid, episode=2, status=VideoStatus.APPROVED
        )
        s.add(v2)
        s.commit()
        when = utcnow() + timedelta(days=1)
        assert "Lên lịch tập 1 trước tập 2" in schedule_order_error(s, v2, when)
        v1.status, v1.scheduled_at = VideoStatus.SCHEDULED, when + timedelta(hours=2)
        s.add(v1)
        s.commit()
        assert "phải đăng sau tập 1" in schedule_order_error(s, v2, when)
        assert schedule_order_error(s, v2, when + timedelta(hours=5)) is None
        # Tập 1 không được dời ra sau tập 2 đã lên lịch
        v2.status, v2.scheduled_at = VideoStatus.SCHEDULED, when + timedelta(hours=5)
        s.add(v2)
        s.commit()
        assert "phải đăng trước tập 2" in schedule_order_error(s, v1, when + timedelta(hours=6))


def test_episode_number_lives_in_caption_and_series_counter(auth_client, gemini_box):
    sid, st = _ep1_video(auth_client, gemini_box)
    series = auth_client.get("/api/series").json()
    row = next(x for x in series if x["id"] == sid)
    assert row["kind"] == "story" and row["next_episode"] == 2
    assert st["episodes"][0]["video_id"] == st["video_id"]


def test_short_episode_gets_length_warning():
    from reelaff.story import check_episode, default_story

    data = default_story() | {"seconds": 75}
    cast = [{"name": "Bin", "key": "c1"}]
    lines = [{"speaker": "c1", "text": "Chìa khoá ở đâu?", "emotion": "neutral", "action": ""}] * 3
    _, out = check_episode("Truyện", data, cast, 1, lines)
    assert any(w["part"] == "length" and not w["gate"] for w in out["warnings"])
