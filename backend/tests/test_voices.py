"""Nghe thử giọng: danh sách giọng thật, đoạn mẫu có tiếng, lời riêng, yêu thích, mặc định."""

import math
import struct
import wave
from pathlib import Path

from reelaff.tts.engine import PRESET_VOICES, ensure_preset
from reelaff.tts.previews import SAMPLE_TEXT, preview_key, wav_stats
from tests.test_freeform import create_free


class ToneTTS:
    """Giọng giả có tiếng (sóng sin), độ dài theo số từ."""

    def __init__(self):
        self.calls: list[tuple[str, str]] = []

    def synthesize(self, text: str, voice: str, out_path: Path) -> Path:
        ensure_preset(voice)
        self.calls.append((voice, text))
        out_path.parent.mkdir(parents=True, exist_ok=True)
        n = int(24000 * max(1.0, len(text.split()) * 0.35))
        with wave.open(str(out_path), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(24000)
            w.writeframes(
                b"".join(struct.pack("<h", int(8000 * math.sin(i / 9))) for i in range(n))
            )
        return out_path


def _use(client, tts):
    p = client.app.state.ctx.pipeline
    p._tts = tts
    client.app.state.ctx.voice_previews.background = False
    return tts


def test_list_has_every_preset_with_real_metadata(auth_client):
    _use(auth_client, ToneTTS())
    d = auth_client.get("/api/voices/catalog").json()
    assert [v["name"] for v in d["voices"]] == list(PRESET_VOICES)
    assert d["speed_supported"] is False
    for v in d["voices"]:
        assert v["sample"]["status"] in ("ready", "pending", "missing")
        assert v["gender"] in ("", "Nam", "Nữ") and v["region"] in ("", "Bắc", "Trung", "Nam")


def test_sample_and_own_text_are_real_audio_and_cached(auth_client):
    tts = _use(auth_client, ToneTTS())
    r = auth_client.post("/api/voices/preview", json={"voice": "Trúc Ly"}).json()
    assert r["status"] == "ready" and r["key"] == preview_key("Trúc Ly", "")
    audio = auth_client.get(r["url"])
    assert audio.status_code == 200 and audio.headers["content-type"] == "audio/wav"
    path = auth_client.app.state.ctx.voice_previews.path(r["key"])
    secs, rms = wav_stats(path)
    assert rms > 0.05 and 0.15 * len(SAMPLE_TEXT.split()) <= secs <= 1.5 * len(SAMPLE_TEXT.split())
    own = auth_client.post(
        "/api/voices/preview", json={"voice": "Trúc Ly", "text": "Câu của tôi " * 25}
    ).json()
    assert own["status"] == "ready" and len(own["text"]) <= 200
    n = len(tts.calls)
    again = auth_client.post("/api/voices/preview", json={"voice": "Trúc Ly"}).json()
    assert again["url"] == r["url"] and len(tts.calls) == n  # đã lưu, không đọc lại


def test_video_first_line_and_reread_count(auth_client):
    tts = _use(auth_client, ToneTTS())
    sb = create_free(auth_client)
    vid = sb["video"]["id"]
    r = auth_client.post("/api/voices/preview", json={"voice": "Mai Anh", "video_id": vid}).json()
    assert r["text"] == sb["scenes"][0]["narration"] and tts.calls[-1][1] == r["text"]
    c = auth_client.get(f"/api/voices/reread/{vid}", params={"voice": "Mai Anh"}).json()
    assert c["scenes"] == 0  # chưa đọc cảnh nào
    assert auth_client.get(
        f"/api/voices/reread/{vid}", params={"voice": sb["video"]["voice"]}
    ).json() == {"scenes": 0}


def test_silent_output_is_reported_not_served(auth_client):
    from tests.fakes import FakeTTS

    _use(auth_client, FakeTTS())  # ghi tệp câm
    r = auth_client.post("/api/voices/preview", json={"voice": "Quang Sơn", "text": "thử"}).json()
    assert r["status"] == "error" and "câm" in r["error"]


def test_favorites_first_and_default(auth_client):
    _use(auth_client, ToneTTS())
    auth_client.put("/api/voices/favorite", json={"voice": "Ngọc Trân", "favorite": True})
    d = auth_client.get("/api/voices/catalog").json()
    assert d["voices"][0]["name"] == "Ngọc Trân" and d["voices"][0]["favorite"]
    assert auth_client.put("/api/voices/default", json={"voice": "Quang Sơn"}).json()
    assert auth_client.get("/api/voices/catalog").json()["default"] == "Quang Sơn"
    assert auth_client.post("/api/voices/preview", json={"voice": "Ai Đó"}).status_code == 422
