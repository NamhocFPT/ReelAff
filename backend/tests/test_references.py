"""Học từ video mẫu: link (YouTube / nền tảng khác), lời thoại, file, video của mình, áp dụng."""

import io
import json

import httpx
from sqlmodel import Session

from reelaff.ai.llm import AIError, GeminiLLM
from reelaff.ideas.main_content import MainOut, PointOut
from reelaff.models import Product, Scene, Video
from reelaff.references import analysis
from reelaff.references.analysis import (
    MAX_RUN,
    AnalysisOut,
    BeatOut,
    classify_link,
    drop_copied,
    longest_common_run,
    rules_analysis,
    structure_brief,
    youtube_url,
)

SOURCE = (
    "Bạn có biết ngủ trưa quá 30 phút sẽ làm bạn mệt hơn không? "
    "Thứ nhất hãy đặt báo thức 20 phút. Thứ hai nằm nghiêng để dễ thở hơn. "
    "Kết quả là buổi chiều tỉnh táo hơn hẳn. Theo dõi kênh để xem thêm mẹo nhé!"
)

ANALYSIS = AnalysisOut(
    title="Mẹo ngủ trưa đúng cách",
    topic="Ngủ trưa",
    transcript=SOURCE,
    hook_type="Câu hỏi",
    hook_text="Hỏi người xem có biết ngủ trưa lâu gây mệt",
    beats=[
        BeatOut(name="Mở đầu", purpose="Câu hỏi gây tò mò", seconds=3),
        BeatOut(name="Mẹo", purpose="2 bước cụ thể", seconds=10),
        BeatOut(name="Kêu gọi", purpose="Mời theo dõi", seconds=3),
    ],
    on_screen_text="Chữ to, nhấn con số",
    cta="Theo dõi kênh",
    techniques=["Mở bằng câu hỏi", "Con số cụ thể"],
    why_it_works=["Ngắn, có lợi ích rõ"],
    weak_points=["Thiếu ví dụ"],
    tone="Thân thiện",
    cuts_estimate=6,
    duration_estimate=18.0,
)

MAIN = MainOut(
    hook="Ngủ trưa kiểu này mới đúng!",
    points=[PointOut(title="Đặt báo thức", detail="Chọn mốc 15–20 phút")],
    example="Ví dụ dân văn phòng chợp mắt sau bữa trưa.",
    tip="Uống nước trước khi ngủ.",
    cta="Theo dõi nhé",
    narration=["Ngủ trưa kiểu này mới đúng!", "Chọn mốc 15–20 phút là vừa."],
    caption="Mẹo ngủ trưa nhanh gọn.",
    hashtags=["ngutrua"],
)


class FakeGemini:
    """Gemini giả: parse (chữ) + parse_media (video). Ghi lại lời gọi để kiểm tra."""

    provider = "gemini"
    model = "fake"

    def __init__(
        self, main: MainOut = MAIN, error: Exception | None = None, analysis: AnalysisOut = ANALYSIS
    ):
        self.main, self.error, self.analysis = main, error, analysis
        self.media_calls: list[dict] = []
        self.prompts: list[str] = []

    def parse(self, system, prompt, schema, effort="medium"):
        self.prompts.append(str(prompt))
        if self.error:
            raise self.error
        from reelaff.references.engage import DNA, Engage
        from reelaff.references.fidelity import Core, Judge
        from reelaff.storyboard.acting_ai import ActingPlan

        if schema is DNA:
            return DNA(hook_mechanism="câu hỏi")
        if schema is Engage:
            return Engage(hook=8, curiosity=8, payoff=8, energy=8)
        if schema is Core:
            return Core(topic="Ngủ trưa đúng cách", hook="Ngủ trưa sai làm bạn mệt hơn")
        if schema is Judge:
            return Judge(score=9, same_topic=True)
        if schema is ActingPlan:
            return ActingPlan(scenes=[{"action": "tell"}] * str(prompt).count("Cảnh "))
        return self.analysis if schema is AnalysisOut else self.main

    def parse_media(self, system, prompt, schema, youtube_url=None, file_path=None):
        self.media_calls.append({"youtube": youtube_url, "file": file_path})
        if self.error:
            raise self.error
        return self.analysis


def _connect_gemini(client):
    res = client.put(
        "/api/integrations/gemini", json={"secret": "AQ.FakeAuthKeyForTests1234", "force": True}
    )
    assert res.status_code == 200, res.text


# ---------- Hàm thuần ----------


def test_classify_and_normalize_links():
    assert classify_link("https://youtube.com/shorts/abcdefghijk") == "youtube"
    assert classify_link("https://youtu.be/abcdefghijk") == "youtube"
    assert classify_link("https://www.tiktok.com/@a/video/1") == "tiktok"
    assert classify_link("https://www.facebook.com/reel/123") == "facebook"
    assert classify_link("https://fb.watch/xyz") == "facebook"
    assert classify_link("https://www.instagram.com/reel/abc") == "instagram"
    assert classify_link("https://shopee.vn/product/1/2") == "shopee"
    assert classify_link("ftp://x") == "invalid"
    assert (
        youtube_url("https://youtube.com/shorts/abcdefghijk?feature=share")
        == "https://www.youtube.com/watch?v=abcdefghijk"
    )
    assert (
        youtube_url("https://youtu.be/abcdefghijk") == "https://www.youtube.com/watch?v=abcdefghijk"
    )
    assert (
        youtube_url("https://www.youtube.com/watch?v=abcdefghijk&t=3")
        == "https://www.youtube.com/watch?v=abcdefghijk"
    )
    assert youtube_url("https://www.youtube.com/watch?v=short") is None


def test_longest_common_run_and_drop_copied():
    run, phrase = longest_common_run("hãy đặt báo thức 20 phút nhé", SOURCE)
    assert run == 6 and phrase == "hãy đặt báo thức 20 phút"
    copied = "Thứ nhất hãy đặt báo thức 20 phút. Thứ hai nằm nghiêng"
    assert longest_common_run(copied, SOURCE)[0] >= MAX_RUN
    keep, dropped = drop_copied(["Câu mới hoàn toàn.", copied], SOURCE)
    assert keep == ["Câu mới hoàn toàn."] and dropped == [copied]


def test_rules_analysis_finds_hook_beats_cta():
    a = rules_analysis(SOURCE, duration=20, cuts=5)
    assert a.hook_type == "Câu hỏi"
    names = [b.name for b in a.beats]
    assert names[0] == "Mở đầu" and "Kêu gọi" in names and "Bằng chứng / ví dụ" in names
    assert "Theo dõi" in a.cta and "Mở bằng câu hỏi" in a.techniques
    assert all(b.seconds for b in a.beats)


def test_structure_brief_has_no_source_wording():
    notes, angle = structure_brief(ANALYSIS.model_dump(), "remix")
    assert "Mở đầu" in notes and "không chép lời" in notes
    assert "báo thức 20 phút" not in notes and "Xoay mới" in angle


def test_gemini_parse_media_youtube_and_file(tmp_path):
    from google.genai import types

    class Files:
        def __init__(self):
            self.deleted, self.state = [], "PROCESSING"

        def upload(self, file):
            return type(
                "F", (), {"name": "files/1", "state": type("S", (), {"name": "PROCESSING"})()}
            )()

        def get(self, name):
            return type("F", (), {"name": name, "state": type("S", (), {"name": "ACTIVE"})()})()

        def delete(self, name):
            self.deleted.append(name)

    class Models:
        def __init__(self):
            self.contents = []

        def generate_content(self, model, contents, config):
            self.contents.append(contents)
            return type("R", (), {"text": ANALYSIS.model_dump_json()})()

    client = type("C", (), {})()
    client.files, client.models = Files(), Models()
    llm = GeminiLLM(client, sleep=lambda s: None)
    out = llm.parse_media(
        "sys", "xem", AnalysisOut, youtube_url="https://www.youtube.com/watch?v=abcdefghijk"
    )
    assert out.hook_type == "Câu hỏi"
    part = client.models.contents[0][0]
    assert isinstance(part, types.Part) and part.file_data.file_uri.endswith("abcdefghijk")
    f = tmp_path / "a.mp4"
    f.write_bytes(b"x")
    llm.parse_media("sys", "xem", AnalysisOut, file_path=str(f))
    assert client.files.deleted == ["files/1"]  # xoá file trên Google sau khi phân tích


# ---------- API ----------


def test_link_youtube_with_gemini_reads_url_directly(auth_client, gemini_box, upstream):
    upstream.hosts["www.youtube.com"] = lambda r: httpx.Response(
        200, json={"title": "Ngủ trưa", "author_name": "Kênh A"}
    )
    gemini_box["llm"] = fake = FakeGemini()
    _connect_gemini(auth_client)
    res = auth_client.post(
        "/api/references/link", json={"url": "https://youtube.com/shorts/abcdefghijk"}
    )
    assert res.status_code == 200, res.text
    d = res.json()
    assert (
        d["needs_transcript"] is False
        and d["provider"] == "gemini"
        and d["source_kind"] == "youtube"
    )
    assert fake.media_calls == [
        {"youtube": "https://www.youtube.com/watch?v=abcdefghijk", "file": None}
    ]
    assert d["attribution"] == "Kênh A · YouTube" and "Google Gemini" in d["note"]
    assert d["transcript"] == SOURCE and d["analysis"]["beats"][0]["name"] == "Mở đầu"
    assert d["pacing"]["cuts_per_10s"] == round(6 / 18 * 10, 1)
    assert len(auth_client.get("/api/references").json()) == 1


def test_link_youtube_without_key_asks_for_transcript(auth_client, upstream):
    upstream.hosts["www.youtube.com"] = lambda r: httpx.Response(404)
    d = auth_client.post(
        "/api/references/link", json={"url": "https://youtu.be/abcdefghijk"}
    ).json()
    assert d["needs_transcript"] is True and "khoá Gemini" in d["message"]
    d2 = auth_client.post(
        "/api/references/link", json={"url": "https://youtu.be/abcdefghijk", "transcript": SOURCE}
    ).json()
    assert d2["needs_transcript"] is False and d2["provider"] == "rules"


def test_link_facebook_tiktok_never_downloaded(auth_client, upstream):
    upstream.hosts["www.tiktok.com"] = lambda r: httpx.Response(
        200, json={"title": "Clip", "author_name": "Bạn B"}
    )
    for url, name in (
        ("https://www.facebook.com/reel/1", "Facebook"),
        ("https://www.tiktok.com/@b/video/2", "TikTok"),
        ("https://shopee.vn/x", "Shopee"),
    ):
        d = auth_client.post("/api/references/link", json={"url": url}).json()
        assert d["needs_transcript"] is True and d["message"].startswith(
            f"{name} không cho phép tải video tự động"
        )
    hosts = {r.url.host for r in upstream.requests}
    assert "www.facebook.com" not in hosts and "shopee.vn" not in hosts  # không cào trang
    d = auth_client.post(
        "/api/references/link",
        json={"url": "https://www.tiktok.com/@b/video/2", "transcript": SOURCE},
    ).json()
    assert d["source_kind"] == "tiktok" and d["attribution"] == "Bạn B · TikTok"
    assert (
        auth_client.post("/api/references/link", json={"url": "not a link at all"}).status_code
        == 422
    )


def test_transcript_and_own_video_and_delete(auth_client):
    d = auth_client.post(
        "/api/references/transcript", json={"transcript": SOURCE, "title": "Mẫu A"}
    ).json()
    assert d["title"] == "Mẫu A" and d["provider"] == "rules" and "Chưa có khoá AI" in d["note"]
    uid = auth_client.get("/api/auth/me").json()["id"]
    with Session(auth_client.app.state.engine) as s:
        v = Video(user_id=uid, kind="free", title="Mẹo nước")
        s.add(v)
        s.commit()
        for i, t in enumerate(
            ["Uống nước khi thức dậy nhé.", "Đặt chai nước trên bàn.", "Theo dõi kênh nha!"]
        ):
            s.add(Scene(video_id=v.id, position=i, narration=t, duration=3))
        s.commit()
        vid = v.id
    own = auth_client.post(f"/api/references/own/{vid}").json()
    assert own["source_kind"] == "own_video" and own["duration_s"] == 9 and own["cuts"] == 2
    assert auth_client.delete(f"/api/references/{d['id']}").status_code == 204
    assert auth_client.get(f"/api/references/{d['id']}").status_code == 404
    register_other = auth_client.post("/api/auth/logout")
    assert register_other.status_code in (200, 204)


def test_upload_probes_file_and_deletes_it(auth_client, gemini_box, monkeypatch, settings):
    monkeypatch.setattr(analysis, "probe_duration", lambda p: 21.5)
    monkeypatch.setattr(analysis, "detect_cuts", lambda p: 7)
    import reelaff.api.references as api_refs

    monkeypatch.setattr(api_refs, "probe_duration", lambda p: 21.5)
    monkeypatch.setattr(api_refs, "detect_cuts", lambda p: 7)
    monkeypatch.setattr(api_refs, "transcribe_local", lambda p: None)
    files = {"file": ("mau.mp4", io.BytesIO(b"\x00" * 1000), "video/mp4")}
    # Không khoá, không lời thoại, không whisper -> báo cách làm
    res = auth_client.post("/api/references/upload", files=files)
    assert res.status_code == 422 and "dán lời thoại" in res.json()["detail"]
    files = {"file": ("mau.mp4", io.BytesIO(b"\x00" * 1000), "video/mp4")}
    d = auth_client.post("/api/references/upload", files=files, data={"transcript": SOURCE}).json()
    assert d["duration_s"] == 21.5 and d["cuts"] == 7 and d["attribution"] == "mau.mp4"
    gemini_box["llm"] = fake = FakeGemini()
    _connect_gemini(auth_client)
    files = {"file": ("mau.webm", io.BytesIO(b"\x00" * 1000), "video/webm")}
    d2 = auth_client.post("/api/references/upload", files=files).json()
    assert d2["provider"] == "gemini" and fake.media_calls[0]["file"].endswith(".webm")
    folder = settings.data_dir + "/media/references"
    import os

    assert not [f for f in os.listdir(folder) if f.startswith("tmp-")]  # không giữ video gốc
    bad = {"file": ("a.exe", io.BytesIO(b"MZ"), "application/octet-stream")}
    assert auth_client.post("/api/references/upload", files=bad).status_code == 422


def test_apply_structure_and_remix_with_originality_guard(auth_client, gemini_box):
    ref = auth_client.post("/api/references/transcript", json={"transcript": SOURCE}).json()
    # Không khoá AI: mẫu dự phòng theo chế độ tự động, không có chỗ trống
    d = auth_client.post(f"/api/references/{ref['id']}/apply", json={"mode": "remix"}).json()
    assert d["source"] == "rules" and d["slots"] == [] and d["originality"]["ok"]
    assert d["reference"]["id"] == ref["id"] and d["mode"] == "remix"
    script = d["script"]
    assert "Xoay mới" not in script and "CẤU TRÚC" not in script and "Kỹ thuật" not in script
    assert len(set(d["narration"])) == len(d["narration"]) and "khung kể chuyện" in d["note"]
    # dáng kể chuyện, không thành danh sách mẹo chung chung
    assert not any(x.startswith(("Thứ nhất", "Thứ hai")) for x in d["narration"])
    assert "Bắt đầu từ việc nhỏ" not in script
    assert (
        auth_client.post(
            f"/api/references/{ref['id']}/apply", json={"mode": "structure"}
        ).status_code
        == 422
    )

    # AI chép lời gốc -> viết lại; vẫn chép -> bỏ câu trùng
    copied = MainOut(
        **{
            **MAIN.model_dump(),
            "narration": [
                "Thứ nhất hãy đặt báo thức 20 phút. Thứ hai nằm nghiêng để dễ thở hơn.",
                "Câu mới.",
            ],
        }
    )
    gemini_box["llm"] = fake = FakeGemini(main=copied)
    _connect_gemini(auth_client)
    uid = auth_client.get("/api/auth/me").json()["id"]
    with Session(auth_client.app.state.engine) as s:
        p = Product(
            user_id=uid,
            shopee_item_id="9",
            name="Gối ngủ trưa",
            price=120000,
            aff_link="https://s.shopee.vn/x",
        )
        s.add(p)
        s.commit()
        pid = p.id
    d2 = auth_client.post(
        f"/api/references/{ref['id']}/apply", json={"mode": "structure", "product_id": pid}
    ).json()
    o = d2["originality"]
    assert o["rewrites"] == 1 and o["dropped"] and o["ok"]
    assert all(longest_common_run(x, SOURCE)[0] < MAX_RUN for x in d2["narration"])
    assert any("Lần trước bị trùng lời gốc" in p for p in fake.prompts)
    assert d2["disclosure"] and d2["first_comment"].startswith("👉 Link sản phẩm")
    assert "Kênh A" not in json.dumps(d2)

    gemini_box["llm"] = FakeGemini(error=AIError("hết hạn mức"))
    d3 = auth_client.post(f"/api/references/{ref['id']}/apply", json={"mode": "remix"}).json()
    assert d3["source"] == "rules" and "hết hạn mức" in d3["ai_error"]


def test_preserve_beats_keeps_all_lines_and_reference_pace(auth_client, gemini_box, upstream):
    import httpx

    from reelaff.references.analysis import SegmentOut

    segs = [
        SegmentOut(text=f"Nhịp thứ {i + 1} rất ngắn và nhanh.", duration=1.8) for i in range(12)
    ]
    full = ANALYSIS.model_copy(
        update={
            "transcript": " ".join(s.text for s in segs),
            "segments": segs,
            "duration_estimate": 21.6,
        }
    )
    upstream.hosts["www.youtube.com"] = lambda r: httpx.Response(
        200, json={"title": "12 nhịp nhanh", "author_name": "Kênh A"}
    )
    gemini_box["llm"] = FakeGemini(analysis=full)
    _connect_gemini(auth_client)
    ref = auth_client.post(
        "/api/references/link", json={"url": "https://youtube.com/shorts/abcdefghijk"}
    ).json()
    assert len(ref["transcript"].splitlines()) == 12
    assert len(ref["segments"]) == 12
    sb = auth_client.post(
        "/api/videos",
        json={
            "topic": "Theo mẫu 12 nhịp",
            "script": ref["transcript"],
            "reference_id": ref["id"],
            "preserve_beats": True,
        },
    ).json()
    # không bị gộp ép xuống 8 cảnh, mọi cảnh nối tiếp bằng cut, tốc độ đọc nhanh
    assert len(sb["scenes"]) == 12
    assert all(sc["transition"] == "cut" for sc in sb["scenes"])
    assert sb["video"]["preserve_beats"] is True
    assert sb["video"]["speech_rate"] >= 1.15
    assert any(sc["duration"] < 3.0 for sc in sb["scenes"])
    # đổi tốc độ đọc trên trang Phân cảnh
    upd = auth_client.patch(f"/api/videos/{sb['video']['id']}", json={"speech_rate": 1.25}).json()
    assert upd["video"]["speech_rate"] == 1.25
