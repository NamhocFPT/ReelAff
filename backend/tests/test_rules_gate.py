"""Quy chế kịch bản trong luồng thật (AI giả, không gọi AI thật): tự sửa 1 lần, "Cần sửa",
"Vẫn dùng", sửa lời, hàng loạt không dựng, kiểm bản nháp miễn phí, mẫu dự phòng đạt quy chế."""

from sqlmodel import Session, select

from reelaff.ideas.main_content import rules_main, rules_retell
from reelaff.ideas.persona import Persona
from reelaff.ideas.script_rules import check
from reelaff.ideas.templates import IdeaDraft, fallback_scripts
from reelaff.ideas.topics import fallback_topic_scripts
from reelaff.models import AutoRun, Integration, IntegrationProvider, Scene, Video
from tests.test_auto import FakeGemini, get, run_all, stage, start
from tests.test_freeform import create_free

BAD = [
    "Xin chào các bạn, hôm nay mình sẽ kể một chuyện rất thú vị.",
    "Chuyện xảy ra ở một nơi rất xa.",
    "Mọi người đều bất ngờ.",
    "Nhớ like và share nhé!",
]
GOOD = [
    "Năm 1536, người hầu thân cận nhất của vua Henry VIII bị xử tử.",
    "Henry Norris lo việc riêng tư nhất của nhà vua mỗi ngày.",
    "Chức vụ ấy cho ông quyền nói chuyện riêng với vua.",
    "Nhưng chính sự thân cận đó kéo ông vào vụ án của hoàng hậu Anne Boleyn.",
    "Vì sao người được vua tin nhất lại là người bị nghi đầu tiên?",
]


class RulesGemini(FakeGemini):
    """MainOut lần lượt trả các kịch bản trong `scripts` (lần cuối lặp lại)."""

    def __init__(self, scripts):
        super().__init__()
        self.scripts = list(scripts)

    def parse(self, system, prompt, schema, effort="medium"):
        if schema.__name__ != "MainOut":
            return super().parse(system, prompt, schema, effort)
        self.calls.append("MainOut")
        lines = self.scripts.pop(0) if len(self.scripts) > 1 else self.scripts[0]
        return schema(
            hook=lines[0],
            points=[{"title": "Ý", "detail": x} for x in lines[1:3]],
            example="",
            tip="",
            cta="",
            narration=lines,
            caption="Nghề hầu vua",
            hashtags=["#lichsu"],
            kind="story",
        )


def _gemini(client, llm):
    client.app.state.ctx.gemini_factory = lambda key: llm
    uid = client.get("/api/auth/me").json()["id"]
    with Session(client.app.state.engine) as s:
        box = client.app.state.ctx.box
        s.add(
            Integration(
                user_id=uid,
                provider=IntegrationProvider.GEMINI,
                public_id="",
                secret_enc=box.encrypt("AIzaFake123456"),
            )
        )
        s.commit()


def test_failing_script_is_rewritten_once_then_passes(auth_client):
    llm = RulesGemini([BAD, GOOD])
    _gemini(auth_client, llm)
    run = start(auth_client, topic="Nghề hầu vua đi vệ sinh")
    run_all(auth_client)
    run = get(auth_client, run["id"])
    assert run["status"] == "done", run
    assert llm.calls.count("MainOut") == 2  # đúng 1 lần tự viết lại
    assert "sửa theo quy chế" in stage(run, "script")["detail"]
    assert run["rules"]["ok"] and run["rules"]["hook_type"]
    with Session(auth_client.app.state.engine) as s:
        v = s.get(Video, run["video_id"])
        assert v.script_text.startswith("Năm 1536") and v.hook_type == run["rules"]["hook_type"]


def test_still_failing_goes_to_needs_fix_then_edit_or_accept(auth_client):
    llm = RulesGemini([BAD])
    _gemini(auth_client, llm)
    run = start(auth_client, topic="Nghề hầu vua đi vệ sinh")
    run_all(auth_client)
    run = get(auth_client, run["id"])
    assert run["status"] == "needs_fix" and run["video_id"] is None  # không chia cảnh, không dựng
    assert llm.calls.count("MainOut") == 2  # 1 lần viết + 1 lần tự sửa, không hơn
    assert "Mở đầu" in run["error"] and "lời chào" in run["error"]
    probs = run["rules"]["problems"]
    assert any(p["part"] == "hook" and p["line"].startswith("Xin chào") for p in probs)
    assert any(p["part"] == "banned" for p in probs)

    # Sửa lời vẫn chưa đạt -> vẫn "Cần sửa", không tốn lượt AI
    res = auth_client.put(f"/api/auto/runs/{run['id']}/script", json={"lines": BAD})
    assert res.status_code == 200 and res.json()["status"] == "needs_fix"
    # Sửa đạt -> chạy tiếp tới chờ duyệt
    res = auth_client.put(f"/api/auto/runs/{run['id']}/script", json={"lines": GOOD})
    assert res.status_code == 200, res.text
    run_all(auth_client)
    run = get(auth_client, run["id"])
    assert run["status"] == "done" and run["video_id"]
    assert llm.calls.count("MainOut") == 2

    # "Vẫn dùng": chạy tiếp với kịch bản chưa đạt
    other = start(auth_client, topic="Nghề nếm cơm cho vua")
    llm.scripts = [BAD]
    run_all(auth_client)
    assert get(auth_client, other["id"])["status"] == "needs_fix"
    res = auth_client.post(f"/api/auto/runs/{other['id']}/accept-script")
    assert res.status_code == 200, res.text
    run_all(auth_client)
    other = get(auth_client, other["id"])
    assert other["status"] == "done" and other["rules_override"]
    assert "Vẫn dùng" in stage(other, "script")["detail"]


def test_batch_never_renders_a_failing_script(auth_client):
    _gemini(auth_client, RulesGemini([BAD]))
    b = auth_client.post("/api/auto/batches", json={"topics": ["Chuyện A xưa", "Chuyện B xưa"]})
    assert b.status_code == 201, b.text
    run_all(auth_client)
    out = auth_client.get(f"/api/auto/batches/{b.json()['id']}").json()
    assert out["needs_fix"] == 2 and out["done"] == 0
    with Session(auth_client.app.state.engine) as s:
        assert s.exec(select(Video)).all() == []
        assert all(r.video_id is None for r in s.exec(select(AutoRun)).all())


def test_draft_check_is_free_and_changes_nothing(auth_client):
    sb = create_free(auth_client, script="\n".join(BAD), topic="Chuyện xưa")
    vid = sb["video"]["id"]
    before = [sc["narration"] for sc in sb["scenes"]]
    out = auth_client.get(f"/api/videos/{vid}/script-check").json()
    assert out["ok"] is False and out["summary"]
    hook = next(p for p in out["problems"] if p["part"] == "hook")
    assert hook["scene_id"] == sb["scenes"][0]["id"]
    with Session(auth_client.app.state.engine) as s:
        now = [
            sc.narration
            for sc in s.exec(select(Scene).where(Scene.video_id == vid).order_by(Scene.position))
        ]
    assert now == before


def test_fallback_templates_and_ctas_pass_the_rules():
    p = Persona()
    names, greet = (p.mascot_name,), (p.opening,)

    class Prod:
        id = 1
        name = "Bình giữ nhiệt inox 500ml"
        price = 189000
        description = "Inox 304. Giữ nóng 12 giờ. Nắp kín có gioăng."
        rating = 4.8
        sales = 1200
        aff_link = None
        commission_rate = None
        images_json = "[]"

    cases = []
    for length in ("short", "medium", "long"):
        for v in range(3):
            cases.append(rules_main(p, Prod(), length=length, mode="auto", variant=v).narration)
            cases.append(rules_main(p, None, "Mẹo ngủ trưa", length=length, variant=v).narration)
    retell = rules_retell(p, "Nghề hầu vua đi vệ sinh", ["Năm 1536"], ["Henry Norris"]).narration
    for d in fallback_scripts(
        IdeaDraft(pillar="Soi giá", hook="Đáng tiền không?", angle="", why=""), Prod(), p
    ):
        cases.append([x for x in d.lines if "[" not in x])
    for d in fallback_topic_scripts(
        IdeaDraft(pillar="Mẹo", hook="Ngủ trưa bao lâu là đủ?", angle="", why=""),
        "Mẹo ngủ trưa",
        p,
        "",
    ):
        cases.append([x for x in d.lines if "[" not in x])
    bad = []
    # mỗi kịch bản kiểm với đúng chủ đề của nó (có kiểm "đúng chủ đề")
    topics = [(x, "Bình giữ nhiệt / mẹo ngủ trưa") for x in cases]
    for lines, topic in [*topics, (retell, "Nghề hầu vua đi vệ sinh")]:
        v = check(lines, topic=topic, names=names, greetings=greet)
        if not v.ok:
            bad.append((lines, v.summary()))
    assert bad == []
