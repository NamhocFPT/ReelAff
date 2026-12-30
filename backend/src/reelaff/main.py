"""FastAPI app. Chạy: uv run uvicorn reelaff.main:app --reload --port 8000"""

import logging
import ssl
import threading
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
import truststore
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlmodel import Session

from reelaff import __version__
from reelaff.api import (
    ai_usage,
    assets,
    auth,
    auto,
    brand,
    catalog,
    characters,
    content,
    editor,
    editor_pro,
    ideas,
    integrations,
    queue,
    references,
    reports,
    shopee,
    stock,
    storyboard,
    tasks,
    writer,
)
from reelaff.api import autopilot as autopilot_api
from reelaff.api import brief as brief_api
from reelaff.api import images as images_api
from reelaff.api import mcp as mcp_api
from reelaff.api import music as music_api
from reelaff.api import research as research_api
from reelaff.api import stories as stories_api
from reelaff.api import studio as studio_api
from reelaff.api import tiktok as tiktok_api
from reelaff.api import trends as trends_api
from reelaff.api import voices as voices_api
from reelaff.api.deps import AppContext
from reelaff.auto import process_auto_job, recover_runs
from reelaff.bgtasks import TaskRunner, recover_tasks
from reelaff.config import Settings, get_settings
from reelaff.db import init_db, make_engine
from reelaff.ledger import FEATURE, SCOPE, feature_of_path
from reelaff.models import utcnow
from reelaff.security import LoginRateLimiter, SecretBox, load_or_create_key
from reelaff.storyboard.pipeline import (
    PipelineDeps,
    RemotionCli,
    default_transcriber_factory,
    default_tts_factory,
    process_next,
    recover_interrupted,
)
from reelaff.tts.previews import VoicePreviews

log = logging.getLogger("reelaff.worker")
VIDEO_DIR = Path(__file__).resolve().parents[3] / "video"


def default_http_client() -> httpx.Client:
    """httpx dùng kho chứng chỉ của hệ điều hành (truststore).

    Trên Windows có phần mềm diệt virus/proxy kiểm tra HTTPS, chứng chỉ của nó chỉ nằm trong
    kho Windows — dùng bộ certifi mặc định sẽ lỗi CERTIFICATE_VERIFY_FAILED.
    """
    ctx = truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    return httpx.Client(timeout=30, verify=ctx)


def default_claude_factory():
    """Client Claude (SDK chính thức) dùng kho chứng chỉ của hệ điều hành (như httpx ở trên).

    SDK `anthropic` 2.x chạy trên `httpx2`, nên client HTTP truyền vào phải là `httpx2.Client`.
    """

    def make(api_key: str):
        from reelaff.ai.guard import real_ai_blocked

        if real_ai_blocked():  # test / chạy thử: không tốn tiền khoá thật
            return None
        import anthropic
        import httpx2

        ctx = truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
        return anthropic.Anthropic(
            api_key=api_key,
            http_client=httpx2.Client(verify=ctx, timeout=600),
            max_retries=2,
        )

    return make


def default_gemini_factory(settings: Settings):
    """Gemini (SDK google-genai) dùng kho chứng chỉ của hệ điều hành như các client khác."""

    def make(api_key: str):
        from reelaff.ai.guard import real_ai_blocked

        if real_ai_blocked():  # test / chạy thử: không tốn tiền khoá thật
            return None
        from google import genai
        from google.genai import types

        from reelaff.ai.llm import GeminiLLM

        ctx = truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
        client = genai.Client(
            api_key=api_key,
            http_options=types.HttpOptions(timeout=120_000, client_args={"verify": ctx}),
        )
        return GeminiLLM(client, settings.gemini_model, settings.gemini_fallback_model)

    return make


def default_splitter_factory(settings: Settings):
    """Claude chia cảnh khi tài khoản có khoá Claude; không có thì None (chia bằng luật)."""

    def make(client=None):
        if client is None:
            return None
        from reelaff.storyboard.split import ClaudeSceneSplitter

        return ClaudeSceneSplitter(client=client, model=settings.claude_model)

    return make


def default_keyword_factory(settings: Settings):
    def make(client=None):
        if client is None:
            return None
        from reelaff.stock.keywords import ClaudeKeywordSuggester

        return ClaudeKeywordSuggester(client=client, model=settings.claude_model)

    return make


def default_ideator_factory(settings: Settings):
    def make(client=None):
        if client is None:
            return None
        from reelaff.ideas.ideator import ClaudeIdeator

        return ClaudeIdeator(client=client, model=settings.claude_model)

    return make


def worker_loop(engine, deps: PipelineDeps, stop: threading.Event) -> None:
    """Một worker chạy nền cùng backend: lần lượt tạo từng cảnh / ghép video / tự động tạo video."""
    from reelaff.auto import advance_runs
    from reelaff.rebuild import advance_rebuilds

    while not stop.is_set():
        try:
            with Session(engine) as session:
                did = process_next(session, deps)
                did = bool(advance_runs(session)) or did
                did = bool(advance_rebuilds(session)) or did
        except Exception:  # noqa: BLE001 — worker không được chết vì một job lỗi
            log.exception("Lỗi worker")
            did = False
        stop.wait(0.2 if did else 1.5)


def scheduler_loop(c, stop: threading.Event, every: float = 30.0) -> None:
    """Bộ hẹn giờ đăng: mỗi 30 giây đăng các Reel đã duyệt + đã tới giờ hẹn."""
    from reelaff.api.queue import publisher_for
    from reelaff.publishing.scheduler import publish_due

    get = publisher_for(c)
    media_root = c.pipeline.media_root if c.pipeline else None
    while not stop.wait(every):
        try:
            with Session(c.engine) as session:
                publish_due(session, utcnow(), get, media_root)
            with Session(c.engine) as session:
                from reelaff.autopilot import autopilot_tick

                autopilot_tick(session, utcnow())
        except Exception:  # noqa: BLE001 — không để bộ hẹn giờ chết
            log.exception("Lỗi bộ hẹn giờ đăng")


class AiLedgerScope:
    """Gắn tên tính năng (đường dẫn API) và khoá tác vụ nền cho Sổ chi phí AI trong mỗi yêu cầu."""

    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)
        task = ""
        for k, v in scope.get("headers", []):
            if k == b"x-reelaff-task":
                task = v.decode("latin-1")[:64]
        t1 = FEATURE.set(feature_of_path(scope.get("path", "")))
        t2 = SCOPE.set(task)
        try:
            return await self.app(scope, receive, send)
        finally:
            FEATURE.reset(t1)
            SCOPE.reset(t2)


def create_app(
    settings: Settings | None = None,
    http_factory=None,
    pipeline: PipelineDeps | None = None,
    splitter_factory=None,
    run_worker: bool | None = None,
    keyword_suggester_factory=None,
    claude_factory=None,
    ideator_factory=None,
    publisher_factory=None,
    gemini_factory=None,
) -> FastAPI:
    settings = settings or get_settings()
    engine = make_engine(settings.database_url)
    key = load_or_create_key(settings.encryption_key, Path(settings.data_dir) / "encryption.key")
    pipeline = pipeline or PipelineDeps(
        media_root=Path(settings.data_dir) / "media",
        tts_factory=default_tts_factory,
        transcriber_factory=default_transcriber_factory,
        renderer=RemotionCli(VIDEO_DIR),
    )
    run_worker = settings.run_worker if run_worker is None else run_worker

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        init_db(engine)
        with Session(engine) as session:
            recover_tasks(session)
        stop = threading.Event()
        thread = None
        if run_worker:
            with Session(engine) as session:
                recover_interrupted(session)
                recover_runs(session)
            thread = threading.Thread(
                target=worker_loop, args=(engine, pipeline, stop), daemon=True, name="worker"
            )
            thread.start()
            sched = threading.Thread(
                target=scheduler_loop, args=(app.state.ctx, stop), daemon=True, name="scheduler"
            )
            sched.start()

            def _seed_music() -> None:  # 24 bản nhạc tự tạo (chỉ tạo bản còn thiếu, vài giây)
                from reelaff.music.library import seed_generated

                try:
                    with Session(engine) as session:
                        seed_generated(session, pipeline.media_root)
                except Exception:  # noqa: BLE001
                    log.exception("Không tạo được nhạc nền tự tạo")

            threading.Thread(target=_seed_music, daemon=True, name="music-seed").start()
        yield
        stop.set()
        app.state.tasks.shutdown()
        if thread:
            thread.join(timeout=5)

    app = FastAPI(title="ReelAff API", version=__version__, lifespan=lifespan)
    # Frontend gọi qua rewrite /api của Next (cùng origin). CORS chỉ để gọi trực tiếp khi dev.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.frontend_origin],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.add_middleware(AiLedgerScope)
    app.state.engine = engine
    app.state.tasks = TaskRunner(app, engine)
    app.state.ctx = AppContext(
        settings=settings,
        engine=engine,
        box=SecretBox(key),
        limiter=LoginRateLimiter(),
        http_factory=http_factory or default_http_client,
        claude_factory=claude_factory or default_claude_factory(),
        gemini_factory=gemini_factory or default_gemini_factory(settings),
        ideator_factory=ideator_factory or default_ideator_factory(settings),
        splitter_factory=splitter_factory or default_splitter_factory(settings),
        pipeline=pipeline,
        keyword_suggester_factory=keyword_suggester_factory or default_keyword_factory(settings),
        publisher_factory=publisher_factory,
    )

    ctx_ref = app.state.ctx
    # Nghe thử giọng chạy nền khi có luồng nền (test: đọc ngay, không mở luồng)
    ctx_ref.voice_previews = VoicePreviews(pipeline, background=run_worker)
    if True:  # job "auto" dùng AppContext của app này (khoá AI, nhà cung cấp)
        pipeline.auto_handler = lambda session, payload: process_auto_job(session, payload, ctx_ref)

    @app.get("/health")
    def health() -> dict:
        return {"status": "ok", "version": __version__}

    for module in (
        auth,
        integrations,
        brand,
        catalog,
        shopee,
        content,
        ideas,
        reports,
        storyboard,
        stock,
        queue,
        characters,
        auto,
        editor,
        writer,
        references,
        tasks,
        autopilot_api,
        editor_pro,
        ai_usage,
        assets,
        mcp_api,
        studio_api,
        trends_api,
        images_api,
        tiktok_api,
        research_api,
        brief_api,
        voices_api,
        music_api,
        stories_api,
    ):
        app.include_router(module.router)
    return app


app = create_app()
