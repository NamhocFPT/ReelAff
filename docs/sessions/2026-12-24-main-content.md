# Phiên 2026-12-24 — Viết nội dung chính

- **Yêu cầu chủ dự án:** "AI gợi ý nội dung chỉ đơn sơ, không đưa được nội dung chính, tôi cần hỗ trợ cả nội dung chính".

## Nguyên nhân nội dung mỏng
- Khoá Gemini đã lưu nhưng dự án Google của khoá trả `403 PERMISSION_DENIED: free tier is not available for this project`. Vì vậy mọi lần chạy (ý tưởng 24, 25; video tự động 4, 5) đều rơi về mẫu có sẵn, chỉ ra 3 câu: mở đầu, tiêu đề, kết.
- Cách sửa: tạo khoá ở **dự án mới** tại aistudio.google.com/apikey (hoặc bật billing), rồi Cài đặt → Kết nối → Gemini → Lưu & kiểm tra.
- Phần sửa Gemini dở dang của phiên trước (kiểm tra 403, kịch bản chi tiết từ tiêu đề) đã được commit riêng ở cca91a7.

## Đã làm
- `ideas/main_content.py`:
  - `ai_main` / `ai_rewrite` dùng structured output `MainOut` / `SectionOut` qua Gemini hoặc Claude.
  - `rules_main` là mẫu dự phòng: dùng mô tả sản phẩm, ghi chú người dùng, giá, đánh giá; đánh số "Thứ nhất…"; luôn có mẹo.
  - `_finish` lọc link, từ cấm và CTA giữa bài. Chế độ tự động dùng `auto_script` (không xưng đã dùng, bỏ [KIỂM TRA]). Video sản phẩm có bình luận đầu tiên + dòng công khai.
  - Độ dài ngắn / vừa / dài tương ứng 3 / 4 / 5 ý.
- `api/writer.py`:
  - `POST /api/writer/main` (sản phẩm, chủ đề hoặc idea_id; ghi chú; độ dài).
  - `POST /api/writer/rewrite` (một phần; ý theo index). Khi không có khoá thì dùng phương án khác của mẫu.
- `auto.py`:
  - Bước kịch bản dùng `ai_main` / `rules_main` ở chế độ auto.
  - `AutoRun.length` áp dụng cho cả hàng loạt.
  - `run_out.main_points`.
- Frontend:
  - Thêm `features/ideas/MainContentWriter.tsx`, gắn vào `/videos/new` (sản phẩm) và `/videos/free`.
  - Chọn độ dài, sửa từng phần, "Viết lại phần này", "Dùng nội dung này".
  - Thêm `LengthSelect` ở /auto và hàng loạt; AutoView hiện danh sách ý chính.

## Kiểm tra
- backend 222 passed, ruff sạch; frontend 135 tests / 31 files, tsc + eslint sạch, `next build` OK.
- Thử thật với tài khoản tạm (đã xoá):
  - Sản phẩm, độ dài vừa: 8 cảnh đủ 4 ý + mẹo + ghi chú.
  - Viết lại mở đầu đổi câu.
  - Video tự động độ dài dài: 8 câu, 5 ý.
- Ảnh chụp: `docs/screenshots/2026-12-24-main-content-{product,free}.png`.

## Còn mở
- Chủ đề tự do khi không có khoá AI vẫn chỉ có ý chung chung (mẫu không có kiến thức); cần khoá Gemini/Claude hoạt động.
