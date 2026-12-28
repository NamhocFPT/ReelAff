"""Xoay mới phải giữ đúng ý chính: bản lạc đề bị bắt, viết lại một lần, caption theo nội dung."""

from reelaff.ideas.main_content import MainOut
from reelaff.references.fidelity import (
    Core,
    Judge,
    caption_mentions,
    check,
    coverage,
    new_numbers,
    remix_notes,
    rules_core,
)
from tests.test_references import MAIN, _connect_gemini

SOURCE = (
    "Hai giờ sáng, vua dậy đi vệ sinh. Người phải lo chuyện đó là bạn. Có nghề này thật ở nước "
    "Anh, năm trăm năm trước. Bạn lo cái bồn cầu của vua, giúp vua mặc đồ. Còn một lá thư còn "
    "giữ tới giờ, kể đêm đó vua uống thuốc xong đi ngon lành rồi nghỉ khỏe tới mười giờ sáng. "
    "Trước bạn có "
    "ông Henry Norris, làm mười năm. Rồi ông bị tố qua lại với hoàng hậu và bị xử tử."
)
CORE = Core(
    topic="Nghề hầu vua đi vệ sinh ở hoàng gia Anh 500 năm trước",
    hook="Hai giờ sáng vua dậy đi vệ sinh, và người lo việc đó là bạn",
    payoff="Nghề kỳ cục nhưng ai cũng giành vì được ở sát vua",
    facts=["Có thật ở nước Anh, năm trăm năm trước", "Henry Norris làm mười năm rồi bị xử tử"],
    entities=["vua", "Anh", "Henry Norris", "vệ sinh"],
    teaser="Nghề hầu vua đi vệ sinh từng được giành nhau làm — vì sao?",
    hashtags=["#lichsu", "#nghela"],
)
ON = [
    "Nửa đêm vua cần đi vệ sinh, ai lo? Ở nước Anh xưa có hẳn một nghề cho việc này.",
    "Người làm nghề còn giúp vua mặc đồ, thậm chí chuyển thư cho quan.",
    "Henry Norris giữ chức này mười năm, rồi mất đầu vì một lời tố cáo.",
]
OFF = [
    "Năm mươi lăm thế kỷ trước có nghề kiểm tra chăn gối của nhà vua.",
    "Người kiểm tra phải ngủ thử từng chiếc gối lông ngỗng.",
    "Theo dõi Vẹt để biết thêm nghề lạ nha!",
]


def test_rules_catch_off_topic_and_invented_era():
    cov_on, _ = coverage(CORE, "\n".join(ON))
    cov_off, missing = coverage(CORE, "\n".join(OFF))
    assert cov_on >= 0.75 and cov_off < 0.5 and "Henry Norris" in missing
    assert "nam muoi lam the ky" in new_numbers("\n".join(OFF), SOURCE)
    assert new_numbers("\n".join(ON), SOURCE) == []
    fid, _ = check(None, CORE, SOURCE, OFF, "Theo dõi kênh nha")
    assert not fid.ok and fid.unverified
    assert check(None, CORE, SOURCE, ON, "x")[0].ok
    assert not caption_mentions("Theo dõi Vẹt nha! #vet", CORE)
    assert caption_mentions("Vì sao nghề hầu vua lại được giành nhau?", CORE)


def test_remix_notes_keep_core_and_forbid_new_subject():
    n = remix_notes(CORE, "remix")
    assert CORE.topic in n and "Henry Norris" in n and "KHÔNG đổi sang chủ đề khác" in n
    s = remix_notes(CORE, "structure", "Gối ngủ trưa")
    assert "Gối ngủ trưa" in s and "KHÔNG kể lại câu chuyện của mẫu" in s


def test_rules_core_picks_names_and_numbers():
    c = rules_core(SOURCE, {"hook_text": "Hai giờ sáng, vua dậy đi vệ sinh."}, "Nghề lạ")
    assert "Henry Norris" in c.entities and any("mười năm" in f for f in c.facts)


class Writer:
    """Lần 1 viết lạc đề, lần 2 viết đúng — giám khảo chấm theo nội dung thật."""

    provider = "gemini"
    model = "fake"
    last_usage = None

    def __init__(self, always_off=False):
        self.calls, self.prompts, self.always_off = 0, [], always_off

    def parse(self, system, prompt, schema, effort="medium"):
        self.prompts.append(str(prompt))
        from reelaff.references.engage import DNA, Engage

        if schema is DNA:
            return DNA(hook_mechanism="ngôi 'bạn'")
        if schema is Engage:
            return Engage(hook=8, curiosity=8, payoff=8, energy=8)
        if schema is Core:
            return CORE
        if schema is Judge:
            on = "Henry Norris" in prompt and "chăn gối" not in prompt
            return Judge(
                score=9 if on else 3, same_topic=on, caption_on_topic=False,
                missing=[] if on else ["Henry Norris"],
                unsupported=[] if on else ["năm mươi lăm thế kỷ trước"],
                reason="" if on else "Nói về kiểm tra chăn gối, không phải đi vệ sinh",
            )  # fmt: skip
        self.calls += 1
        lines = OFF if (self.always_off or self.calls == 1) else ON
        return MainOut(**{**MAIN.model_dump(), "narration": lines, "caption": "Theo dõi Vẹt nha!"})


def _ref(client):
    return client.post(
        "/api/references/transcript", json={"transcript": SOURCE, "title": "Nghề lạ"}
    ).json()


def test_off_topic_remix_is_rewritten_once_with_feedback(auth_client, gemini_box):
    ref = _ref(auth_client)
    gemini_box["llm"] = w = Writer()
    _connect_gemini(auth_client)
    d = auth_client.post(f"/api/references/{ref['id']}/apply", json={"mode": "remix"}).json()
    f = d["fidelity"]
    assert f["ok"] and f["retried"] and f["score"] == 9
    assert all(x in d["narration"] for x in ON) and d["topic"] == CORE.topic
    assert any("LẠC Ý CHÍNH" in p and "năm mươi lăm thế kỷ" in p for p in w.prompts)
    # caption chung chung "Theo dõi" → thay bằng caption theo nội dung
    assert d["caption"].startswith(CORE.teaser) and "#lichsu" in d["caption"]
    assert d["core"]["topic"] == CORE.topic


def test_still_off_topic_shows_warning_not_green(auth_client, gemini_box):
    ref = _ref(auth_client)
    gemini_box["llm"] = Writer(always_off=True)
    _connect_gemini(auth_client)
    d = auth_client.post(f"/api/references/{ref['id']}/apply", json={"mode": "remix"}).json()
    f = d["fidelity"]
    assert not f["ok"] and f["retried"] and f["score"] <= 4
    assert "Henry Norris" in f["missing"] and f["unverified"]
