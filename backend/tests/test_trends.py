"""Xu hướng YouTube: kết nối, bảng thịnh hành, tìm kiếm, bộ nhớ đệm 6 giờ, đếm hạn mức."""

import httpx

from reelaff.trends.youtube import parse_duration

KEY = "AIzaTestYouTubeKey12345"


def _video(vid: str, title: str, views: int, dur: str, hours_ago: int = 10) -> dict:
    from datetime import UTC, datetime, timedelta

    pub = (datetime.now(UTC) - timedelta(hours=hours_ago)).strftime("%Y-%m-%dT%H:%M:%SZ")
    return {
        "id": vid,
        "snippet": {
            "title": title,
            "channelTitle": "Kênh A",
            "publishedAt": pub,
            "thumbnails": {"medium": {"url": f"https://i.ytimg.com/vi/{vid}/mqdefault.jpg"}},
        },
        "statistics": {"viewCount": str(views), "likeCount": "10", "commentCount": "2"},
        "contentDetails": {"duration": dur},
    }


class FakeYouTube:
    def __init__(self) -> None:
        self.calls: list[httpx.Request] = []
        self.fail: tuple[int, dict] | None = None

    def __call__(self, req: httpx.Request) -> httpx.Response:
        self.calls.append(req)
        if self.fail:
            return httpx.Response(self.fail[0], json=self.fail[1])
        path = req.url.path.rsplit("/", 1)[-1]
        if path == "search":
            return httpx.Response(
                200, json={"items": [{"id": {"videoId": "s1"}}, {"id": {"videoId": "s2"}}]}
            )
        if req.url.params.get("id"):
            return httpx.Response(
                200,
                json={
                    "items": [
                        _video("s1", "Mẹo bếp 30 giây", 9000, "PT30S"),
                        _video("s2", "Vlog dài", 50000, "PT3M"),
                    ]
                },
            )
        return httpx.Response(
            200,
            json={
                "items": [
                    _video("p1", "Ít xem/giờ", 1000, "PT45S", hours_ago=100),
                    _video("p2", "Nhiều xem/giờ", 5000, "PT50S", hours_ago=5),
                    _video("p3", "Video dài", 90000, "PT12M"),
                ]
            },
        )


def _connect(auth_client, upstream) -> FakeYouTube:
    yt = FakeYouTube()
    upstream.hosts["www.googleapis.com"] = yt
    r = auth_client.put("/api/integrations/youtube", json={"public_id": "", "secret": KEY})
    assert r.status_code == 200, r.text
    assert r.json()["saved"] is True
    return yt


def test_parse_duration():
    assert parse_duration("PT1M5S") == 65
    assert parse_duration("PT45S") == 45
    assert parse_duration("P1DT1H") == 90000
    assert parse_duration("") == 0


def test_needs_key_first(auth_client):
    r = auth_client.get("/api/trends/youtube")
    assert r.status_code == 409
    assert "YouTube" in r.json()["detail"]
    assert auth_client.get("/api/trends/youtube/options").json()["connected"] is False


def test_popular_sorted_by_views_per_hour_shorts_only_and_cached(auth_client, upstream):
    yt = _connect(auth_client, upstream)
    n_check = len(yt.calls)
    r = auth_client.get("/api/trends/youtube?mode=popular&category=26")
    assert r.status_code == 200, r.text
    body = r.json()
    assert [v["video_id"] for v in body["items"]] == ["p2", "p1"]  # bỏ video dài, xếp theo xem/giờ
    assert body["items"][0]["url"] == "https://www.youtube.com/shorts/p2"
    assert body["cached"] is False and body["units_used"] == 1
    req = yt.calls[-1]
    assert req.url.params["chart"] == "mostPopular" and req.url.params["regionCode"] == "VN"
    assert req.url.params["videoCategoryId"] == "26"
    # lần 2 trong 6 giờ: lấy từ bộ nhớ đệm, không gọi YouTube
    again = auth_client.get("/api/trends/youtube?mode=popular&category=26").json()
    assert again["cached"] is True and len(yt.calls) == n_check + 1
    # làm mới: gọi lại
    auth_client.get("/api/trends/youtube?mode=popular&category=26&refresh=true")
    assert len(yt.calls) == n_check + 2
    opts = auth_client.get("/api/trends/youtube/options").json()
    assert opts["connected"] is True and opts["units_today"] == 2  # 2 lần gọi YouTube thật


def test_search_costs_101_units_and_filters_shorts(auth_client, upstream):
    yt = _connect(auth_client, upstream)
    r = auth_client.get("/api/trends/youtube?mode=search&q=mẹo bếp&days=7")
    assert r.status_code == 200, r.text
    body = r.json()
    assert [v["video_id"] for v in body["items"]] == ["s1"]
    assert body["units_used"] == 101
    search = next(c for c in yt.calls if c.url.path.endswith("/search"))
    assert search.url.params["order"] == "viewCount"
    assert search.url.params["videoDuration"] == "short"
    assert "publishedAfter" in search.url.params
    assert auth_client.get("/api/trends/youtube?mode=search&q=").status_code == 422


def test_quota_and_disabled_api_errors_are_explained(auth_client, upstream):
    yt = _connect(auth_client, upstream)
    yt.fail = (403, {"error": {"message": "quota", "errors": [{"reason": "quotaExceeded"}]}})
    r = auth_client.get("/api/trends/youtube?mode=popular&refresh=true")
    assert r.status_code == 429 and "hạn mức" in r.json()["detail"]
    yt.fail = (
        403,
        {
            "error": {
                "message": "YouTube Data API v3 has not been used in project 1 before",
                "errors": [{"reason": "accessNotConfigured"}],
            }
        },
    )
    r = auth_client.get("/api/trends/youtube?mode=popular&category=10&refresh=true")
    assert r.status_code == 409 and "YouTube Data API v3" in r.json()["detail"]


def test_invalid_key_is_not_saved_and_key_never_echoed(auth_client, upstream):
    yt = FakeYouTube()
    yt.fail = (
        400,
        {"error": {"message": "API key not valid.", "errors": [{"reason": "badRequest"}]}},
    )
    upstream.hosts["www.googleapis.com"] = yt
    r = auth_client.put("/api/integrations/youtube", json={"public_id": "", "secret": KEY})
    assert r.status_code == 200
    assert r.json()["saved"] is False
    assert r.json()["result"]["code"] == "invalid_key"
    assert KEY not in r.text
