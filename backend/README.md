# ReelAff backend

FastAPI + SQLModel (SQLite, sẵn sàng chuyển Postgres). Xem `../CLAUDE.md` để biết lệnh và quy tắc.

```powershell
uv sync                      # cài deps + dev tools
uv run uvicorn reelaff.main:app --reload --port 8000
uv run pytest
uv run ruff check .
```

Cài thêm phần nặng khi cần chạy thật: `uv sync --extra tts --extra subtitles`.
