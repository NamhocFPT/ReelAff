# Kiến trúc

## Tổng quan

```
┌──────────────┐  HTTP (JSON)  ┌───────────────────────────┐
│ frontend     │ ────────────▶ │ backend (FastAPI)         │
│ Next.js      │               │  ├─ products  (Shopee)    │
│ dashboard    │ ◀──────────── │  ├─ ideas     (Claude)    │
└──────────────┘               │  ├─ tts       (VieNeu)    │
                               │  ├─ subtitles (whisper)   │
                               │  ├─ jobs      (queue/DB)  │──▶ SQLite reelaff.db
                               │  ├─ publishing(Graph API) │
                               │  └─ reports   (Sub ID)    │
                               └─────────────┬─────────────┘
                                             │ gọi CLI: npx remotion render --props=...
                                             ▼
                               ┌───────────────────────────┐
                               │ video (Remotion)          │ ──▶ renders/*.mp4 (gitignored)
                               └───────────────────────────┘
```

## Nguyên tắc

1. **Chạy cục bộ**: mọi thứ trên 1 máy Windows; không cần Docker/máy chủ.
2. **Ranh giới bằng Protocol**: mỗi dịch vụ ngoài (`ProductSource`, `ScriptGenerator`, `TTSEngine`,
   `Transcriber`, `ReelPublisher`) có interface + bản mock → test nhanh, không cần mạng/GPU.
3. **Luật nghiệp vụ là hàm thuần** (`publishing/rules.py`) → test bao phủ 100% các quy tắc cứng.
4. **Trạng thái video** là máy trạng thái:
   `draft → rendering → pending_review → approved → scheduled → published`
   (nhánh: `rejected`, `failed`). Chỉ `approved`/`scheduled` được đăng.
5. **Frontend chỉ đọc dữ liệu qua `src/lib/api.ts`**; khi `NEXT_PUBLIC_USE_SAMPLE_DATA` khác `"0"` thì dùng dữ liệu mẫu.

## Luồng job (phase 1–3)

| Job | Input | Output | Module |
|-----|-------|--------|--------|
| `script` | product_id | Idea | ideas/claude.py |
| `tts` | idea_id, voice | voice.wav | tts/engine.py |
| `subtitles` | voice.wav | words.json | subtitles/whisper.py |
| `render` | video_id | reel.mp4 → `pending_review` | gọi Remotion CLI |
| `publish` | video_id (approved) | fb_video_id + comment | publishing/service.py |

Worker: 1 tiến trình lấy job tuần tự (`JobQueue.claim_next`), retry tối đa `max_attempts`.

## Dữ liệu

`Product`, `Idea`, `Video`, `Job` (xem `backend/src/reelaff/models.py`). Chuyển sang Postgres: đổi `DATABASE_URL`,
thêm Alembic khi schema ổn định (phase 3).

## Bảo mật

- Khoá API trong `.env` (gitignored), chỉ backend đọc. Frontend không bao giờ giữ token.
- CORS chỉ mở cho `http://localhost:3000`.
