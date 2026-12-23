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

- [x] Vẹt lên ý tưởng (Claude hoặc mẫu có sẵn) → 2 kịch bản theo hồ sơ kênh → chia cảnh; lưu Idea, không lặp chủ đề 14 ngày
- [x] Hồ sơ kênh "Vẹt Biết Hết" + nháp bài đăng (caption, bình luận đầu tiên có link + công khai)
- [ ] Thử Vẹt lên ý tưởng với khoá Claude thật
- [x] Cài VieNeu v3 Turbo (CPU) + tạo mẫu 10 giọng `backend/samples/voices/`
- [ ] Chốt 1–2 giọng thương hiệu sau khi nghe mẫu
- [x] Job `tts` theo từng cảnh: lời đọc cảnh → sceneN-vK.wav (VieNeu, hàng đợi DB)
- [ ] Cài faster-whisper, job `subtitles`: voice.wav → words.json
- [x] Job `render`: Remotion CLI, ảnh xem trước từng cảnh + ghép video cuối (dùng lại audio đã tạo)
- [x] Phân cảnh (học từ Muvio): tự chia 4–8 cảnh, sửa/sắp xếp/tách/gộp, duyệt, tiến độ từng cảnh, thử lại / tạo lại riêng một cảnh
- [ ] Đăng tay thử 3–5 Reels, ghi nhận thời gian thao tác

## Phase 2 — Template Remotion

- [ ] Hoàn thiện `ReviewNhanh` (nhạc nền royalty-free, hiệu ứng chuyển cảnh, logo Fanpage)
- [ ] Template `SoSanh` (so sánh 2 sản phẩm)
- [ ] Template `TopList` (top 3–5 sản phẩm)
- [x] Linh vật 2D dùng chung: vẹt SVG tự vẽ, 8 tư thế, mấp máy mỏ theo lời đọc, màu theo Bộ nhận diện
- [x] 6 mẫu cảnh: Mở đầu, Vấn đề, Sản phẩm, So sánh, Điểm nổi bật, Kêu gọi + trang Thư viện cảnh (Remotion Player)
- [x] Cảnh nền Pexels / Pixabay (làm mờ phía sau mẫu cảnh, ghi công tác giả vào mô tả)
- [ ] Thử cảnh nền với API key Pexels/Pixabay thật
- [x] Video nội dung tự do (không cần sản phẩm): chủ đề kênh, 7 bối cảnh vẽ sẵn, bạn diễn "Mây", 6 mẫu cảnh mới (Vẹt nói, Thoại, Mẹo đánh số, Thẻ sự thật, Hỏi – đáp, Kể chuyện); gắn/bỏ sản phẩm sau khi tạo
- [ ] Bối cảnh từ ảnh tự tải lên (hiện dùng bối cảnh vẽ sẵn hoặc cảnh nền Pexels/Pixabay từng cảnh)
- [ ] Chia cảnh video tự do bằng Claude (hiện chia bằng luật)

## Phase 3 — Tích hợp API + hàng chờ duyệt

- [x] Đọc Open API Explorer V2, ghi chú nghiệp vụ + quy ước 5 Sub ID (`docs/SHOPEE_OPEN_API.md`)
- [x] Tài khoản: đăng ký / đăng nhập / đổi mật khẩu, cookie httpOnly, giới hạn đăng nhập sai
- [x] Cài đặt: gắn khoá Facebook Page + Shopee theo tài khoản (mã hoá Fernet, chỉ hiện dạng che), nút kiểm tra kết nối
- [x] Code Shopee thật: productOfferV2, lưu sản phẩm, generateShortLink + 5 Sub ID (test bằng HTTP giả lập)
- [x] Sản phẩm thủ công (khi chưa có Open API): tên, giá, link, link tiếp thị tự dán, mô tả, 1–10 ảnh (kiểm tra chữ ký file, ≤ 5 MB)
- [x] Tải video cuối xuống (tên file không dấu) + trang Video có trình phát
- [ ] Chạy thử Shopee với App ID/Secret thật (đang chờ duyệt) — xác nhận định dạng utmContent
- [ ] Facebook App, Page token; thử Reels Publishing API trên Fanpage
- [x] Worker hàng đợi chạy nền (luồng chạy cùng backend, `RUN_WORKER=true`; khởi động lại thì cảnh dở dang -> lỗi để thử lại)
- [x] Nối frontend với backend thật, bỏ dữ liệu mẫu, trạng thái trống + skeleton, lazy-load biểu đồ, animation
- [ ] Hàng chờ duyệt: xem video, duyệt/từ chối, sửa caption
- [ ] Lịch đăng: xếp giờ vàng, tôn trọng 2–3 Reels/ngày
- [ ] Alembic migration

## Phase 4 — Báo cáo & tối ưu

- [x] Đồng bộ conversionReport (tạm tính) + validatedReport (đã đối soát) theo Sub ID — bấm tay ở trang Báo cáo
- [ ] Tự động đồng bộ hằng ngày (worker)
- [ ] Lấy insight Reels (lượt xem, giữ chân) từ Graph API
- [ ] Dashboard: hoa hồng/ngày, top Sub ID, tỉ lệ chuyển đổi theo template/giọng/hook
- [ ] Gợi ý sản phẩm & hook dựa trên dữ liệu (Claude phân tích báo cáo)
