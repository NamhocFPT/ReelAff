"""Bảng dữ liệu (SQLModel). Giữ kiểu dữ liệu tương thích Postgres."""

from datetime import UTC, datetime
from enum import StrEnum

from sqlmodel import Field, SQLModel


def utcnow() -> datetime:
    return datetime.now(UTC)


class VideoStatus(StrEnum):
    DRAFT = "draft"
    RENDERING = "rendering"
    PENDING_REVIEW = "pending_review"
    APPROVED = "approved"
    REJECTED = "rejected"
    SCHEDULED = "scheduled"
    PUBLISHED = "published"
    FAILED = "failed"


class JobStatus(StrEnum):
    QUEUED = "queued"
    RUNNING = "running"
    DONE = "done"
    FAILED = "failed"


class Product(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    shopee_item_id: str = Field(index=True)
    name: str
    price: int  # VND
    commission_rate: float = 0.0
    image_url: str | None = None
    aff_link: str | None = None
    sub_id: str | None = Field(default=None, index=True)
    created_at: datetime = Field(default_factory=utcnow)


class Idea(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    product_id: int = Field(foreign_key="product.id", index=True)
    hook: str
    angle: str
    script_json: str  # JSON: list[str] các câu thoại
    caption: str = ""
    created_at: datetime = Field(default_factory=utcnow)


class Video(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    product_id: int = Field(foreign_key="product.id", index=True)
    idea_id: int | None = Field(default=None, foreign_key="idea.id")
    title: str
    caption: str = ""
    voice: str | None = None
    audio_path: str | None = None
    subtitle_path: str | None = None
    render_path: str | None = None
    status: VideoStatus = Field(default=VideoStatus.DRAFT, index=True)
    review_note: str | None = None
    scheduled_at: datetime | None = None
    published_at: datetime | None = None
    fb_video_id: str | None = None
    created_at: datetime = Field(default_factory=utcnow)


class Job(SQLModel, table=True):
    id: int | None = Field(default=None, primary_key=True)
    kind: str = Field(index=True)
    payload_json: str = "{}"
    status: JobStatus = Field(default=JobStatus.QUEUED, index=True)
    attempts: int = 0
    max_attempts: int = 3
    error: str | None = None
    created_at: datetime = Field(default_factory=utcnow)
    updated_at: datetime = Field(default_factory=utcnow)
