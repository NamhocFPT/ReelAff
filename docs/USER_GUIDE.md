# Hướng dẫn sử dụng ReelAff

Bản trong app: menu **Hướng dẫn** (`/guide`). Tài liệu này tóm tắt cùng nội dung.

## 1. Cài đặt ban đầu (trang Cài đặt, làm một lần)

| Việc | Bắt buộc? | Để làm gì |
|------|-----------|-----------|
| Hồ sơ kênh | Có | Tên Fanpage, giọng văn, câu mở / kết, chủ đề: AI viết theo đây |
| Bộ nhận diện | Có | Màu + linh vật Vẹt trong video |
| Kết nối Fanpage | Có (để tự đăng) | Page ID + Page Access Token (developers.facebook.com). Chưa có thì video chỉ nằm trong hàng đợi |
| Shopee Affiliate | Tuỳ chọn | Tìm sản phẩm, tạo link tiếp thị, báo cáo hoa hồng |
| Khoá Claude | Tuỳ chọn | Vẹt lên ý tưởng / viết kịch bản bằng AI (không có thì dùng mẫu) |
| Pexels / Pixabay | Tuỳ chọn | Video / ảnh nền miễn phí cho từng cảnh |

Trang **Tổng quan** có danh sách “Bắt đầu với ReelAff” đánh dấu việc đã xong. Ẩn được; hiện lại ở trang Hướng dẫn.

## 2. Tám bước của một video

Mỗi video có thanh tiến trình ở đầu trang, luôn có nút **Bước tiếp theo**. Nhãn cho biết ai làm:
**Bạn làm** (chọn / chỉnh tay), **Tự động** (chỉ cần đợi), **Tự động, bạn kiểm tra** (hệ thống làm trước, bạn sửa nếu cần).

| # | Bước | Ai làm | Bạn làm | Hệ thống tự làm | Thời gian |
|---|------|--------|---------|-----------------|-----------|
| 1 | Ý tưởng | Tự động, bạn kiểm tra | Chọn sản phẩm / chủ đề, chọn 1 ý tưởng | Gợi ý 3–5 ý tưởng theo hồ sơ kênh | vài giây |
| 2 | Kịch bản | Tự động, bạn kiểm tra | Chọn 1 trong 2 bản, sửa chữ, điền chỗ [ĐIỀN TRẢI NGHIỆM THẬT] | Viết 15–30 giây, bỏ link và từ cấm | vài giây |
| 3 | Phân cảnh | Tự động, bạn kiểm tra | Sửa lời / chữ / mẫu cảnh / cảnh nền, Duyệt từng cảnh | Chia 4–8 cảnh, chọn mẫu và tư thế Vẹt | tức thì |
| 4 | Tạo giọng & hình | Tự động | Bấm “Tạo video”, thử lại cảnh lỗi | Giọng VieNeu, phụ đề, ảnh xem trước | ~15–30 giây/cảnh |
| 5 | Dựng video | Tự động | Bấm “Dựng video cuối”, xem, tải về | Ghép video 9:16 | ~1 phút |
| 6 | Duyệt | Bạn làm | Xem hết, sửa caption, Duyệt / Từ chối (ghi lý do) | Soạn caption + bình luận đầu tiên | — |
| 7 | Lên lịch đăng | Bạn làm | Chọn giờ (giờ VN) hoặc khung gợi ý | Gợi ý giờ trống, chặn vượt giới hạn | — |
| 8 | Đã đăng / Báo cáo | Tự động | Không cần; có thể tạm dừng / Đăng ngay | Đăng Reel, bình luận link, thử lại khi lỗi | — |

## 3. Kho video (`/videos`)

- Tab: Tất cả · Bản nháp · Đang dựng · Chờ duyệt · Đã lên lịch · Đã đăng · Lỗi · Lưu trữ (kèm số lượng).
- Lọc theo loại (sản phẩm / tự do), sản phẩm, chủ đề, khoảng ngày; tìm không cần dấu; sắp xếp mới / cũ / tên / giờ đăng.
- Mỗi thẻ: ảnh cảnh đầu, thời lượng, trạng thái, giờ đăng, tiến trình x/8 và bước tiếp theo.
- Thao tác: xem, tải, **Mở tiến trình**, tạo bản mới (giữ kịch bản + phân cảnh), lưu trữ, xoá (có hỏi lại).
- Video **đã đăng chỉ lưu trữ được**, không xoá (giữ lịch sử báo cáo).

## 4. Hàng đợi đăng (`/queue`)

1. **Chờ duyệt**: xem video, sửa caption, Duyệt hoặc Từ chối có lý do.
2. **Đã duyệt, chờ lên lịch**: chọn giờ (giờ Việt Nam) hoặc bấm khung gợi ý 11:30 / 17:30 / 20:00; xem trước bình luận đầu tiên.
3. **Đã lên lịch**: đổi giờ, bỏ lịch, Đăng ngay (luôn hỏi lại).
4. **Lỗi khi đăng**: xem lý do tiếng Việt, lên lịch lại.
5. **Đã đăng gần đây**: link tới Reel trên Facebook.

Thanh trên cùng: số Reel hôm nay / giới hạn, trạng thái Fanpage, bộ hẹn giờ, chỉnh **tối đa/ngày** (1–3) và **khoảng cách** (mặc định 3 giờ), **Tạm dừng / Chạy lại**. Có chế độ xem **Lịch** theo tháng.

Bộ hẹn giờ chạy cùng backend, kiểm tra mỗi 30 giây:
- Chỉ đăng video **đã duyệt** và đã tới giờ.
- Đăng Reel → lưu mã bài / link → bình luận link tiếp thị (chỉ video có sản phẩm). Bình luận lỗi thì không đăng lại Reel.
- Lỗi mạng: thử lại sau 5 rồi 10 phút; sau 3 lần chuyển sang “Lỗi”. Token hết hạn / thiếu quyền: báo ngay.
- Chưa kết nối Fanpage: video giữ nguyên với ghi chú “Chờ kết nối Fanpage”, **không đăng gì**.

## 5. Luật luôn áp dụng

- Chỉ đăng Fanpage qua Facebook Graph API chính thức.
- Link tiếp thị chỉ ở bình luận đầu tiên, không trong caption hay lời đọc (caption chứa link bị chặn).
- Tối đa 2–3 Reels/ngày (trần cứng 3).
- Không duyệt thì không đăng.
- Nội dung trung thực, không người thật, không logo Shopee; giọng VieNeu có sẵn, không nhái giọng.
