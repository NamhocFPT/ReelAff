"""Truyện gộp vào Chuỗi: một khái niệm Chuỗi, hai kiểu (kể chuyện liền mạch / theo chủ đề).
Truyện cũ được chép giọng sang chỗ chung, vẫn mở được; chuỗi theo chủ đề không sửa đè truyện."""

import json

from sqlmodel import Session

from reelaff.db import merge_story_voices
from reelaff.models import Series
from reelaff.tts.engine import PRESET_VOICES
from tests.test_series_voices import chars, make_series

V1, V2 = PRESET_VOICES[1], PRESET_VOICES[2]


def _old_story(client, user_id, a, b) -> int:
    """Một truyện tạo trước khi gộp: giọng chỉ nằm trong story_json."""
    data = {
        "mode": "series",
        "cast": [
            {"character_id": a, "role": "", "gender": "", "voice": V1},
            {"character_id": b, "role": "", "gender": "", "voice": V2},
        ],
    }
    with Session(client.app.state.engine) as db:
        s = Series(
            user_id=user_id,
            name="Truyện cũ",
            kind="story",
            host_id=a,
            guest_id=b,
            story_json=json.dumps(data, ensure_ascii=False),
        )
        db.add(s)
        db.commit()
        return s.id


def _me(client) -> int:
    return client.get("/api/auth/me").json()["id"]


def test_old_story_rows_are_migrated_once(auth_client):
    cs = chars(auth_client)
    a, b = cs[0]["id"], cs[1]["id"]
    topic, _, _ = make_series(auth_client)
    sid = _old_story(auth_client, _me(auth_client), a, b)
    engine = auth_client.app.state.engine
    assert merge_story_voices(engine) == 1
    assert merge_story_voices(engine) == 0  # chạy lại không đổi gì
    with Session(engine) as db:
        assert json.loads(db.get(Series, sid).voices_json) == {str(a): V1, str(b): V2}
        assert db.get(Series, topic["id"]).voices_json == "{}"  # chuỗi theo chủ đề không đụng
    # truyện cũ vẫn mở được (link cũ /api/stories/{id}) và hiện trong danh sách Chuỗi
    assert auth_client.get(f"/api/stories/{sid}").status_code == 200
    rows = {s["id"]: s for s in auth_client.get("/api/series").json()}
    assert rows[sid]["mode"] == "story" and rows[topic["id"]]["mode"] == "topic"
    detail = auth_client.get(f"/api/series/{sid}").json()
    assert {m["id"]: m["voice"] for m in detail["cast"]} == {a: V1, b: V2}
    assert {m["from"] for m in detail["cast"]} == {"series"}


def test_topic_editor_does_not_overwrite_a_story(auth_client):
    cs = chars(auth_client)
    sid = _old_story(auth_client, _me(auth_client), cs[0]["id"], cs[1]["id"])
    body = {"name": "Đè", "host_id": cs[0]["id"]}
    res = auth_client.put(f"/api/series/{sid}", json=body)
    assert res.status_code == 409
    with Session(auth_client.app.state.engine) as db:
        assert db.get(Series, sid).name == "Truyện cũ"
