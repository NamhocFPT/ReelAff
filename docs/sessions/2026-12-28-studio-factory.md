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

## B. Nguồn xu hướng (chỉ API chính thức)

- **YouTube Data API v3**: khoá riêng trong Cài đặt → Kết nối → YouTube (mã hoá, kiểm tra 1 đơn vị trước khi lưu,
  không bao giờ ghi khoá vào lỗi). Trang **Xu hướng** (`/trends`): thịnh hành VN theo danh mục
  (`videos.list chart=mostPopular`, 1 đơn vị) và tìm theo từ khoá trong 1/3/7/30 ngày
  (`search.list order=viewCount` + `videos.list`, 101 đơn vị), lọc video ≤ 60 giây, xếp theo lượt xem/giờ.
  Kết quả giữ 6 giờ (`TrendCache`), thanh hạn mức đếm đơn vị đã tiêu theo ngày giờ Thái Bình Dương.
- Mỗi video: **Phân tích** (luồng Video mẫu sẵn có, Gemini đọc link, chạy nền) → **Xoay mới cho Vẹt** /
  **Cho sản phẩm** mở thẳng Video mẫu với chế độ tương ứng. Lái tự động vốn lấy các mẫu đã phân tích làm
  chủ đề nội dung tự do, nên xu hướng đã phân tích tự vào kế hoạch tuần (bộ chống trùng lời vẫn chạy).
- **Shopee đang bán chạy**: nối sẵn tới Sản phẩm với `sort=sales&top=1` (productOfferV2, cần tài khoản đã duyệt).
- **Google Trends**: API chính thức vẫn là bản alpha, chỉ cấp cho người nộp đơn được duyệt → chưa làm.
- **TikTok / Facebook / Instagram**: không có API xu hướng chính thức cho mục đích này → giữ đường dán lời thoại.
- Sửa kèm: Cài đặt mở bằng `#mục` (vd. `/settings#youtube`) bị lệch HTML máy chủ/trình duyệt và hiện sai tab.

## C. Thêm AI để đa dạng nội dung

- **Tạo ảnh Gemini** (`gemini-3.1-flash-image`, ~0,067 USD ≈ 1.750đ/ảnh 1K theo các bảng giá tổng hợp 12/2026 —
  chưa đọc được trang giá chính thức, cần đối chiếu): cảnh nền 9:16, ảnh bìa 9:16, nhân vật 1:1. Lời nhắc do máy
  chủ dựng (phong cách phẳng + màu Brand), chặn từ khoá sản phẩm/thương hiệu/người thật trước khi gọi AI. Ảnh lưu
  như cảnh nền (`StockAsset provider=gemini`, ghi công "Ảnh AI · Gemini") nên dùng lại được cho mọi cảnh. Mỗi ảnh
  ghi `AiUsage`; ngân sách cứng chặn trước khi gọi. Gói miễn phí / chưa bật billing → báo rõ (402), không tính tiền.
- **Xuất cho TikTok**: `GET /api/videos/{id}/tiktok` → link tải, caption bỏ URL, ≤ 5 hashtag (tag kênh + chủ đề),
  danh sách nhắc bật nhãn "Nội dung do AI tạo" (+ "Tiết lộ nội dung" với video sản phẩm). Không đăng tự động.
- ROADMAP: Veo mở đầu 3–5 giây (tuỳ chọn trả phí); không làm giọng trả phí / nhạc AI / người ảo.
- Sửa kèm: Kho tài nguyên hiện "pending_review" thô thay vì "Chờ duyệt".
- Chưa thử thật: chưa có khoá YouTube và dự án Gemini có billing trên máy này → chỉ test giả lập.
