# ReelAff

Công cụ chạy trên máy cá nhân giúp Fanpage **Shopee Affiliate** sản xuất Reels: lên ý tưởng và kịch bản bằng AI
→ giọng đọc tiếng Việt (VieNeu-TTS, giọng có sẵn) → phụ đề → dựng video 9:16 (Remotion) → **người duyệt**
→ hàng chờ đăng Fanpage (Graph API, link affiliate ở bình luận đầu) → báo cáo Sub ID.

> Làm việc với AI? Đọc **[CLAUDE.md](./CLAUDE.md)** trước tiên.
> Cài đặt đầy đủ trên Windows: **[docs/INSTALL.md](./docs/INSTALL.md)**. Hướng dẫn dùng: [docs/USER_GUIDE.md](./docs/USER_GUIDE.md).

## Luồng chạy một video

```mermaid
flowchart TD
    subgraph SRC["1 · Nguồn (Tạo video)"]
        P[Sản phẩm Shopee]
        T[Chủ đề / Video lẻ]
        I[Ý tưởng đã lưu]
        R[Video mẫu<br/>Làm lại từ mẫu]
        S[Truyện nhiều tập]
    end
    SRC --> B{{"Phiếu sản xuất<br/>nguồn · cách làm · phong cách · người dẫn · giọng · độ dài<br/>(lưu trên máy chủ, lần sau tự điền)"}}
    B -->|Tự làm từng bước| W[AI viết nội dung chính<br/>bạn sửa từng câu]
    B -->|Tự động 1 bấm / Hàng loạt| A[Lần chạy tự động<br/>gắn đúng nguồn: product / topic / idea / reference]
    W --> G
    A --> G
    G{"2 · Cổng quy chế (code, miễn phí)<br/>mở đầu · trả lời · kết · câu cấm · sự thật<br/>đúng chủ đề so với chủ đề / lời video mẫu"}
    G -->|chưa đạt| F[AI viết lại đúng 1 lần<br/>chỉ các câu lỗi]
    F --> G2{Đạt?}
    G2 -->|không| N[Cần sửa<br/>hiện lý do theo cảnh, bạn sửa rồi kiểm lại]
    N --> G
    G -->|đạt| SC
    G2 -->|đạt| SC
    SC["3 · Chia cảnh<br/>nhân vật · bối cảnh · đạo cụ khớp lời (Khớp nội dung)"]
    SC --> V["4 · Âm thanh & chuyển cảnh<br/>giọng VieNeu preset · phụ đề (faster-whisper hoặc ước lượng)<br/>nhạc nền · hiệu ứng chuyển cảnh"]
    V --> RD["5 · Dựng video (Remotion, 1080×1920)"]
    RD --> RV{{"6 · Chờ duyệt — người duyệt<br/>xem, sửa cảnh, dựng lại"}}
    RV -->|Duyệt| Q["7 · Hàng chờ đăng<br/>tối đa 2–3 Reels/ngày"]
    Q --> FB["Đăng Fanpage qua Graph API<br/>link affiliate ở bình luận đầu"]
    FB --> RP[Báo cáo Sub ID]
```

Những chỗ chặn lẫn chủ đề (xem phần "Chống lạc chủ đề" trong [docs/INSTALL.md](./docs/INSTALL.md#chống-lạc-chủ-đề)):
ô Tiến trình chỉ hiện lần chạy của đúng nguồn đang chọn; kịch bản / bản xem trước viết cho chủ đề cũ thì có thông báo;
cổng quy chế chặn kịch bản không có từ chung với chủ đề hoặc lời video mẫu.

## Cấu trúc

```
backend/   FastAPI + SQLModel (Python)       — API, pipeline, cổng quy chế, luật đăng
frontend/  Next.js + Tailwind (TypeScript)    — giao diện quản trị
video/     Remotion (TypeScript)              — mẫu video 1080×1920
docs/      bối cảnh, kiến trúc, hướng dẫn, nhật ký phiên, ADR
```

## Chạy nhanh (đã cài xong)

Ba cửa sổ PowerShell, mỗi cửa sổ một lệnh:

```powershell
cd backend; uv run uvicorn reelaff.main:app --reload --port 8000
```

```powershell
cd frontend; npm run dev
```

```powershell
cd video; npm run studio -- --port 3001
```

Giao diện: http://localhost:3000 · API: http://localhost:8000/docs · Remotion Studio (tuỳ chọn): http://localhost:3001

## Quy tắc quan trọng

Chỉ đăng Fanpage qua Graph API · tối đa 2–3 Reels/ngày · link aff ở bình luận đầu · người duyệt trước khi đăng ·
chỉ Shopee Open API (không scrape) · chỉ giọng preset VieNeu (không clone giọng) · không F5-TTS tiếng Việt ·
không commit bí mật. Khoá API nhập ở trang **Cài đặt**, không ghi vào file. Chi tiết trong [CLAUDE.md](./CLAUDE.md).
