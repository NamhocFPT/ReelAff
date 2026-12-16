# ReelAff

Công cụ chạy trên máy cá nhân giúp Fanpage **Shopee Affiliate** sản xuất Reels review sản phẩm:
lên ý tưởng bằng Claude → giọng đọc tiếng Việt (VieNeu-TTS) → phụ đề karaoke (faster-whisper)
→ dựng video 9:16 (Remotion) → **duyệt tay** → đăng Fanpage (Graph API, link ở bình luận đầu) → báo cáo Sub ID.

> Làm việc với AI? Đọc **[CLAUDE.md](./CLAUDE.md)** trước tiên.

## Cấu trúc

```
backend/   FastAPI + SQLModel (Python)       — API, pipeline, luật đăng
frontend/  Next.js + Tailwind (TypeScript)    — dashboard quản trị
video/     Remotion (TypeScript)              — template video 1080×1920
docs/      bối cảnh, kiến trúc, lộ trình, nhật ký phiên, ADR
```

## Cài đặt trên Windows

### 1. Phần mềm cần có

- **Git** — https://git-scm.com
- **Python 3.11+** — https://www.python.org (tick "Add python to PATH")
- **Node.js 20.9+ (khuyên dùng 22 LTS)** — https://nodejs.org
- **uv** (quản lý gói Python):

```powershell
python -m pip install --user uv
```

(Nếu lệnh `uv` không nhận, dùng `python -m uv` thay cho `uv` ở mọi lệnh bên dưới.)

### 2. Lấy mã nguồn & cấu hình

```powershell
git clone https://github.com/NamhocFPT/ReelAff.git
cd ReelAff
Copy-Item .env.example .env
```

Mở `.env`: đặt `ENCRYPTION_KEY` (lệnh tạo khoá có trong file). Khoá Facebook / Shopee **không** cần điền ở đây —
nhập trong giao diện (Cài đặt) sau khi tạo tài khoản.

### 3. Backend

```powershell
cd backend
uv sync --system-certs
uv run pytest
uv run uvicorn reelaff.main:app --reload --port 8000
```

Mở http://localhost:8000/docs để xem API.
`--system-certs` dùng kho chứng chỉ Windows (cần trên máy có antivirus/proxy kiểm tra SSL).

Phần nặng (giọng đọc, phụ đề) cài riêng khi cần:

```powershell
uv sync --extra tts --extra subtitles --system-certs
uv run python scripts/voice_samples.py   # tạo file nghe thử 10 giọng vào backend/samples/voices/
```

### 4. Frontend

```powershell
cd frontend
npm install
npm test
npm run dev
```

Mở http://localhost:3000 → **Đăng ký** tài khoản đầu tiên → trang Cài đặt mở ra để gắn Shopee Affiliate
(App ID + Secret) và Fanpage (Page ID + Page access token), bấm **Lưu & kiểm tra**.
Dùng một mình thì sau khi tạo tài khoản đặt `ALLOW_REGISTRATION=false` trong `.env` để chặn đăng ký mới.

### 5. Video (Remotion)

```powershell
cd video
npm install
npm test
npm run studio      # xem trước template ReviewNhanh
npm run render      # xuất video mẫu ra video/out/
```

Lần render đầu Remotion tự tải Chrome Headless Shell.

## Quy tắc quan trọng

Chỉ đăng Fanpage qua Graph API · tối đa 2–3 Reels/ngày · link aff ở bình luận đầu · người duyệt trước khi đăng ·
chỉ Shopee Open API (không scrape) · chỉ giọng preset VieNeu (không clone giọng) · không F5-TTS tiếng Việt ·
không commit bí mật. Chi tiết trong [CLAUDE.md](./CLAUDE.md).
