# Phiên 2026-12-28 (chiều) — Xưởng sản xuất, xu hướng, AI tạo ảnh

- **Người/AI thực hiện:** Claude (Claude Code, Remote Control)
- **Yêu cầu:** gói quy trình thành một xưởng, giảm thao tác người để làm hàng loạt, thêm công cụ AI,
  học nội dung xu hướng (chỉ API chính thức).

## A. Rà chu trình (đếm bấm theo giao diện hiện có)

| Cách làm | Trước | Sau |
|---|---|---|
| 1 video tự làm (/create → … → Hàng đợi đăng) | ~14 bấm, 5 trang; duyệt và xếp giờ là 2 bước riêng ở trang khác | duyệt + xếp lịch = 1 phím **S** trong Duyệt nhanh |
| Tự động 1 bấm | ~8 bấm, 3 trang (Tạo → Hàng đợi → chọn giờ) | ~5 bấm, 2 trang (Tạo → Xưởng, **S**) |
| Hàng loạt 10 | ~15 bấm + mở từng video để xem | Xưởng: Duyệt nhanh, 10 lần **S** (vừa xem vừa duyệt), hoặc chọn cả cột → Duyệt & xếp lịch (2 bấm) |
| Lái tự động 1 tuần (~14 video) | mỗi video: mở Hàng đợi, xem, Duyệt (~30 bấm/tuần) | mở Xưởng → Duyệt nhanh, 1 phím/video (~15 phím/tuần) |

Chỗ đứt trước đây: việc đang chạy nằm rải ở /auto, bảng lô, nút Tác vụ, Kho video; duyệt rồi phải xếp
giờ riêng; không có duyệt bằng phím; lỗi nằm rải từng trang; ý tưởng xu hướng phải tự dán.

Đã làm: trang **Xưởng sản xuất** (`/studio`, đầu menu Tạo video): 6 cột Ý tưởng → Đang viết → Đang dựng
→ Chờ duyệt → Đã lên lịch → Đã đăng, dải "bị lỗi", chọn nhiều / chọn cả cột, thao tác hàng loạt
(Duyệt & xếp lịch, Chỉ duyệt, Trả lại kèm lý do, Bỏ lịch, Lưu trữ, Xoá), tự làm mới khi có việc chạy.
**Duyệt nhanh**: xem video + caption + bình luận đầu; S / A / R / E / ←→ / Esc. Video của Lái tự động
vào đúng giờ của ô; video khác vào giờ vàng trống gần nhất, theo giới hạn/ngày. Người vẫn phải bấm duyệt.
