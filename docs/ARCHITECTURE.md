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
5. **Frontend chỉ đọc dữ liệu qua `src/lib/api.ts`**, gọi `/api/*` cùng origin; Next chuyển tiếp sang backend
   (`BACKEND_URL`, mặc định `http://127.0.0.1:8000`). Không có dữ liệu mẫu trong code chạy thật; dữ liệu giả chỉ nằm trong test.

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

`User`, `AuthSession`, `Integration`, `Product`, `Idea`, `Video`, `Job`, `Conversion` (xem `backend/src/reelaff/models.py`).
Sản phẩm, kết nối và báo cáo thuộc từng tài khoản (`user_id`); video/ý tưởng thuộc tài khoản qua sản phẩm.
Chuyển sang Postgres: đổi `DATABASE_URL`,
thêm Alembic khi schema ổn định (phase 3).

## Bảo mật

- Mật khẩu băm bằng scrypt (salt riêng). Phiên = token ngẫu nhiên trong cookie httpOnly SameSite=Lax; DB chỉ lưu SHA-256 của token
  → đăng xuất / đổi mật khẩu thu hồi phiên ngay. Đăng nhập sai 5 lần / 15 phút bị chặn tạm.
- Khoá API của Facebook/Shopee nhập trong Cài đặt, mã hoá bằng Fernet (`ENCRYPTION_KEY`, hoặc file `backend/data/encryption.key`
  tự tạo, gitignored). API chỉ trả giá trị đã che (••••1234), không bao giờ trả secret về giao diện.
- `.env` chỉ còn là phương án dự phòng khi dev. Frontend không giữ token.
- `src/proxy.ts` chặn trang khi chưa có cookie; backend mới là nơi xác thực (401 → về /login).
- CORS chỉ mở cho `FRONTEND_ORIGIN` (mặc định `http://localhost:3000`).
