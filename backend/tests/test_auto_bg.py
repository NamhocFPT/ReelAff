"""Tự chọn cảnh nền (Pixabay/Pexels): bỏ cảnh ảnh sản phẩm, không trùng clip, ghi công, cache."""

import httpx
from sqlmodel import Session, select

from reelaff.models import Scene, StockAsset, Video
from reelaff.stock import providers
from tests.test_auto import get, run_all, start
from tests.test_mascot_stock import save_key
from tests.test_storyboard import SCRIPT, product_id  # noqa: F401 — fixture

KEY = "pixabay-real-ish-1234"


def video_hit(i: int) -> dict:
    base = f"https://cdn.pixabay.com/video/{i}"
    return {
        "id": 1000 + i,
        "pageURL": f"https://pixabay.com/videos/clip-{1000 + i}/",
        "duration": 12,
        "user": f"tacgia{i}",
        "user_id": i,
        "videos": {
            "large": {"url": f"{base}_large.mp4", "width": 1920, "height": 1080},
            "medium": {"url": f"{base}_medium.mp4", "width": 1280, "height": 720},
            "small": {"url": f"{base}_small.mp4", "width": 960, "height": 540},
            "tiny": {"url": f"{base}_tiny.mp4", "width": 640, "height": 360, "thumbnail": "t.jpg"},
        },
    }


def pixabay_hosts(upstream, n_hits=6, status=200):
    calls = {"search": 0, "files": [], "queries": []}

    def api(req: httpx.Request):
        if req.url.params.get("key") != KEY:
            return httpx.Response(400, text="[ERROR 400] Invalid or missing API key")
        if status != 200:
            return httpx.Response(status, text="Too many requests")
        if req.url.params.get("id"):
            i = int(req.url.params["id"]) - 1000
            return httpx.Response(200, json={"hits": [video_hit(i)]})
        calls["search"] += 1
        calls["queries"].append((req.url.path, req.url.params.get("q")))
        assert req.url.params.get("safesearch") == "true"
        hits = [video_hit(i) for i in range(n_hits)] if "videos" in req.url.path else []
        return httpx.Response(200, json={"totalHits": n_hits, "hits": hits})

    def cdn(req: httpx.Request):
        calls["files"].append(str(req.url))
        return httpx.Response(
            200, content=b"\x00\x00\x00\x18ftypmp42x", headers={"content-type": "video/mp4"}
        )

    upstream.hosts.update({"pixabay.com": api, "cdn.pixabay.com": cdn})
    providers._SEARCH_CACHE.clear()
    return calls


def connect(client, upstream):
    calls = pixabay_hosts(upstream)
    save_key(client, "pixabay", KEY)
    return calls


def test_auto_run_picks_backgrounds_for_non_product_scenes(auth_client, product_id, upstream):  # noqa: F811
    calls = connect(auth_client, upstream)
    run = start(auth_client, product_id=product_id)
    run_all(auth_client)
    run = get(auth_client, run["id"])
    assign = next(s for s in run["stages"] if s["key"] == "assign")
    assert (
        run["status"] == "done" and "Cảnh nền" in assign["detail"] and "Pixabay" in assign["detail"]
    )
    with Session(auth_client.app.state.engine) as s:
        scenes = s.exec(select(Scene).where(Scene.video_id == run["video_id"])).all()
        with_bg = [sc for sc in scenes if sc.background_id]
        assert with_bg and all(
            sc.template.value not in ("san_pham", "diem_noi_bat", "so_sanh", "cta")
            for sc in with_bg
        )
        ids = [s.get(StockAsset, sc.background_id).external_id for sc in with_bg]
        assert len(ids) == len(set(ids))  # không lặp clip trong một video
        caption = s.get(Video, run["video_id"]).caption
        assert "Cảnh nền:" in caption and "Pixabay" in caption
    # tải bản 720p (medium) về máy, không hotlink
    assert calls["files"] and all(f.endswith("_medium.mp4") for f in calls["files"])


def test_stock_mode_off_and_series_setting(auth_client, product_id, upstream):  # noqa: F811
    calls = connect(auth_client, upstream)
    base = calls["search"]  # lần kiểm tra khoá khi lưu
    run = start(auth_client, product_id=product_id, stock_mode="off")
    run_all(auth_client)
    assert calls["search"] == base and get(auth_client, run["id"])["stock_mode"] == "off"
    chars = auth_client.get("/api/characters").json()["characters"]
    s = auth_client.post(
        "/api/series", json={"name": "Không nền", "host_id": chars[0]["id"], "stock_mode": "off"}
    ).json()
    assert s["stock_mode"] == "off"
    run = start(auth_client, product_id=product_id, series_id=s["id"])
    assert run["stock_mode"] == "off"


def test_no_key_is_silent_in_auto_mode(auth_client, product_id):  # noqa: F811
    run = start(auth_client, product_id=product_id)
    run_all(auth_client)
    run = get(auth_client, run["id"])
    assert run["status"] == "done"
    assert "Cảnh nền" not in next(s for s in run["stages"] if s["key"] == "assign")["detail"]


def test_button_picks_all_scenes_and_errors_are_clear(auth_client, product_id, upstream):  # noqa: F811
    vid = auth_client.post(
        "/api/videos",
        json={
            "topic": "Mẹo ngủ trưa",
            "script": "Ngủ trưa hai mươi phút là đủ.\nĐừng uống cà phê sau ba giờ chiều.\n"
            "Tắt điện thoại trước khi ngủ.",
        },
    ).json()["video"]["id"]
    res = auth_client.post(f"/api/videos/{vid}/auto-backgrounds", json={})
    assert res.status_code == 409 and "Chưa có khoá" in res.text
    calls = connect(auth_client, upstream)
    res = auth_client.post(f"/api/videos/{vid}/auto-backgrounds", json={"provider": "pixabay"})
    assert res.status_code == 200, res.text
    out = res.json()
    assert out["auto_background"]["picked"] >= 3
    assert all(sc["background"] for sc in out["scenes"])
    queries = {q for _, q in calls["queries"]}
    assert {"nap office", "coffee"} <= queries or "coffee" in queries  # từ khoá tiếng Anh
    # lần 2 không thay cảnh đã có nền; cùng từ khoá trong 24h dùng cache, không gọi lại API
    before = calls["search"]
    again = auth_client.post(f"/api/videos/{vid}/auto-backgrounds", json={}).json()
    assert again["auto_background"]["picked"] == 0 and calls["search"] == before
    # thay tất cả: vẫn dùng cache tìm kiếm
    swap = auth_client.post(f"/api/videos/{vid}/auto-backgrounds", json={"replace": True}).json()
    assert swap["auto_background"]["picked"] >= 3 and calls["search"] == before


def test_rate_limit_message(auth_client, upstream):
    vid = auth_client.post(
        "/api/videos", json={"topic": "Mẹo", "script": "Câu một nè.\nCâu hai nè.\nCâu ba nè."}
    ).json()["video"]["id"]
    pixabay_hosts(upstream, status=429)
    auth_client.put("/api/integrations/pixabay", json={"secret": KEY, "force": True})
    res = auth_client.post(f"/api/videos/{vid}/auto-backgrounds", json={})
    assert res.status_code == 409 and "Pixabay" in res.text
