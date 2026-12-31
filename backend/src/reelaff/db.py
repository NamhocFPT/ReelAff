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
    relax_not_null(engine)
    backfill_owners(engine)
    merge_story_voices(engine)
    reprice_ledger(engine)


def reprice_ledger(engine) -> None:
    """Chi phí AI là ước tính: tính lại theo bảng giá hiện hành mỗi lần khởi động (từ token)."""
    from sqlmodel import Session

    from reelaff.ledger import reprice

    with Session(engine) as s:
        reprice(s)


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


# Cột trước đây NOT NULL, nay cho phép NULL (video / ý tưởng không cần sản phẩm)
RELAXED: dict[str, tuple[str, ...]] = {"video": ("product_id",), "idea": ("product_id",)}


def rebuild_table(conn, table) -> None:
    """Dựng lại một bảng SQLite theo model, giữ dữ liệu (quy trình 12 bước của SQLite).

    Tạo bảng mới tên tạm -> chép dữ liệu -> xoá bảng cũ -> đổi tên bảng mới. KHÔNG đổi tên bảng
    cũ, để khoá ngoại của bảng khác (vd. scene.video_id -> video) vẫn trỏ đúng tên "video".
    """
    import re

    from sqlalchemy.schema import CreateTable

    name = table.name
    tmp = f"_new_{name}"
    existing = {row[1] for row in conn.exec_driver_sql(f'PRAGMA table_info("{name}")')}
    conn.exec_driver_sql(f'DROP TABLE IF EXISTS "{tmp}"')
    ddl = str(CreateTable(table).compile(dialect=conn.dialect))
    ddl = re.sub(
        r"CREATE TABLE\s+\"?" + re.escape(name) + r"\"?", f'CREATE TABLE "{tmp}"', ddl, count=1
    )
    conn.exec_driver_sql(ddl)
    cols = ", ".join(f'"{c.name}"' for c in table.columns if c.name in existing)
    conn.exec_driver_sql(f'INSERT INTO "{tmp}" ({cols}) SELECT {cols} FROM "{name}"')
    conn.exec_driver_sql(f'DROP TABLE "{name}"')
    conn.exec_driver_sql(f'ALTER TABLE "{tmp}" RENAME TO "{name}"')
    for idx in table.indexes:
        conn.exec_driver_sql(f'DROP INDEX IF EXISTS "{idx.name}"')
        idx.create(conn)


def relax_not_null(engine) -> list[str]:
    """SQLite không đổi được NOT NULL -> NULL tại chỗ: dựng lại bảng, giữ nguyên dữ liệu.

    Chỉ chạy cho các cột trong RELAXED khi bảng cũ còn NOT NULL. Cũng sửa bảng có khoá ngoại
    lỡ trỏ tới bảng tạm "_old_*" (do bản migration đầu đổi tên bảng cũ).
    """
    if engine.dialect.name != "sqlite":
        return []
    rebuilt: list[str] = []
    with engine.begin() as conn:
        conn.exec_driver_sql("PRAGMA foreign_keys=OFF")
        broken = {
            row[0]
            for row in conn.exec_driver_sql(
                "SELECT name FROM sqlite_master WHERE type='table' AND sql LIKE '%\"_old_%'"
                " OR (type='table' AND sql LIKE '%REFERENCES _old_%')"
            )
        }
        for table in SQLModel.metadata.sorted_tables:
            info = list(conn.exec_driver_sql(f'PRAGMA table_info("{table.name}")'))
            if not info:
                continue
            strict = {row[1] for row in info if row[3] and not row[5]}  # notnull, không phải pk
            wanted = RELAXED.get(table.name, ())
            needs = any(c.nullable and c.name in strict and c.name in wanted for c in table.columns)
            if needs or table.name in broken:
                rebuild_table(conn, table)
                rebuilt.append(table.name)
        conn.exec_driver_sql("PRAGMA foreign_keys=ON")
    return rebuilt


def backfill_owners(engine) -> None:
    """Video / ý tưởng cũ chỉ có product_id: điền user_id theo chủ sản phẩm."""
    with engine.begin() as conn:
        for t in ("video", "idea"):
            conn.exec_driver_sql(
                f"UPDATE {t} SET user_id = (SELECT user_id FROM product "
                f"WHERE product.id = {t}.product_id) "
                "WHERE user_id IS NULL AND product_id IS NOT NULL"
            )


def merge_story_voices(engine) -> int:
    """Truyện cũ (Series.kind = story) gộp vào Chuỗi: giọng từng nhân vật chép sang
    Series.voices_json (chỗ chuỗi theo chủ đề dùng). Chỉ điền khi còn trống, chạy lại không đổi gì.
    Trả về số chuỗi đã điền."""
    import json

    from reelaff.story import cast_voice_map

    done = 0
    with engine.begin() as conn:
        rows = conn.exec_driver_sql(
            "SELECT id, story_json FROM series "
            "WHERE kind = 'story' AND (voices_json IS NULL OR voices_json IN ('', '{}'))"
        ).fetchall()
        for sid, raw in rows:
            try:
                data = json.loads(raw or "{}")
            except (TypeError, ValueError):
                continue
            voices = cast_voice_map(data if isinstance(data, dict) else {})
            if voices:
                conn.exec_driver_sql(
                    "UPDATE series SET voices_json = ? WHERE id = ?",
                    (json.dumps(voices, ensure_ascii=False), sid),
                )
                done += 1
    return done


def session_iter(engine) -> Iterator[Session]:
    with Session(engine) as session:
        yield session
