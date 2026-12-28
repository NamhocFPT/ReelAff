"""Xoay mới phải cuốn hút như bản gốc: ADN cuốn hút, chế độ, chấm điểm, sửa vài chỗ."""

from sqlmodel import Session, select

from reelaff.ideas.main_content import MainOut
from reelaff.models import Scene
from reelaff.references.engage import (
    DNA,
    Engage,
    bland_hits,
    merge_locked,
    mode_notes,
    rules_dna,
    rules_engage,
)
from reelaff.references.fidelity import Core, Judge
from tests.test_fidelity import CORE, ON, SOURCE
from tests.test_references import MAIN, _connect_gemini

BLAND_LINES = ["Hôm nay mình sẽ cùng tìm hiểu một nghề thật thú vị.", *ON]
HOOKY = ["Hai giờ sáng. Vua gọi. Và người phải chạy tới là bạn.", *ON[1:]]


def test_rules_dna_and_bland_phrases():
    d = rules_dna(SOURCE, 30)
    assert "bạn" in d.hook_mechanism and d.twist.endswith("xử tử.") and d.seconds_per_beat
    assert set(bland_hits(BLAND_LINES)) >= {"hôm nay mình sẽ", "thật thú vị"}
    assert bland_hits(HOOKY) == []
    assert rules_engage(HOOKY).energy > rules_engage(BLAND_LINES).energy


def test_close_mode_keeps_whole_story_and_lists_rules():
    n = mode_notes(CORE, DNA(hook_mechanism="ngôi 'bạn'", twist="bị xử tử"), "close", SOURCE)
    assert "BÁM SÁT" in n and "Henry Norris" in n and "ngôi 'bạn'" in n and "CẤM câu sáo rỗng" in n
    assert "SÁNG TẠO" in mode_notes(CORE, DNA(hook_mechanism="x"), "creative", SOURCE)


def test_merge_locked_keeps_untouched_lines():
    got = merge_locked(["a", "b", "c"], ["mở", "a", "y", "c", "kết"], [1], ("mở", "kết"))
    assert got == ["a", "y", "c"]
    assert merge_locked(["a", "b"], ["a"], [1]) == ["a", "b"]


class Writer:
    provider = "gemini"
    model = "fake"
    last_usage = None

    def __init__(self, first=BLAND_LINES):
        self.calls, self.prompts, self.first = 0, [], first

    def parse(self, system, prompt, schema, effort="medium"):
        self.prompts.append(str(prompt))
        if schema is Core:
            return CORE
        if schema is DNA:
            return DNA(hook_mechanism="ngôi 'bạn' đặt người xem vào tình huống", twist="bị xử tử")
        if schema is Judge:
            return Judge(score=9, same_topic=True)
        if schema is Engage:
            bland = "thú vị" in prompt
            if "Henry Norris, làm mười năm" in prompt:  # bản gốc
                return Engage(hook=9, curiosity=8, payoff=8, energy=8)
            return Engage(
                hook=4 if bland else 9,
                curiosity=6 if bland else 8,
                payoff=7,
                energy=4 if bland else 9,
                note="Câu mở dài, nhạt",
            )
        self.calls += 1
        lines = self.first if self.calls == 1 else HOOKY
        return MainOut(**{**MAIN.model_dump(), "narration": lines, "caption": CORE.teaser})


def _ref(client):
    return client.post(
        "/api/references/transcript", json={"transcript": SOURCE, "title": "Nghề lạ"}
    ).json()


def test_bland_rewrite_is_retried_until_as_hooky_as_source(auth_client, gemini_box):
    ref = _ref(auth_client)
    gemini_box["llm"] = w = Writer()
    _connect_gemini(auth_client)
    d = auth_client.post(f"/api/references/{ref['id']}/apply", json={"mode": "remix"}).json()
    e = d["engagement"]
    assert d["style"] == "close" and e["ok"] and e["retried"] and e["bland"] == []
    assert e["source"] == 8.4 and e["score"] >= e["source"] - 1
    assert any(x.startswith("Hai giờ sáng") for x in d["narration"][:2])
    assert any("CHƯA CUỐN HÚT" in p and "hôm nay mình sẽ" in p for p in w.prompts)
    assert any("BÁM SÁT" in p and "LỜI GỐC" in p for p in w.prompts)
    assert d["dna"]["twist"] == "bị xử tử"


def test_regen_only_selected_lines(auth_client, gemini_box):
    ref = _ref(auth_client)
    gemini_box["llm"] = w = Writer(first=HOOKY)
    _connect_gemini(auth_client)
    prev = ["Câu một giữ.", "Câu hai nhạt.", "Câu ba giữ."]
    d = auth_client.post(
        f"/api/references/{ref['id']}/apply",
        json={"mode": "remix", "style": "balanced", "prev": prev, "regen": [1]},
    ).json()
    assert d["narration"][0] == "Câu một giữ." and d["narration"][2] == "Câu ba giữ."
    assert d["narration"][1] == HOOKY[0] and d["regen"] == [1] and len(d["narration"]) == 3
    assert any("[VIẾT LẠI] Câu hai nhạt." in p for p in w.prompts)


def test_own_footage_reuse_only_for_confirmed_uploads(auth_client, monkeypatch, settings):
    import io
    import os

    import reelaff.api.references as api_refs
    from reelaff.references import analysis

    for mod in (analysis, api_refs):
        monkeypatch.setattr(mod, "probe_duration", lambda p: 20.0)
        monkeypatch.setattr(mod, "detect_cuts", lambda p: 3)
    monkeypatch.setattr(api_refs, "transcribe_local", lambda p: None)
    up = lambda own: auth_client.post(  # noqa: E731
        "/api/references/upload",
        files={"file": ("toi-quay.mp4", io.BytesIO(b"\x00" * 1000), "video/mp4")},
        data={"transcript": SOURCE, "own_footage": "true" if own else "false"},
    ).json()
    other = up(False)
    assert not other["own_footage"]
    body = {"narration": ON, "caption": "Nghề lạ #lichsu"}
    res = auth_client.post(f"/api/references/{other['id']}/footage-video", json=body)
    assert res.status_code == 409 and "bản quyền" in res.json()["detail"]
    mine = up(True)
    assert mine["own_footage"]
    stock = settings.data_dir + "/media/stock"
    assert [f for f in os.listdir(stock) if f.startswith("own-")]
    d = auth_client.post(f"/api/references/{mine['id']}/footage-video", json=body)
    assert d.status_code == 201, d.text
    vid = d.json()["video"]["id"] if "video" in d.json() else d.json()["id"]
    with Session(auth_client.app.state.engine) as s:
        scenes = s.exec(select(Scene).where(Scene.video_id == vid).order_by(Scene.position)).all()
        assert scenes and all(sc.background_id and sc.footage_offset is not None for sc in scenes)
        assert all(sc.acting_json is None for sc in scenes)
        offs = [sc.footage_offset for sc in scenes]
        assert offs[0] == 0 and len(set(offs)) > 1 and max(offs) < 20
        from reelaff.storyboard.pipeline import background_props

        bg = background_props(s, scenes[1], settings.data_dir + "/media")
        assert bg["footage"] and bg["offset"] == offs[1]
