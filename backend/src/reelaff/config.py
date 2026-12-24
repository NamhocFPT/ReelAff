"""Cấu hình đọc từ biến môi trường / file .env (không bao giờ commit .env)."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"), env_file_encoding="utf-8", extra="ignore"
    )

    database_url: str = "sqlite:///./reelaff.db"
    timezone: str = "Asia/Ho_Chi_Minh"

    # Tài khoản & bảo mật
    # Khoá Fernet mã hoá khoá API trong DB.
    # Để trống -> tự tạo file data/encryption.key (gitignored).
    encryption_key: str | None = None
    data_dir: str = "./data"
    session_days: int = 30
    cookie_secure: bool = False  # bật True khi chạy sau HTTPS
    allow_registration: bool = True
    frontend_origin: str = "http://localhost:3000"

    # Claude API
    anthropic_api_key: str | None = None
    claude_model: str = "claude-opus-5-5"

    # Gemini (Google AI Studio) — gói miễn phí dùng được. Model Flash nhanh, dự phòng Flash-Lite
    gemini_api_key: str | None = None
    gemini_model: str = "gemini-3.8-flash"
    gemini_fallback_model: str = "gemini-3.5-flash-lite"

    # Facebook Fanpage (Graph API) — chỉ dùng khi tài khoản chưa nhập trong Cài đặt (dev)
    fb_page_id: str | None = None
    fb_page_token: str | None = None
    fb_graph_version: str = "v21.0"

    # Shopee Affiliate Open API — chỉ dùng khi tài khoản chưa nhập trong Cài đặt (dev)
    shopee_app_id: str | None = None
    shopee_secret: str | None = None

    # Quy tắc đăng: tối đa 2–3 Reels/ngày
    max_reels_per_day: int = 2

    # VieNeu: chỉ giọng preset
    default_voice: str = "Thùy Dung"

    # Worker chạy nền cùng backend (tạo từng cảnh, ghép video). Tắt khi test.
    run_worker: bool = True


@lru_cache
def get_settings() -> Settings:
    return Settings()
