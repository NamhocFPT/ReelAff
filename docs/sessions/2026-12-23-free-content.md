# 2026-12-23 — Video nội dung tự do (không cần sản phẩm)

Chủ dự án yêu cầu: dựng video độc lập từ bối cảnh, nhân vật và nội dung, không bắt buộc có sản phẩm.

## Đã làm
- **Dữ liệu**
  - `Video.product_id` và `Idea.product_id` cho phép trống. Thêm `Video.kind` (product | free), `topic`, `setting`, `use_friend`, `friend_voice`, `user_id`.
  - Thêm `Scene.speaker` (mascot | friend), `BrandKit.friend_name` / `friend_color`.
  - Migration trong `db.init_db`: dựng lại bảng `video` / `idea` để bỏ NOT NULL, giữ dữ liệu. Tạo bảng tạm, chép, xoá bảng cũ, rồi đổi tên bảng tạm, nên khoá ngoại của `scene` vẫn trỏ đúng `video`. Sau đó điền `user_id` từ sản phẩm.
  - Lần chạy đầu của migration từng đổi tên bảng cũ, làm `scene` trỏ nhầm tới `_old_video`. `relax_not_null` giờ tự sửa trường hợp đó (có test).
  - Trước khi chạy trên CSDL thật mình đã sao lưu vào `backend/data/backups/` (thư mục này được git bỏ qua).
- **Ý tưởng theo chủ đề** (`ideas/topics.py`)
  - Có `POST /api/topics/ideas`, `POST /api/topics/script-suggestions` và `GET /api/freeform/options`.
  - 6 chủ đề kênh: Vẹt mách mẹo, Vẹt giải thích, Sự thật thú vị, Hỏi Vẹt đáp, Chuyện mua sắm thông minh, Vẹt kể chuyện.
  - Chỗ cần số liệu / sự thật để dạng `[KIỂM TRA THÔNG TIN: …]`. Frontend chặn "Chia cảnh" và backend trả 422 cho tới khi điền hoặc bỏ.
  - Không đưa lời khuyên y tế / tài chính / pháp lý, không link, không thương hiệu.
  - Chưa có khoá Claude thì dùng mẫu có sẵn.
- **Video tự do**
  - Chia cảnh bằng luật (`freeform.split_free`): dòng "Tên: câu" thành thoại của nhân vật đó. Câu hỏi dùng mẫu Hỏi – đáp, mẹo dùng Mẹo đánh số, số liệu dùng Thẻ sự thật.
  - Không có dòng công khai, không mời xem link, bình luận đầu để trống. Caption kết bằng "Theo dõi Vẹt Biết Hết để xem thêm nha!".
  - Mẫu Sản phẩm / Kêu gọi chỉ dùng được khi đã gắn sản phẩm (422 nếu chưa).
  - Gắn sản phẩm sau khi tạo thì dòng công khai và lời mời xem link quay lại. "Bỏ sản phẩm" thì đổi mẫu cảnh sản phẩm sang mẫu tự do.
  - Giọng riêng cho bạn diễn (chỉ preset VieNeu).
- **Remotion**
  - 7 bối cảnh vẽ bằng SVG: studio, phòng khách, bếp, văn phòng, ngoài trời, lớp học, cửa hàng.
  - Bạn diễn "Mây": đám mây tròn tự vẽ, chớp mắt và mấp máy miệng khi nói.
  - 6 mẫu cảnh mới.
  - Nhân vật đứng cao hơn để phụ đề 3 dòng không đè lên. Bong bóng thoại hiện cả câu nếu câu ≤ 90 ký tự.
- **Giao diện**
  - Trang `/videos/free` (sidebar "Video tự do", nút "Tạo video tự do" ở trang Video). Ba bước: chủ đề + nhân vật → bối cảnh → kịch bản.
  - Ở trang Phân cảnh có khung "Bối cảnh và nhân vật" và ô chọn "Ai nói trong cảnh". Bộ chọn mẫu cảnh chỉ hiện mẫu hợp lệ.
  - Nháp bài đăng ghi rõ là không có link tiếp thị.

## Kiểm tra
- Backend 159 pass, frontend 85 pass, video 25 pass. ruff / eslint / tsc sạch, `next build` xanh.
- Thử trên trình duyệt (chưa có khoá Claude, giọng VieNeu thật):
  - Tài khoản thử → Video tự do → chủ đề "Vì sao lá cây màu xanh" + bạn diễn Mây → 5 ý tưởng → Viết kịch bản (Hỏi Vẹt đáp).
  - Còn 2 chỗ [KIỂM TRA THÔNG TIN] thì bị chặn. Điền nội dung đã kiểm tra → bối cảnh Phòng khách, giọng Mây "Mai Anh" → Chia cảnh (6 cảnh, thoại đúng người nói).
  - Duyệt → Tạo video → Dựng video cuối: MP4 1080×1920, 25 giây, có tiếng. Nháp bài đăng không có link và không có dòng công khai.
  - Ảnh khung hình: `docs/screenshots/2026-12-23-free-video.png`.
  - Đã xoá tài khoản thử, video, cảnh, job và file media.
- Lỗi tìm được khi thử và đã sửa:
  - migration làm hỏng khoá ngoại của `scene`;
  - tạo video lưu video trước rồi mới lưu cảnh, nên lỗi giữa chừng để lại video rỗng. Nay lưu chung một lần.

## Việc tiếp theo
- Chia cảnh video tự do bằng Claude khi có khoá.
- Bối cảnh từ ảnh tự tải lên.
- Thêm bạn diễn khác (tên / màu đã chỉnh được trong Hồ sơ kênh).
