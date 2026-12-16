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
    add_missing_columns(engine)


def add_missing_columns(engine) -> list[str]:
    """Migration tối giản cho SQLite (chưa có Alembic): thêm cột mới cho bảng đã tồn tại.

    Chỉ THÊM cột cho phép NULL; không xoá/đổi cột. Trả về danh sách cột đã thêm.
    """
    if engine.dialect.name != "sqlite":
        return []
    added: list[str] = []
    with engine.begin() as conn:
        for table in SQLModel.metadata.sorted_tables:
            existing = {
                row[1] for row in conn.exec_driver_sql(f'PRAGMA table_info("{table.name}")')
            }
            if not existing:  # bảng chưa có -> create_all sẽ tạo đủ cột
                continue
            for col in table.columns:
                if col.name in existing or not col.nullable:
                    continue
                coltype = col.type.compile(dialect=engine.dialect)
                conn.exec_driver_sql(
                    f'ALTER TABLE "{table.name}" ADD COLUMN "{col.name}" {coltype}'
                )
                added.append(f"{table.name}.{col.name}")
    return added


def session_iter(engine) -> Iterator[Session]:
    with Session(engine) as session:
        yield session
