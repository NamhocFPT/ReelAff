import wave
from unittest.mock import MagicMock

import pytest

from reelaff.ideas.claude import ClaudeRefusedError, ClaudeScriptGenerator, MockScriptGenerator
from reelaff.jobs.queue import JobQueue
from reelaff.models import JobStatus, Product
from reelaff.products.shopee import MockProductSource, auth_header, sign
from reelaff.reports.service import Conversion, summarize_by_sub_id
from reelaff.subtitles.whisper import Word, to_remotion_json, to_srt
from reelaff.tts.engine import MockTTS, VoiceNotAllowedError

PRODUCT = Product(shopee_item_id="1", name="Bình giữ nhiệt", price=159000, commission_rate=0.1)


def test_shopee_signature_is_deterministic():
    s = sign("app", "secret", 1700000000, '{"query":"x"}')
    assert len(s) == 64
    h = auth_header("app", "secret", '{"query":"x"}', timestamp=1700000000)
    assert h == f"SHA256 Credential=app, Timestamp=1700000000, Signature={s}"


def test_mock_product_source():
    assert len(MockProductSource().search("")) == 3


def test_mock_script_generator():
    script = MockScriptGenerator().generate(PRODUCT)
    assert script.lines and all("http" not in line for line in script.lines)


def test_claude_generator_uses_structured_output_and_fallback():
    fake = MagicMock()
    expected = MockScriptGenerator().generate(PRODUCT)
    fake.beta.messages.parse.return_value = MagicMock(
        stop_reason="end_turn", parsed_output=expected
    )
    gen = ClaudeScriptGenerator(client=fake)
    assert gen.generate(PRODUCT) == expected
    kwargs = fake.beta.messages.parse.call_args.kwargs
    assert kwargs["model"] == "claude-opus-5-5"
    assert kwargs["fallbacks"] == "default"


def test_claude_generator_raises_on_refusal():
    fake = MagicMock()
    fake.beta.messages.parse.return_value = MagicMock(stop_reason="refusal")
    with pytest.raises(ClaudeRefusedError):
        ClaudeScriptGenerator(client=fake).generate(PRODUCT)


def test_mock_tts_writes_wav(tmp_path):
    out = MockTTS().synthesize("xin chào các bạn", "Thùy Dung", tmp_path / "a.wav")
    with wave.open(str(out)) as w:
        assert w.getnframes() > 0


def test_tts_rejects_non_preset_voice(tmp_path):
    with pytest.raises(VoiceNotAllowedError):
        MockTTS().synthesize("x", "Giọng ca sĩ nổi tiếng", tmp_path / "a.wav")


def test_srt_grouping():
    words = [Word(f"w{i}", i * 0.5, i * 0.5 + 0.4) for i in range(6)]
    srt = to_srt(words, max_words=4)
    assert srt.startswith("1\n00:00:00,000 --> 00:00:01,900\nw0 w1 w2 w3\n")
    assert "2\n00:00:02,000 --> 00:00:02,900\nw4 w5" in srt
    assert to_remotion_json(words[:1]) == [{"text": "w0", "start": 0.0, "end": 0.4}]


def test_job_queue_retry_then_fail(session):
    q = JobQueue(session)
    q.enqueue("render", {"video_id": 1}, max_attempts=2)
    job = q.claim_next()
    assert job and q.payload(job) == {"video_id": 1}
    q.fail(job, "boom")
    assert job.status == JobStatus.QUEUED
    job = q.claim_next()
    q.fail(job, "boom")
    assert job.status == JobStatus.FAILED
    assert q.claim_next() is None


def test_summarize_by_sub_id():
    rows = [
        Conversion("reel_001", 100, 3, 30000),
        Conversion("reel_001", 50, 1, 10000),
        Conversion("reel_002", 10, 0, 0),
    ]
    out = summarize_by_sub_id(rows)
    assert out[0] == {
        "sub_id": "reel_001",
        "clicks": 150,
        "orders": 4,
        "commission": 40000,
        "conversion_rate": 0.0267,
    }
