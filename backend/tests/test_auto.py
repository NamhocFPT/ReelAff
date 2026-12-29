"""Tự động tạo video: các giai đoạn, dừng ở "Chờ duyệt", ảnh thật, huỷ, chạy tiếp."""

from sqlmodel import Session, select

from reelaff.ai.llm import AIRateLimitedError
from reelaff.auto import advance_runs, auto_line, auto_script, recover_runs
from reelaff.models import AutoRun, Product, Scene, Video
from reelaff.storyboard.pipeline import process_next, recover_interrupted
from tests.test_storyboard import product_id  # noqa: F401 — fixture


def run_all(client, limit=200):
    """Chạy worker giả: job + theo dõi lần chạy, tới khi không còn gì để làm."""
    with Session(client.app.state.engine) as s:
        for _ in range(limit):
            did = process_next(s, client.app.state.ctx.pipeline)
            did = bool(advance_runs(s)) or did
            if not did:
                return
    raise AssertionError("worker không dừng")


def start(client, **body):
    res = client.post("/api/auto/runs", json=body)
    assert res.status_code == 201, res.text
    return res.json()


def get(client, rid):
    return client.get(f"/api/auto/runs/{rid}").json()


def stage(run, key):
    return next(s for s in run["stages"] if s["key"] == key)


def test_auto_lines_never_claim_experience():
    assert auto_line("[ĐIỀN TRẢI NGHIỆM THẬT: Giữ nóng được bao lâu?]") == (
        "Bạn nào dùng rồi kể giúp nha: Giữ nóng được bao lâu?"
    )
    assert auto_line("Mình đã dùng thử và rất thích.") is None
    assert auto_line("Vẹt xài rồi, ổn áp!") is None
    assert auto_line("Ngủ trưa 20 phút: [KIỂM TRA THÔNG TIN: số phút]") is None
    lines = auto_script(
        ["Hook nè?", "[ĐIỀN TRẢI NGHIỆM THẬT: a?]", "[ĐIỀN TRẢI NGHIỆM THẬT: b?]", "Kết."]
    )
    assert lines == ["Hook nè?", "Bạn nào dùng rồi kể giúp nha: a?", "Kết."]


def test_product_without_real_photo_is_blocked(auth_client):
    uid = auth_client.get("/api/auth/me").json()["id"]
    with Session(auth_client.app.state.engine) as s:
        p = Product(user_id=uid, shopee_item_id="9", name="Không ảnh", price=1000, source="manual")
        s.add(p)
        s.commit()
        pid = p.id
    res = auth_client.post("/api/auto/runs", json={"product_id": pid})
    assert res.status_code == 422 and "ảnh thật" in res.text
    assert auth_client.post("/api/auto/runs", json={}).status_code == 422


def test_full_auto_run_with_templates_stops_at_review(auth_client, product_id, renderer):  # noqa: F811
    run = start(auth_client, product_id=product_id)
    assert run["status"] == "queued" and [s["key"] for s in run["stages"]][-1] == "review"
    run_all(auth_client)
    run = get(auth_client, run["id"])
    assert run["status"] == "done", run
    assert run["source"] == "rules" and run["video_status"] == "pending_review"
    assert all(stage(run, k)["status"] == "done" for k in ("ideas", "pick", "script", "render"))
    assert stage(run, "review")["status"] == "waiting" and run["progress"] >= 85
    with Session(auth_client.app.state.engine) as s:
        video = s.get(Video, run["video_id"])
        assert video.published_at is None and video.fb_video_id is None  # không tự đăng
        assert "[" not in video.script_text and video.host_id is not None
        scenes = s.exec(select(Scene).where(Scene.video_id == video.id)).all()
        assert scenes and all(sc.approved for sc in scenes)
    props = renderer.renders[-1]
    assert props["productImage"].startswith("https://down-vn.img.susercontent.com")
    assert props["mascot"]["species"] == "parrot" and props["disclosure"]


class FakeGemini:
    provider = "gemini"
    model = "fake"

    def __init__(self, rate_limit_on=()):
        self.calls: list[str] = []
        self.rate_limit_on = rate_limit_on

    def parse(self, system, prompt, schema, effort="medium"):
        name = schema.__name__
        self.calls.append(name)
        if name in self.rate_limit_on:
            raise AIRateLimitedError(42)
        if name == "IdeasOut":
            return schema(
                ideas=[
                    {
                        "pillar": "Vẹt soi giá",
                        "hook": "Đáng tiền không?",
                        "angle": "a",
                        "why": "w",
                        "templates": ["hook", "san_pham", "cta"],
                        "slots": [],
                    },
                    {
                        "pillar": "Vẹt so sánh",
                        "hook": "So với bình thường?",
                        "angle": "b",
                        "why": "w",
                        "templates": ["hook", "so_sanh", "cta"],
                        "slots": [],
                    },
                ]
            )
        if name == "RankOut":
            return schema(best=2, reason="Hook so sánh dễ hiểu")
        if name == "ScriptsOut":
            return schema(
                variants=[
                    {
                        "title": "Bản 1",
                        "lines": [
                            "So với bình thường thì sao?",
                            "Theo mô tả, bình dung tích 500ml.",
                            "Mình đã dùng thử một tuần.",
                            "[ĐIỀN TRẢI NGHIỆM THẬT: Giữ nóng bao lâu?]",
                        ],
                        "caption": "Bình 500ml",
                        "hashtags": ["#binh"],
                    }
                ]
            )
        if name == "MainOut":
            return schema(
                hook="So với bình thường thì sao?",
                points=[
                    {"title": "Dung tích", "detail": "Theo mô tả, bình dung tích 500ml."},
                    {"title": "Trải nghiệm", "detail": "Mình đã dùng thử một tuần."},
                ],
                example="Mang đi làm mỗi ngày.",
                tip="[KIỂM TRA THÔNG TIN: giữ nóng 24 giờ]",
                cta="Link ở bình luận đầu tiên nha!",
                narration=[
                    "Bình 500ml này so với bình thường thì sao?",
                    "Theo mô tả, bình dung tích 500ml.",
                    "Mình đã dùng thử một tuần.",
                    "[ĐIỀN TRẢI NGHIỆM THẬT: Giữ nóng bao lâu?]",
                    "[KIỂM TRA THÔNG TIN: giữ nóng 24 giờ]",
                    "Bạn hay mang bình 500ml đi đâu nhất?",
                ],
                caption="Bình 500ml",
                hashtags=["#binh"],
            )
        raise AssertionError(name)


def test_auto_run_with_gemini_ranks_and_sanitizes(auth_client, product_id, gemini_box):  # noqa: F811
    gemini_box["llm"] = FakeGemini()
    auth_client.app.state.ctx.gemini_factory = lambda key: gemini_box["llm"]
    from reelaff.models import Integration, IntegrationProvider

    uid = auth_client.get("/api/auth/me").json()["id"]
    with Session(auth_client.app.state.engine) as s:
        box = auth_client.app.state.ctx.box
        s.add(
            Integration(
                user_id=uid,
                provider=IntegrationProvider.GEMINI,
                public_id="",
                secret_enc=box.encrypt("AIzaFake123456"),
            )
        )
        s.commit()
    run = start(auth_client, product_id=product_id)
    run_all(auth_client)
    run = get(auth_client, run["id"])
    assert run["status"] == "done" and run["source"] == "gemini"
    assert gemini_box["llm"].calls == ["IdeasOut", "RankOut", "MainOut"]
    assert run["idea"]["hook"] == "So với bình thường?" and "so sánh" in run["pick_reason"]
    with Session(auth_client.app.state.engine) as s:
        text = s.get(Video, run["video_id"]).script_text
    assert "Mình đã dùng thử" not in text and "[" not in text
    assert "Bạn nào dùng rồi kể giúp nha: Giữ nóng bao lâu?" in text
    assert "500ml" in text and "24 giờ" not in text  # khẳng định chưa kiểm chứng bị bỏ

    # Gemini chạm giới hạn miễn phí ở bước kịch bản -> dùng mẫu có sẵn, ghi rõ lý do
    gemini_box["llm"] = FakeGemini(rate_limit_on=("MainOut",))
    run = start(auth_client, product_id=product_id)
    run_all(auth_client)
    run = get(auth_client, run["id"])
    assert run["status"] == "done"
    assert "thử lại sau 42 giây" in stage(run, "script")["detail"]


def test_cancel_and_resume_after_scene_failure(auth_client, product_id, renderer):  # noqa: F811
    run = start(auth_client, product_id=product_id)
    with Session(auth_client.app.state.engine) as s:
        process_next(s, auth_client.app.state.ctx.pipeline)  # chỉ chạy bước AI
    run = get(auth_client, run["id"])
    assert run["status"] == "waiting" and run["video_id"]
    cancelled = auth_client.post(f"/api/auto/runs/{run['id']}/cancel").json()
    assert cancelled["status"] == "cancelled"
    run_all(auth_client)  # job cảnh cũ bị bỏ qua
    assert get(auth_client, run["id"])["status"] == "cancelled"
    renderer.fail_next = 50  # mọi lần dựng ảnh xem trước đều lỗi
    resumed = auth_client.post(f"/api/auto/runs/{run['id']}/resume").json()
    assert resumed["status"] == "waiting"
    run_all(auth_client)
    failed = get(auth_client, run["id"])
    assert failed["status"] == "failed" and "giả lập" in failed["error"]
    renderer.fail_next = 0
    auth_client.post(f"/api/auto/runs/{run['id']}/resume")
    run_all(auth_client)
    assert get(auth_client, run["id"])["status"] == "done"
    assert auth_client.post(f"/api/auto/runs/{run['id']}/resume").status_code == 409


def test_resume_after_backend_restart(auth_client, product_id):  # noqa: F811
    run = start(auth_client, product_id=product_id)
    eng = auth_client.app.state.engine
    with Session(eng) as s:
        r = s.get(AutoRun, run["id"])
        r.status = "running"  # giả lập backend tắt giữa bước AI
        s.add(r)
        from reelaff.models import Job, JobStatus

        for j in s.exec(select(Job)).all():
            j.status = JobStatus.RUNNING
            s.add(j)
        s.commit()
        recover_interrupted(s)
        recover_runs(s)
    run_all(auth_client)
    assert get(auth_client, run["id"])["status"] == "done"
    other = auth_client.get("/api/auto/runs").json()
    assert other[0]["id"] == run["id"]


def test_other_host_speaks_own_name(auth_client, product_id):  # noqa: F811
    cat = auth_client.post("/api/characters", json={"name": "Mèo Mun", "species": "cat"}).json()
    run = start(auth_client, product_id=product_id, host_id=cat["id"])
    run_all(auth_client)
    run = get(auth_client, run["id"])
    with Session(auth_client.app.state.engine) as s:
        text = s.get(Video, run["video_id"]).script_text
    assert "Link Mèo Mun để ở bình luận đầu tiên" in text and "Vẹt" not in text


def test_default_characters_created_once(auth_client):
    from reelaff.characters import ensure_defaults
    from reelaff.models import Character, User

    with Session(auth_client.app.state.engine) as s:
        user = s.exec(select(User)).first()
        ensure_defaults(s, user)
        ensure_defaults(s, user)
        assert len(s.exec(select(Character).where(Character.user_id == user.id)).all()) == 2
