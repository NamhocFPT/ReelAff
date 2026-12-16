"""FastAPI app. Chạy: uv run uvicorn reelaff.main:app --reload --port 8000"""

import ssl
from contextlib import asynccontextmanager
from pathlib import Path

import httpx
import truststore
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from reelaff import __version__
from reelaff.api import auth, content, integrations, reports, shopee
from reelaff.api.deps import AppContext
from reelaff.config import Settings, get_settings
from reelaff.db import init_db, make_engine
from reelaff.security import LoginRateLimiter, SecretBox, load_or_create_key


def default_http_client() -> httpx.Client:
    """httpx dùng kho chứng chỉ của hệ điều hành (truststore).

    Trên Windows có phần mềm diệt virus/proxy kiểm tra HTTPS, chứng chỉ của nó chỉ nằm trong
    kho Windows — dùng bộ certifi mặc định sẽ lỗi CERTIFICATE_VERIFY_FAILED.
    """
    ctx = truststore.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
    return httpx.Client(timeout=30, verify=ctx)


def create_app(settings: Settings | None = None, http_factory=None) -> FastAPI:
    settings = settings or get_settings()
    engine = make_engine(settings.database_url)
    key = load_or_create_key(settings.encryption_key, Path(settings.data_dir) / "encryption.key")

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        init_db(engine)
        yield

    app = FastAPI(title="ReelAff API", version=__version__, lifespan=lifespan)
    # Frontend gọi qua rewrite /api của Next (cùng origin). CORS chỉ để gọi trực tiếp khi dev.
    app.add_middleware(
        CORSMiddleware,
        allow_origins=[settings.frontend_origin],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.state.engine = engine
    app.state.ctx = AppContext(
        settings=settings,
        engine=engine,
        box=SecretBox(key),
        limiter=LoginRateLimiter(),
        http_factory=http_factory or default_http_client,
    )

    @app.get("/health")
    def health() -> dict:
        return {"status": "ok", "version": __version__}

    for module in (auth, integrations, shopee, content, reports):
        app.include_router(module.router)
    return app


app = create_app()
