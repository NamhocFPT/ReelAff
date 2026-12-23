# 2026-12-23 — Vẹt lên ý tưởng + Fanpage "Vẹt Biết Hết"

Chủ dự án yêu cầu: AI tự lên ý tưởng cho sản phẩm, và tạo nội dung như một Fanpage tên "Vẹt Biết Hết".

## Đã làm
- **Hồ sơ kênh** (Cài đặt → Hồ sơ kênh, lưu theo tài khoản, chung bảng `BrandKit`)
  - Thông tin: tên Fanpage, tên linh vật, giọng văn, khán giả, câu mở đầu / câu kết quen thuộc, từ không dùng, chủ đề nội dung (tối đa 8), giọng đọc mặc định, độ dài mục tiêu.
  - Mặc định: "Vẹt Biết Hết", "Vẹt biết hết nè!", "Link Vẹt để ở bình luận đầu tiên nha!"; 5 chủ đề: Vẹt soi giá, Vẹt so sánh, Vẹt mách mẹo, Top 3 Vẹt chọn, Đừng mua nếu…
  - Câu kết bắt buộc mời xem link ở bình luận và không được chứa link.
- **Khoá Claude trong Cài đặt** (provider `anthropic`, chỉ cần key)
  - Mã hoá, che, có nút kiểm tra kết nối (`models.list`, miễn phí).
  - Splitter, gợi ý từ khoá và ideator giờ nhận client Claude theo từng tài khoản (khoá của user, hoặc `.env` khi dev).
  - SDK `anthropic` 2.x chạy trên `httpx2`, nên client HTTP truyền vào phải là `httpx2.Client`. Mình cấu hình nó dùng truststore như httpx.
- **Vẹt lên ý tưởng** (`POST /api/products/{id}/ideas`)
  - Trả 3–5 ý tưởng, mỗi ý một chủ đề: hook, góc tiếp cận, vì sao có thể bán được, chuỗi mẫu cảnh, câu hỏi trải nghiệm thật.
  - Không lặp chủ đề cho cùng sản phẩm trong 14 ngày (ý tưởng "Bỏ qua" không tính). Hết chủ đề thì báo 409 kèm hướng dẫn.
  - Trạng thái: mới / đã dùng / bỏ qua.
- **Viết kịch bản**
  - `POST /api/ideas/{id}/scripts`: 2 phương án.
  - `POST /api/products/{id}/script-suggestions`: gợi ý nhanh ở Tạo video, không lưu ý tưởng.
  - Có câu mở/kết quen thuộc; bỏ link, từ cấm và CTA giữa bài.
  - Chỗ trải nghiệm thật ghi dạng `[ĐIỀN TRẢI NGHIỆM THẬT: …]`. Frontend chặn "Chia cảnh" và backend trả 422 cho tới khi điền hoặc "Bỏ các chỗ trống".
- **Luật trong prompt và kiểm tra lại sau khi nhận kết quả**
  - Chỉ dùng dữ liệu sản phẩm, không bịa thông số / đánh giá / trải nghiệm, không hứa giá, không link, link chỉ ở bình luận đầu, có dòng công khai.
  - Kết quả lọc lại: chủ đề phải nằm trong danh sách, mẫu cảnh hợp lệ (hook … cta).
- **Chưa có khoá Claude hoặc Claude lỗi**: dùng mẫu có sẵn theo chủ đề, điền từ tên, giá, mô tả, đánh giá, lượt bán. Có nhãn "Mẫu có sẵn (chưa dùng AI)" và link tới Cài đặt.
- **Nháp bài đăng** (`GET /api/videos/{id}/post-draft`, thẻ ở trang Phân cảnh)
  - Caption theo giọng kênh: không link, kèm hashtag, ghi công cảnh nền, dòng công khai.
  - Bình luận đầu tiên: link tiếp thị (hoặc chỗ dán link nếu chưa có) + dòng công khai. Có nút chép.
- **Giao diện**
  - Trang Ý tưởng mới: chọn sản phẩm, "Vẹt lên ý tưởng", thẻ ý tưởng, lọc theo trạng thái, khung viết kịch bản.
  - Nút "Vẹt lên ý tưởng" trên thẻ sản phẩm.
  - Tạo video có "Gợi ý kịch bản" theo chủ đề.

## Kiểm tra
- Backend 148 pass (Claude giả lập, SDK thật qua MockTransport cho kiểm tra khoá), frontend 80 pass, video 23 pass.
- ruff / eslint / tsc sạch, `next build` xanh.
- Thử trên trình duyệt (chưa có khoá Claude, dùng mẫu có sẵn):
  - Sản phẩm thủ công → Vẹt lên ý tưởng (5 thẻ) → Viết kịch bản → chưa điền thì bị chặn → Bỏ chỗ trống → Chia cảnh → trang Phân cảnh có Nháp bài đăng.
  - Gợi ý kịch bản ở Tạo video. Lưu Hồ sơ kênh.
  - Đã xoá tài khoản thử.

## Việc tiếp theo
- Nhập khoá Claude thật rồi thử chất lượng ý tưởng; chỉnh prompt theo phản hồi.
- Gợi ý nhanh từ trang Tổng quan: "Hôm nay đăng gì?" (chọn sản phẩm + chủ đề chưa dùng).
