"""Cấu hình đọc từ biến môi trường / file .env (không bao giờ commit .env)."""

from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(".env", "../.env"), env_file_encoding="utf-8", extra="ignore"
    )

    database_url: str = "sqlite:///./reelaff.db"
    timezone: str = "Asia/Ho_Chi_Minh"

    # Claude API
    anthropic_api_key: str | None = None
    claude_model: str = "claude-opus-5-5"

    # Facebook Fanpage (Graph API)
    fb_page_id: str | None = None
    fb_page_token: str | None = None
    fb_graph_version: str = "v21.0"

    # Shopee Affiliate Open API
    shopee_app_id: str | None = None
    shopee_secret: str | None = None

    # Quy tắc đăng: tối đa 2–3 Reels/ngày
    max_reels_per_day: int = 2

    # VieNeu: chỉ giọng preset
    default_voice: str = "Thùy Dung"


@lru_cache
def get_settings() -> Settings:
    return Settings()
