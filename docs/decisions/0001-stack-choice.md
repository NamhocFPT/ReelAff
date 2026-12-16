# ADR 0001 — Lựa chọn stack

- **Ngày:** 2026-12-16
- **Trạng thái:** Chấp nhận

## Bối cảnh

Công cụ chạy trên máy Windows cá nhân, 1 người dùng, cần: gọi Claude API, TTS tiếng Việt (VieNeu, Python),
nhận dạng giọng nói lấy mốc từ (faster-whisper, Python), dựng video lập trình được, dashboard quản trị.

## Quyết định

| Phần | Chọn | Lý do |
|------|------|-------|
| Backend | Python 3.11+ / FastAPI / SQLModel | VieNeu & faster-whisper là Python; FastAPI nhẹ, có OpenAPI |
| DB | SQLite (qua SQLAlchemy) | Không cần máy chủ; đổi Postgres bằng `DATABASE_URL` |
| Quản lý gói Py | uv | Nhanh, lockfile, extras cho phần nặng |
| Hàng đợi | Bảng `job` trong DB, 1 worker | Đủ cho 2–3 video/ngày; không cần Redis/Celery |
| Frontend | Next.js + TypeScript + Tailwind | Hệ sinh thái lớn, dễ làm dashboard |
| Biểu đồ | Recharts | Đơn giản, React-native |
| Video | Remotion | Video = React component, props JSON, render CLI 1080×1920 |
| TTS | VieNeu-TTS v3 Turbo (giọng preset) | Tiếng Việt tự nhiên, chạy cục bộ; cấm F5-TTS VI (CC-BY-NC) |
| Phụ đề | faster-whisper | Word timestamps, chạy CPU int8 |
| LLM | Claude API (`anthropic` SDK, `claude-opus-5-5`) | Structured output cho kịch bản |
| Test | pytest, Vitest + Testing Library | Nhanh, chạy offline nhờ mock |

## Hệ quả

- 2 runtime (Python + Node) trên máy: README hướng dẫn cài cả hai.
- Remotion render cần Chrome Headless Shell (tự tải lần đầu).
- Phần nặng (vieneu, faster-whisper) là extras, không làm chậm test.
