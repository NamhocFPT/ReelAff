# Cài đặt ReelAff trên Windows

Hướng dẫn từ máy trống tới video đầu tiên. Mọi lệnh chạy trong **PowerShell**, tính từ thư mục gốc `ReelAff`.

## 1. Phần mềm cần có

| Phần mềm | Bản | Ghi chú |
|---|---|---|
| Git | bất kỳ | https://git-scm.com |
| Python | 3.11 trở lên | https://www.python.org — tick "Add python to PATH" |
| uv | mới nhất | quản lý gói Python: `python -m pip install --user uv` |
| Node.js | 20.9+ (khuyên 22 LTS) | https://nodejs.org — có sẵn npm |
| ffmpeg | tuỳ chọn | cắt nhạc nền, cắt đoạn giọng, phân tích video mẫu tải lên. Thiếu thì các việc đó bỏ qua. Cài: `winget install Gyan.FFmpeg`, rồi mở lại PowerShell |

Nếu lệnh `uv` không nhận, dùng `python -m uv` thay cho `uv` ở mọi lệnh bên dưới.
Remotion tự tải Chrome Headless Shell ở lần dựng đầu (không cần cài Chrome riêng để dựng).

Kiểm tra:

```powershell
git --version; python --version; uv --version; node --version; npm --version; ffmpeg -version
```

## 2. Lấy mã nguồn và tạo `.env`

```powershell
git clone https://github.com/NamhocFPT/ReelAff.git
cd ReelAff
Copy-Item .env.example .env
```

`.env` chỉ chứa cấu hình máy, **không chứa khoá API**:

- `ENCRYPTION_KEY`: để trống thì backend tự tạo `backend/data/encryption.key` (nhớ sao lưu: mất khoá là mất các khoá API đã lưu).
  Muốn tự tạo: `cd backend; uv run python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"`.
- `ALLOW_REGISTRATION`: để `true` lúc đầu, đặt `false` sau khi đã tạo tài khoản.
- Các dòng khoá (Claude, Facebook, Shopee) **để trống**. Khoá nhập ở trang Cài đặt (bước 7), được mã hoá theo tài khoản.
  Các biến đó chỉ là phương án dự phòng lúc phát triển.

Không commit `.env`.

## 3. Backend (API, cổng 8000)

```powershell
cd backend
uv sync --system-certs
uv run pytest -q
```

`--system-certs` dùng kho chứng chỉ Windows (cần khi antivirus / proxy kiểm tra SSL).

### Giọng đọc miễn phí (VieNeu-TTS) và phụ đề (faster-whisper)

Hai phần nặng, cài riêng khi cần dựng video thật:

```powershell
uv sync --extra tts --extra subtitles --system-certs
uv run python scripts/voice_samples.py
```

- `tts` cài VieNeu-TTS v3 Turbo: mô hình giọng miễn phí, chạy trên máy, chỉ dùng **10 giọng preset** (không nhân bản giọng).
  Mô hình tải về ở lần đọc đầu. `voice_samples.py` tạo file nghe thử vào `backend/samples/voices/`.
- `subtitles` cài faster-whisper (tuỳ chọn): khớp phụ đề theo từng từ. Không cài thì phụ đề chia thời gian theo độ dài chữ.
- Chỉ cần phụ đề hoặc chỉ cần giọng thì bỏ `--extra` còn lại.

## 4. Giao diện (Next.js, cổng 3000)

```powershell
cd frontend
npm install
npm test
```

Giao diện chuyển `/api/*` sang backend `http://127.0.0.1:8000`. Backend ở địa chỉ khác thì tạo `frontend/.env.local`
với `BACKEND_URL=http://địa-chỉ:cổng`.

## 5. Video (Remotion)

```powershell
cd video
npm install
npm test
```

Backend gọi Remotion trong `video/node_modules` để dựng; thiếu bước này thì nút Dựng báo "Không tìm thấy Remotion".

## 6. Chạy ba máy chủ

Mỗi lệnh một cửa sổ PowerShell, để chạy liên tục:

```powershell
cd backend; uv run uvicorn reelaff.main:app --reload --port 8000
```

```powershell
cd frontend; npm run dev
```

```powershell
cd video; npm run studio -- --port 3001
```

| Máy chủ | Địa chỉ | Bắt buộc? |
|---|---|---|
| API (FastAPI) | http://localhost:8000/docs | có |
| Giao diện (Next.js) | http://localhost:3000 | có |
| Remotion Studio | http://localhost:3001 | không — chỉ để xem / chỉnh mẫu video. Studio mặc định dùng cổng 3000, trùng giao diện, nên phải ghi `--port 3001` |

## 7. Lần chạy đầu

1. Mở http://localhost:3000 → **Đăng ký** tài khoản đầu tiên.
2. Trang **Cài đặt → Kết nối**, nhập khoá ở đây (không ghi vào file):
   - **Gemini** (Google AI Studio, có gói miễn phí) hoặc **Claude**: để AI viết ý tưởng và kịch bản. Chưa có khoá thì app dùng mẫu có sẵn.
   - **Shopee Affiliate**: App ID + Secret (Shopee Open API).
   - **Fanpage**: Page ID + Page access token (Graph API).
   Bấm **Kiểm tra & lưu** ở từng mục.
3. **Cài đặt → Kênh & thương hiệu**: hồ sơ kênh, linh vật, câu mở.
4. Đặt `ALLOW_REGISTRATION=false` trong `.env` nếu chỉ một người dùng, rồi khởi động lại backend.
5. Tạo video: menu **Review sản phẩm** (cần một sản phẩm có ảnh thật) hoặc **Video lẻ** → chọn cách làm → **Tiếp tục**.
   Bản tự động có ước tính chi phí AI trước khi bấm chạy; video nào cũng dừng ở **Chờ duyệt**, không tự đăng.

## Kiểm tra sau khi sửa mã

```powershell
cd backend; uv run ruff format src tests; uv run ruff check src tests; uv run pytest -q
```

```powershell
cd frontend; npm run typecheck; npm run lint; npm test
```

```powershell
cd video; npm run typecheck; npm test
```

## Chống lạc chủ đề

Lần chạy, kịch bản và bản xem trước luôn đi kèm nguồn của nó:

| Chỗ | Cách giữ đúng chủ đề |
|---|---|
| Ô Tiến trình (Tự động) | chỉ hiện lần chạy của đúng mẫu / ý tưởng / sản phẩm / chủ đề đang chọn; chưa có thì ghi "Chưa chạy mẫu này". Các lần khác ở danh sách bên dưới, ghi rõ chủ đề |
| Cổng quy chế | so từ chính của kịch bản với chủ đề và nguồn (lời video mẫu, mô tả sản phẩm), giữ nguyên dấu. Gần như không có từ chung → **Cần sửa · Đúng chủ đề**, kèm lý do |
| Video lẻ (nháp) | kịch bản nhớ chủ đề nó được viết cho; đổi chủ đề thì báo, chọn giữ hoặc xoá |
| Xem trước (Tự động · chủ đề) | bản xem trước chạy nền ghi chủ đề lúc bấm; khác chủ đề đang nhập thì báo |
| Phiếu sản xuất | đổi nguồn thì xoá mẫu / ý tưởng của nguồn cũ |
