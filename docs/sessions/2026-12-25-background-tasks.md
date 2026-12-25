# 2026-12-25 — Tác vụ chạy nền (không dừng khi chuyển trang / đổi tab)

Yêu cầu: "sửa ngay lỗi khi đang chạy chuyển sang tab hay page khác của ứng dụng thì tự động dừng ko chạy tiếp"
+ lỗi "Máy chủ đang gặp lỗi" khi phân tích link YouTube Shorts.

## Nguyên nhân
1. Các việc AI dài (viết nội dung, ý tưởng, gợi ý kịch bản, phân tích video mẫu, chia lại cảnh, tự chọn cảnh nền) là
   **một yêu cầu HTTP gắn với trang**. Rời trang → trang mới không biết kết quả; quay lại thấy form trống như "bị dừng".
2. Proxy `/api` của Next cắt yêu cầu sau **30 giây** (`socket hang up` trong log Next). Gemini xem video YouTube mất
   ~45–90 giây → trang báo "Máy chủ đang gặp lỗi" dù máy chủ vẫn làm xong. Log backend: 3 lần bạn bấm Phân tích link Shorts
   lúc 14:04–14:05 đều `200 OK` và đã lưu 3 "Mẫu tham khảo" (trùng nhau) — kết quả có trong trang, chỉ là trang không nhận được.
3. Phân tích file tải lên chạy trong hàm `async` nhưng gọi ffmpeg/Gemini chặn → **cả máy chủ đứng** 1–2 phút, các trang khác
   tải không được.

Không bị ảnh hưởng (đã chạy nền từ trước qua worker + bảng `job`): tạo giọng & hình từng cảnh, dựng video, Tự động tạo
video, Hàng loạt, Lưu & dựng lại của trình chỉnh sửa, đăng theo lịch.

## Sửa
- Bảng `bgtask` + `reelaff/bgtasks.py` (`TaskRunner`, 2 luồng): `POST /api/tasks {path, body, key, label, link}` trả về mã
  ngay; luồng nền gọi lại đúng API đó **bên trong máy chủ** với phiên của người dùng (không mở lifespan), lưu kết quả/lỗi.
  Chỉ chạy danh sách API cho phép (AI viết, ý tưởng, gợi ý kịch bản, video mẫu, chia lại cảnh, tự chọn cảnh nền) — không
  bao giờ đăng bài/xoá. `GET /api/tasks` (đang chạy + xong trong 6 giờ), `GET /api/tasks/{id}` (kèm kết quả),
  `DELETE` (ẩn). Khởi động lại máy chủ: tác vụ dở báo lỗi rõ "bấm chạy lại".
- Phân tích file tải lên chạy trong threadpool (`run_in_threadpool`) — máy chủ không còn đứng.
- Next: `experimental.proxyTimeout` 10 phút cho tải video lớn.
- Frontend: `lib/tasks.ts` (kho tác vụ ngoài React, hỏi tiến độ 1,5 giây; tab ẩn 5 giây; quay lại tab thì nạp lại), 13 hàm
  API dài trong `lib/api.ts` đi qua `startTask` (chữ ký giữ nguyên). `lib/useBgTask.ts`: trang nhận kết quả qua `await` như
  cũ; nếu đã rời trang, quay lại thì nút hiện "đang…" và kết quả tự điền vào (một lần). Dùng ở: Viết nội dung chính, Video tự do
  (ý tưởng, kịch bản), Ý tưởng, Tự động (xem trước), Tạo video sản phẩm (gợi ý kịch bản), Học từ video mẫu (phân tích, áp dụng).
- Thanh trên: nút **Tác vụ** (đang chạy N / xong / lỗi, "Mở trang kết quả", ẩn), thông báo khi xong hoặc lỗi.
- Đang tải file lên mà đóng tab → trình duyệt hỏi lại (`beforeunload`).
- Lỗi rõ hơn: 502/503/504 = "không gọi được máy chủ / trả lời quá lâu"; 500 = "máy chủ gặp lỗi khi xử lý".

## Kiểm tra
- Backend 245 passed (6 mới `test_bgtasks.py`: chạy nền giữ kết quả, lỗi giữ thông báo, chặn API ngoài danh sách, người khác
  không thấy, khởi động lại → báo lỗi). Frontend 141 passed (fixture `routeFetch` giả lập `/api/tasks`), tsc/eslint/build sạch.
- Trình duyệt: bấm Phân tích rồi bấm ngay sang Kho video → nút Tác vụ "Đã xong" → "Mở trang kết quả" → phân tích hiện đủ.
  Ảnh: `docs/screenshots/2026-12-25-bgtasks-tray.png`.
