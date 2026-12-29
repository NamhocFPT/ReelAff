"""Phiếu sản xuất + video mẫu chạy được ở mọi cách làm (từng bước / tự động / hàng loạt)."""

from sqlmodel import Session

from reelaff.models import AutoRun, Character, Video
from tests.test_auto import get, run_all, start
from tests.test_storyboard import product_id  # noqa: F401 — fixture

TRANSCRIPT = (
    "Bạn có biết vua Henry thứ tám có một người hầu chuyên lo việc đi vệ sinh không? "
    "Người đó tên là Groom of the Stool, là chức quan thân cận nhất. "
    "Họ biết mọi bí mật của nhà vua và được trả lương rất cao. "
    "Nhưng chức vụ này cũng nguy hiểm vì có người đã bị xử tử. Theo dõi để biết thêm nhé!"
)


def make_ref(client, title="Nghề hầu vua đi vệ sinh"):
    r = client.post("/api/references/transcript", json={"title": title, "transcript": TRANSCRIPT})
    assert r.status_code in (200, 201), r.text
    return r.json()["id"]


def test_brief_roundtrip(auth_client):
    assert auth_client.get("/api/brief").json()["style"] == "auto"
    body = {"source": "reference", "ref": 5, "rewrite": "balanced", "style": "stickman"}
    saved = auth_client.put("/api/brief", json=body).json()
    assert saved["rewrite"] == "balanced" and saved["mode"] == "manual"
    got = auth_client.get("/api/brief").json()
    assert got["source"] == "reference" and got["ref"] == 5 and got["style"] == "stickman"
    assert auth_client.put("/api/brief", json={"style": "x"}).status_code == 422


def test_reference_auto_run_with_stickman_keeps_choice(auth_client):
    rid = make_ref(auth_client)
    run = start(auth_client, reference_id=rid, rewrite="close", preset="stickman_story")
    run_all(auth_client)
    run = get(auth_client, run["id"])
    assert run["status"] == "done", run
    with Session(auth_client.app.state.engine) as s:
        r = s.get(AutoRun, run["id"])
        assert r.reference_id == rid and r.rewrite == "close"
        v = s.get(Video, run["video_id"])
        assert v.look == "whiteboard" and v.sfx
        assert s.get(Character, v.host_id).species == "stickman"
        assert v.published_at is None  # vẫn phải chờ duyệt


def test_reference_batch_several_samples(auth_client):
    a, b = make_ref(auth_client, "Mẫu A"), make_ref(auth_client, "Mẫu B")
    res = auth_client.post(
        "/api/auto/batches", json={"reference_ids": [a, b, 999], "rewrite": "creative"}
    )
    assert res.status_code == 201, res.text
    data = res.json()
    assert data["total"] == 2 and data["skipped"][0]["reference_id"] == 999
    with Session(auth_client.app.state.engine) as s:
        rows = [s.get(AutoRun, r["id"]) for r in data["runs"]]
        assert {r.reference_id for r in rows} == {a, b} and all(
            r.rewrite == "creative" for r in rows
        )


def test_reference_with_product_and_series_host(auth_client, product_id):  # noqa: F811
    rid = make_ref(auth_client)
    cat = auth_client.post("/api/characters", json={"name": "Mèo Mun", "species": "cat"}).json()
    run = start(auth_client, reference_id=rid, product_id=product_id, host_id=cat["id"])
    run_all(auth_client)
    run = get(auth_client, run["id"])
    assert run["status"] == "done", run
    with Session(auth_client.app.state.engine) as s:
        v = s.get(Video, run["video_id"])
        assert v.host_id == cat["id"] and v.product_id == product_id


def test_reference_run_rejects_other_users_sample(auth_client):
    res = auth_client.post("/api/auto/runs", json={"reference_id": 12345})
    assert res.status_code == 404


# ---- Ma trận: nguồn × phong cách × cách làm — lựa chọn phải tới được dữ liệu dựng video ----

import pytest  # noqa: E402
from sqlmodel import select  # noqa: E402

from reelaff.models import Product, Scene  # noqa: E402
from reelaff.storyboard.pipeline import video_props  # noqa: E402

STYLE_PRESET = {"auto": "auto", "default": "", "stickman": "stickman_story"}
STORY = "Nước Anh năm trăm năm trước có nghề hầu vua.\nCâu chuyện trong triều đình.\nÔng bị xử tử."


def _props(client, vid):
    with Session(client.app.state.engine) as s:
        v = s.get(Video, vid)
        scenes = s.exec(select(Scene).where(Scene.video_id == vid).order_by(Scene.position)).all()
        p = s.get(Product, v.product_id) if v.product_id else None
        return v, video_props(v, p, list(scenes), None, s)


@pytest.mark.parametrize("source", ["product", "topic", "reference"])
@pytest.mark.parametrize("style", ["auto", "default", "stickman"])
@pytest.mark.parametrize("mode", ["manual", "auto"])
def test_choice_survives_to_render_payload(auth_client, product_id, source, style, mode):  # noqa: F811
    cat = auth_client.post("/api/characters", json={"name": "Mèo Mun", "species": "cat"}).json()
    host = cat["id"] if style == "default" else None  # chọn người dẫn tay ở phong cách mặc định
    preset = STYLE_PRESET[style]
    pid = product_id if source == "product" else None
    if mode == "manual":
        body = {"product_id": pid, "topic": "Nghề hầu vua", "script": STORY, "preset": preset}
        if host:
            body["host_id"] = host
        if source == "product":
            body["script"] = (
                "Bình giữ nhiệt giữ lạnh lâu.\nNắp kín không đổ.\nLink ở bình luận đầu."
            )
        r = auth_client.post("/api/videos", json=body)
        assert r.status_code in (200, 201), r.text
        vid = r.json()["video"]["id"]
    else:
        body = {"preset": preset, "product_id": pid}
        if source == "reference":
            body["reference_id"] = make_ref(auth_client)
        elif source == "topic":
            body["topic"] = "Lịch sử nghề hầu vua"
        if host:
            body["host_id"] = host
        run = start(auth_client, **body)
        run_all(auth_client)
        run = get(auth_client, run["id"])
        assert run["status"] == "done", run
        vid = run["video_id"]
    v, props = _props(auth_client, vid)
    species = props["mascot"]["species"]
    assert props["look"] == v.look
    if style == "stickman":
        assert v.look == "whiteboard" and species == "stickman" and props["sfx"]
    if host:
        assert v.host_id == host and species == "cat"
    if source == "product":
        assert v.product_id == product_id and species != "stickman" or style == "stickman"
    if style == "auto":
        assert v.style_reason.startswith("Tự chọn")


def test_suggestions_from_posted_videos(auth_client):
    from reelaff.models import VideoStatus

    assert auth_client.get("/api/brief/suggestions").json() == []
    r = auth_client.post(
        "/api/videos",
        json={"topic": "Nghề hầu vua", "script": STORY, "preset": "stickman_story"},
    )
    vid = r.json()["video"]["id"]
    with Session(auth_client.app.state.engine) as s:
        v = s.get(Video, vid)
        v.status = VideoStatus.PUBLISHED
        s.add(v)
        s.commit()
    out = auth_client.get("/api/brief/suggestions").json()
    assert out[0]["video_id"] == vid and out[0]["why"] == "đã đăng gần đây"
    assert out[0]["brief"]["style"] == "stickman" and out[0]["brief"]["source"] == "topic"


def test_suggestions_sorted_by_real_commission(auth_client):
    """Làm thêm kiểu này: video có hoa hồng thật (Sub ID r<id>) đứng trước, đơn huỷ không tính."""
    from datetime import UTC, datetime, timedelta

    from reelaff.models import Conversion, ConversionKind, VideoStatus

    ids = []
    for t in ("Một", "Hai", "Ba"):
        r = auth_client.post(
            "/api/videos",
            json={"topic": f"Chuyện {t}", "script": STORY, "preset": "stickman_story"},
        )
        ids.append(r.json()["video"]["id"])
    now = datetime.now(UTC)
    with Session(auth_client.app.state.engine) as s:
        for i, vid in enumerate(ids):  # video mới nhất là ids[2]
            v = s.get(Video, vid)
            v.status = VideoStatus.PUBLISHED
            v.published_at = now - timedelta(days=3 - i)
            s.add(v)

        def conv(n, sub, commission, status="COMPLETED"):
            s.add(
                Conversion(
                    user_id=1,
                    kind=ConversionKind.PROVISIONAL,
                    conversion_id=f"c{n}",
                    order_id=f"o{n}",
                    item_id="1",
                    item_name="x",
                    order_status=status,
                    sub_id2=sub,
                    commission=commission,
                )
            )

        conv(1, f"r{ids[0]}", 12000)
        conv(2, f"r{ids[0]}", 3000)
        conv(3, f"r{ids[1]}", 50000, status="CANCELLED")  # huỷ: không tính
        s.commit()
    out = auth_client.get("/api/brief/suggestions").json()
    assert [o["video_id"] for o in out] == [ids[0], ids[2], ids[1]]
    assert out[0]["why"] == "2 đơn · 15.000đ hoa hồng"
    assert out[1]["why"] == out[2]["why"] == "đã đăng gần đây"
