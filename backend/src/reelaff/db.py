"""Kết nối DB. SQLite mặc định; đổi DATABASE_URL sang Postgres khi cần."""

from collections.abc import Iterator

from sqlalchemy.pool import StaticPool
from sqlmodel import Session, SQLModel, create_engine

from reelaff import models  # noqa: F401  (đăng ký bảng)


def make_engine(url: str):
    kwargs: dict = {}
    if url.startswith("sqlite"):
        kwargs["connect_args"] = {"check_same_thread": False}
        if url in ("sqlite://", "sqlite:///:memory:"):
            kwargs["poolclass"] = StaticPool
    return create_engine(url, **kwargs)


def init_db(engine) -> None:
    SQLModel.metadata.create_all(engine)


def session_iter(engine) -> Iterator[Session]:
    with Session(engine) as session:
        yield session
