"""Kết nối DB. SQLite mặc định; đổi DATABASE_URL sang Postgres khi cần."""

from collections.abc import Iterator
from enum import Enum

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


def _default_literal(col) -> str | None:
    """Giá trị mặc định dạng SQL cho cột NOT NULL (chỉ str/int/float/bool cố định)."""
    default = getattr(col.default, "arg", None)
    if default is None or callable(default):
        return None
    if isinstance(default, Enum):  # SQLAlchemy lưu Enum theo TÊN (vd. "CLASSIC")
        return "'" + default.name.replace("'", "''") + "'"
    if isinstance(default, bool):
        return "1" if default else "0"
    if isinstance(default, int | float):
        return repr(default)
    if isinstance(default, str):
        return "'" + default.replace("'", "''") + "'"
    return None


def add_missing_columns(engine) -> list[str]:
    """Migration tối giản cho SQLite (chưa có Alembic): thêm cột mới cho bảng đã tồn tại.

    Chỉ THÊM cột (cho phép NULL, hoặc NOT NULL có mặc định cố định); không xoá/đổi cột.
    Trả về danh sách cột đã thêm.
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
                if col.name in existing:
                    continue
                coltype = col.type.compile(dialect=engine.dialect)
                ddl = f'ALTER TABLE "{table.name}" ADD COLUMN "{col.name}" {coltype}'
                if not col.nullable:
                    literal = _default_literal(col)
                    if literal is None:  # NOT NULL không có giá trị mặc định cố định -> bỏ qua
                        continue
                    ddl += f" NOT NULL DEFAULT {literal}"
                conn.exec_driver_sql(ddl)
                added.append(f"{table.name}.{col.name}")
    return added


def session_iter(engine) -> Iterator[Session]:
    with Session(engine) as session:
        yield session
