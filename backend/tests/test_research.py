"""Bộ Nghiên cứu YouTube: quét ngách, kênh, so sánh, từ khoá, video + AI, chấm điểm, lịch sử."""

from datetime import UTC, datetime, timedelta

import httpx
from sqlmodel import Session, select

from reelaff.models import Idea
from reelaff.research.ai import CommentInsight, Criterion, ScriptScore, ThumbInsight
from reelaff.research.metrics import channel_report
from reelaff.trends.youtube import ChannelInfo, TrendVideo, parse_channel_ref
from tests.test_editor_pro import connect_fake_ai
from tests.test_trends import KEY

NOW = datetime.now(UTC)


def _vid(vid, ch, views, dur="PT40S", hours_ago=30, likes=100, comments=10):
    pub = (NOW - timedelta(hours=hours_ago)).strftime("%Y-%m-%dT%H:%M:%SZ")
    return {
        "id": vid,
        "snippet": {
            "title": f"Mẹo nhà bếp {vid}",
            "channelTitle": ch,
            "channelId": ch,
            "publishedAt": pub,
            "tags": ["meo", "bep"],
            "description": "mô tả",
            "thumbnails": {"high": {"url": f"https://i.ytimg.com/vi/{vid}/hqdefault.jpg"}},
        },
        "statistics": {
            "viewCount": str(views),
            "likeCount": str(likes),
            "commentCount": str(comments),
        },
        "contentDetails": {"duration": dur},
    }


VIDEOS = {
    "vid00000001": _vid("vid00000001", "UCsmall0000000000000000", 500_000),
    "vid00000002": _vid("vid00000002", "UCbig000000000000000000a", 900_000),
    "vid00000003": _vid("vid00000003", "UCsmall0000000000000000", 20_000, dur="PT5M"),
}
CHANNELS = {
    "UCsmall0000000000000000": ("Kênh Nhỏ", 2_000, "@kenhnho"),
    "UCbig000000000000000000a": ("Kênh Lớn", 2_000_000, "@kenhlon"),
}


def _ch(cid):
    title, subs, handle = CHANNELS[cid]
    return {
        "id": cid,
        "snippet": {
            "title": title,
            "customUrl": handle,
            "country": "VN",
            "publishedAt": "2020-01-01T00:00:00Z",
        },
        "statistics": {"subscriberCount": str(subs), "viewCount": "1", "videoCount": "3"},
        "contentDetails": {"relatedPlaylists": {"uploads": "UU" + cid[2:]}},
    }


class FakeYT:
    def __init__(self):
        self.calls: list[httpx.Request] = []

    def __call__(self, req: httpx.Request) -> httpx.Response:
        self.calls.append(req)
        if req.url.host == "i.ytimg.com":
            return httpx.Response(
                200, content=b"\xff\xd8jpeg", headers={"content-type": "image/jpeg"}
            )
        path = req.url.path.rsplit("/", 1)[-1]
        p = req.url.params
        if path == "search":
            return httpx.Response(
                200,
                json={
                    "items": [{"id": {"videoId": v}} for v in VIDEOS],
                    "pageInfo": {"totalResults": 12000},
                },
            )
        if path == "videos":
            if p.get("chart"):
                return httpx.Response(200, json={"items": [VIDEOS["vid00000001"]]})
            ids = p.get("id", "").split(",")
            return httpx.Response(200, json={"items": [VIDEOS[i] for i in ids if i in VIDEOS]})
        if path == "channels":
            if p.get("forHandle"):
                cid = next((k for k, v in CHANNELS.items() if v[2] == p["forHandle"]), None)
                return httpx.Response(200, json={"items": [_ch(cid)] if cid else []})
            ids = p.get("id", "").split(",")
            return httpx.Response(200, json={"items": [_ch(i) for i in ids if i in CHANNELS]})
        if path == "playlistItems":
            return httpx.Response(
                200,
                json={
                    "items": [
                        {"contentDetails": {"videoId": v}} for v in ("vid00000001", "vid00000003")
                    ]
                },
            )
        if path == "commentThreads":
            return httpx.Response(
                200,
                json={
                    "items": [
                        {
                            "snippet": {
                                "totalReplyCount": 1,
                                "topLevelComment": {
                                    "snippet": {
                                        "textDisplay": "Làm thêm món chay đi",
                                        "likeCount": 9,
                                    }
                                },
                            }
                        }
                    ]
                },
            )
        return httpx.Response(404)


class FakeLLM:
    provider = "gemini"
    model = "fake"
    last_usage = None

    def __init__(self):
        self.prompts = []

    def parse(self, system, prompt, schema, effort="medium"):
        self.prompts.append(prompt)
        c = Criterion(score=4, comment="Mở đầu chậm", fixes=["Vào thẳng vấn đề"])
        if schema is ScriptScore:
            return ScriptScore(
                hook=c, pacing=c.model_copy(update={"score": 7}), structure=c, ending=c,
                retention_risks=["Câu 2 dài"], better_hook="Đừng rửa chảo kiểu này nữa!",
            )  # fmt: skip
        if schema is CommentInsight:
            return CommentInsight(liked=["mẹo nhanh"], ideas=["Món chay 5 phút"])
        if schema is ThumbInsight:
            return ThumbInsight(text_on_image="MẸO", has_face=False, colors=["vàng"])
        raise AssertionError(schema)


def _setup(auth_client, upstream, llm=None):
    yt = FakeYT()
    upstream.hosts["www.googleapis.com"] = yt
    upstream.hosts["i.ytimg.com"] = yt
    assert auth_client.put(
        "/api/integrations/youtube", json={"public_id": "", "secret": KEY}
    ).json()["saved"]
    if llm:
        connect_fake_ai(auth_client, llm)
    return yt


def test_parse_channel_ref():
    assert parse_channel_ref("https://www.youtube.com/@kenhnho") == ("handle", "@kenhnho")
    assert parse_channel_ref("UCsmall0000000000000000x")[0] == "id"
    assert parse_channel_ref("abc") is None


def test_channel_report_posting_hours_in_vn_time():
    ch = ChannelInfo("UC1", "K", "@k", 1000, False, 0, 0, "VN", "", "", "UU1", "")
    v = TrendVideo("v", "Mẹo", "K", "2026-12-01T02:00:00Z", 5000, 50, 5, 40, 1, "", "", True)
    rep = channel_report(ch, [v, v])
    assert rep["hours_vn"][9] == 2  # 02:00 UTC = 9h sáng giờ VN
    assert rep["best_hours_vn"] == [9]
    assert rep["views_per_sub"] == 5.0
    assert rep["audience_estimate"]["label"].startswith("Ước tính")
    assert "Analytics" in rep["audience_estimate"]["note"]


def test_niche_ranks_small_channels_with_big_views(auth_client, upstream):
    _setup(auth_client, upstream)
    r = auth_client.get("/api/research/niche?q=mẹo bếp&max_subs=100000")
    assert r.status_code == 200, r.text
    d = r.json()
    assert [c["title"] for c in d["channels"]] == ["Kênh Nhỏ"]  # kênh lớn bị lọc
    assert d["videos"][0]["video_id"] == "vid00000001" and d["videos"][0]["ratio"] == 250.0
    assert all(v["is_short"] for v in d["videos"])  # bỏ video 5 phút
    assert d["units_used"] == 102 and d["history_id"]
    again = auth_client.get("/api/research/niche?q=mẹo bếp&max_subs=100000").json()
    assert again["cached"] is True and again["units_used"] == 0


def test_channel_and_compare(auth_client, upstream):
    _setup(auth_client, upstream)
    r = auth_client.get("/api/research/channel?ref=https://youtube.com/@kenhnho")
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["channel"]["title"] == "Kênh Nhỏ" and d["sample"] == 2 and d["units_used"] == 3
    assert sum(d["hours_vn"]) == 2 and d["shorts_share"] == 50
    c = auth_client.get("/api/research/compare?refs=@kenhnho,@kenhlon").json()
    assert [x["channel"]["title"] for x in c["channels"]] == ["Kênh Nhỏ", "Kênh Lớn"]
    assert c["units_used"] == 3  # @kenhnho lấy từ bộ nhớ đệm
    assert auth_client.get("/api/research/compare?refs=@kenhnho").status_code == 422


def test_keyword_demand_and_competition_are_estimates(auth_client, upstream):
    _setup(auth_client, upstream)
    d = auth_client.get("/api/research/keyword?q=mẹo bếp&days=30&shorts=false").json()
    assert d["label"].startswith("Ước tính")
    assert d["total_results"] == 12000 and d["sample"] == 3
    assert d["big_channels_in_top"] == 1
    assert 0 <= d["opportunity"] <= 100 and d["competition_level"] in ("thấp", "vừa", "cao")
    assert d["demand_views_per_day_median"] > 0


def test_top_videos_sort_by_engagement(auth_client, upstream):
    _setup(auth_client, upstream)
    d = auth_client.get("/api/research/videos?q=bếp&shorts=false&sort=views").json()
    assert [v["video_id"] for v in d["items"]] == ["vid00000002", "vid00000001", "vid00000003"]
    d = auth_client.get("/api/research/videos?q=bếp&shorts=false&sort=engagement").json()
    assert d["items"][0]["video_id"] == "vid00000003" and d["cached"] is True


def test_video_comments_tags_thumbnail_with_ai(auth_client, upstream):
    llm = FakeLLM()
    _setup(auth_client, upstream, llm)
    r = auth_client.get("/api/research/video?ref=https://www.youtube.com/shorts/vid00000001")
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["tags"] == ["meo", "bep"] and d["comments"][0]["likes"] == 9
    assert d["comment_insight"]["ideas"] == ["Món chay 5 phút"]
    assert d["thumbnail"]["text_on_image"] == "MẸO"
    assert d["units_used"] == 2
    # ý tưởng → Lái tự động (Ý tưởng nội dung tự do, trạng thái mới)
    a = auth_client.post(
        "/api/research/ideas",
        json={"topics": ["Món chay 5 phút", "Món chay 5 phút"], "source": "vid00000001"},
    )
    assert a.json()["added"] == ["Món chay 5 phút"]
    with Session(auth_client.app.state.engine) as s:
        idea = s.exec(select(Idea)).one()
        assert idea.product_id is None and idea.status == "new" and idea.source == "research"


def test_score_script_and_history(auth_client, upstream):
    assert auth_client.post("/api/research/score", json={"script": "x" * 30}).status_code == 409
    llm = FakeLLM()
    connect_fake_ai(auth_client, llm)
    r = auth_client.post(
        "/api/research/score",
        json={"script": "Hôm nay mình chỉ bạn rửa chảo.\nĐầu tiên…", "title": "Rửa chảo"},
    )
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["hook"]["score"] == 4 and d["overall"] == 4.6 and d["better_hook"]
    h = auth_client.get("/api/research/history").json()
    assert h[0]["kind"] == "score" and "4.6/10" in h[0]["summary"]
    full = auth_client.get(f"/api/research/history/{h[0]['id']}").json()
    assert full["data"]["overall"] == 4.6
    assert auth_client.delete(f"/api/research/history/{h[0]['id']}").status_code == 204
    assert auth_client.get("/api/research/history").json() == []


def test_needs_youtube_key(auth_client):
    assert auth_client.get("/api/research/niche?q=bep").status_code == 409
    o = auth_client.get("/api/research/options").json()
    assert o["connected"] is False and o["cost"]["niche"] == 102


def test_autopilot_rewrites_weak_hook(auth_client):
    from reelaff.auto import _check_hook, state_of
    from reelaff.models import AutopilotConfig, AutoRun

    uid = auth_client.get("/api/auth/me").json()["id"]
    lines = ["Hôm nay mình nói về chảo.", "Rửa bằng nước ấm.", "Lau khô ngay."]
    with Session(auth_client.app.state.engine) as s:
        run = AutoRun(user_id=uid, topic="chảo")
        assert _check_hook(s, run, FakeLLM(), lines, "chảo") == (lines, "")  # chưa bật
        s.add(AutopilotConfig(user_id=uid, min_hook_score=6))
        s.commit()
        new, note = _check_hook(s, run, FakeLLM(), lines, "chảo")
        assert new[0] == "Đừng rửa chảo kiểu này nữa!" and new[1:] == lines[1:]
        assert "4/10 < 6" in note and state_of(run)["script_score"]["hook"] == 4
        assert _check_hook(s, run, None, lines, "chảo") == (lines, "")  # không có AI
