# Lộ trình

Đánh dấu `[x]` khi xong **và** đã có test xanh. Cập nhật cuối mỗi phiên.

## Phase 0 — Khởi tạo dự án

- [x] Monorepo `backend/`, `frontend/`, `video/`, `docs/`
- [x] CLAUDE.md, AGENTS.md, quy trình phiên AI, mẫu session note, ADR 0001
- [x] Backend: FastAPI + SQLModel, health, mock Shopee/Claude/TTS, luật đăng + test
- [x] Frontend: khung sales dashboard 8 trang + design tokens + test
- [x] Video: template `ReviewNhanh` + schema props + test
- [x] Đối chiếu UI với Figma "Sales Dashboard (Community)" (theme tối; vài màu còn ước lượng)

## Phase 1 — Pipeline video bán thủ công

- [ ] Script CLI: chọn sản phẩm mẫu → sinh kịch bản (Claude) → lưu Idea
- [x] Cài VieNeu v3 Turbo (CPU) + tạo mẫu 10 giọng `backend/samples/voices/`
- [ ] Chốt 1–2 giọng thương hiệu sau khi nghe mẫu
- [ ] Job `tts`: kịch bản → voice.wav
- [ ] Cài faster-whisper, job `subtitles`: voice.wav → words.json
- [ ] Job `render`: gọi Remotion CLI với props JSON → reel.mp4
- [ ] Đăng tay thử 3–5 Reels, ghi nhận thời gian thao tác

## Phase 2 — Template Remotion

- [ ] Hoàn thiện `ReviewNhanh` (nhạc nền royalty-free, hiệu ứng chuyển cảnh, logo Fanpage)
- [ ] Template `SoSanh` (so sánh 2 sản phẩm)
- [ ] Template `TopList` (top 3–5 sản phẩm)
- [ ] Nhân vật/hình minh hoạ 2D dùng chung (asset có bản quyền)

## Phase 3 — Tích hợp API + hàng chờ duyệt

- [x] Đọc Open API Explorer V2, ghi chú nghiệp vụ + quy ước 5 Sub ID (`docs/SHOPEE_OPEN_API.md`)
- [ ] Shopee Affiliate Open API thật (sau khi có App ID/Secret) — tìm sản phẩm, tạo short link + Sub ID
- [ ] Facebook App, Page token; thử Reels Publishing API trên Fanpage
- [ ] Worker hàng đợi chạy nền (Windows: Task Scheduler hoặc tiến trình chạy cùng backend)
- [ ] Nối frontend với backend thật (tắt dữ liệu mẫu)
- [ ] Hàng chờ duyệt: xem video, duyệt/từ chối, sửa caption
- [ ] Lịch đăng: xếp giờ vàng, tôn trọng 2–3 Reels/ngày
- [ ] Alembic migration

## Phase 4 — Báo cáo & tối ưu

- [ ] Lấy conversion report theo Sub ID từ Shopee Open API (đồng bộ hằng ngày)
- [ ] Lấy insight Reels (lượt xem, giữ chân) từ Graph API
- [ ] Dashboard: hoa hồng/ngày, top Sub ID, tỉ lệ chuyển đổi theo template/giọng/hook
- [ ] Gợi ý sản phẩm & hook dựa trên dữ liệu (Claude phân tích báo cáo)
