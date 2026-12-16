"""FastAPI app. Chạy: uv run uvicorn reelaff.main:app --reload --port 8000"""

from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlmodel import Session, select

from reelaff import __version__
from reelaff.config import Settings, get_settings
from reelaff.db import init_db, make_engine, session_iter
from reelaff.models import Product, Video, VideoStatus
from reelaff.products.shopee import MockProductSource
from reelaff.reports.service import video_status_counts
from reelaff.tts.engine import PRESET_VOICES


class ReviewDecision(BaseModel):
    note: str | None = None


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    engine = make_engine(settings.database_url)

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        init_db(engine)
        yield

    app = FastAPI(title="ReelAff API", version=__version__, lifespan=lifespan)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=["http://localhost:3000"],
        allow_methods=["*"],
        allow_headers=["*"],
    )
    app.state.engine = engine

    def get_session():
        yield from session_iter(engine)

    @app.get("/health")
    def health() -> dict:
        return {"status": "ok", "version": __version__}

    @app.get("/api/voices")
    def voices() -> list[str]:
        return list(PRESET_VOICES)

    @app.get("/api/products/search")
    def search_products(q: str = "", limit: int = 10):
        # TODO(phase 3): dùng ShopeeOpenApiClient khi có SHOPEE_APP_ID/SECRET.
        return MockProductSource().search(q, limit)

    @app.get("/api/products")
    def list_products(session: Session = Depends(get_session)) -> list[Product]:
        return list(session.exec(select(Product)).all())

    @app.get("/api/videos")
    def list_videos(
        status: VideoStatus | None = None, session: Session = Depends(get_session)
    ) -> list[Video]:
        stmt = select(Video)
        if status:
            stmt = stmt.where(Video.status == status)
        return list(session.exec(stmt.order_by(Video.id)).all())

    def _review(video_id: int, session: Session, new_status: VideoStatus, note: str | None):
        video = session.get(Video, video_id)
        if video is None:
            raise HTTPException(404, "Không tìm thấy video")
        if video.status != VideoStatus.PENDING_REVIEW:
            raise HTTPException(409, f"Video đang ở trạng thái {video.status}, không thể duyệt")
        video.status = new_status
        video.review_note = note
        session.add(video)
        session.commit()
        session.refresh(video)
        return video

    @app.post("/api/videos/{video_id}/approve")
    def approve(video_id: int, body: ReviewDecision, session: Session = Depends(get_session)):
        return _review(video_id, session, VideoStatus.APPROVED, body.note)

    @app.post("/api/videos/{video_id}/reject")
    def reject(video_id: int, body: ReviewDecision, session: Session = Depends(get_session)):
        return _review(video_id, session, VideoStatus.REJECTED, body.note)

    @app.get("/api/reports/status")
    def report_status(session: Session = Depends(get_session)) -> dict[str, int]:
        return video_status_counts(session)

    return app


app = create_app()
