# Thiết kế giao diện

## Nguồn

Figma community **"Sales Dashboard (Community)"** (khung 1600×1200, giao diện tối):
https://www.figma.com/design/yqaCffT8x9LDvcNLJuNpR0/Sales-Dashboard--Community-?node-id=0-1

Ngày 2026-12-16 đã đối chiếu theo khung "Typo" (bảng màu chính thức) và ảnh chụp bố cục.
Ảnh dashboard hiện tại: `docs/screenshots/dashboard.jpg`.

## Nơi đặt token

- `frontend/src/styles/tokens.ts` — nguồn chuẩn (dùng trong TS, ví dụ màu biểu đồ).
- `frontend/src/app/globals.css` khối `@theme` — biến Tailwind (`bg-surface`, `text-muted`, `bg-primary`...).

Hai nơi phải khớp. Component không được hard-code màu mới.

## Bảng màu

| Token | Giá trị | Nguồn | Dùng cho |
|-------|---------|-------|----------|
| background | #161717 | FIGMA (Chinese Black) | nền trang, sidebar |
| surface | #242424 | FIGMA (Raisin Black) | nền card |
| surface2 / border | #2B2C2C | FIGMA (Charleston Green) | ô nhập, nút phụ, viền bảng |
| primary | #FAD85D | FIGMA (Naples Yellow) | nút chính, tuần đang chọn trên lịch, thanh tiến độ, cột biểu đồ |
| text | #FFFFFF | FIGMA (White) | chữ |
| textMuted | #8A8A8A | ước lượng | chữ phụ |
| mint | #1CE8C4 | ước lượng | thẻ KPI 1, đường "Lượt xem" nét đứt |
| lilac | #F3A6F7 | ước lượng | thẻ KPI 3 |
| violet | #7B6CF6 | ước lượng | đường "Doanh số", trạng thái "Đã lên lịch" (≈ Paid) |
| amber | #F7B84B | ước lượng | trạng thái "Chờ duyệt" (≈ Shipped) |
| green | #4ADE80 | ước lượng | trạng thái "Đã đăng" (≈ Delivered) |
| onAccent | #161717 | — | chữ trên thẻ màu / nút vàng |

## Chữ

Figma dùng **Poppins**. Poppins trên Google Fonts không có bộ ký tự tiếng Việt (thiếu ệ, ữ, ở...), nên dùng
**Be Vietnam Pro** (`next/font/google`, subset `vietnamese`) — cùng phong cách hình học, đủ dấu. Poppins để làm fallback.

## Bố cục (đã dựng)

- Sidebar hẹp 100px chỉ icon (lucide), logo trên cùng, mục đang chọn là khối `surface` + icon vàng.
- Topbar: ô tìm kiếm dạng pill bên trái, tiêu đề trang ở giữa, tên/email + avatar + mũi tên bên phải.
- Tổng quan: lời chào lớn → 3 thẻ KPI màu (Hoa hồng tuần, Reel chờ duyệt, Đơn mới) có link "Xem danh sách"
  → biểu đồ đường Doanh số/Lượt xem (chọn năm + nút Tải xuống) + Lịch đăng (tuần hiện tại tô vàng)
  → biểu đồ cột "Reel theo ngày" + bảng "Chi tiết bài đăng" (Lọc, Tải xuống)
  → cột phải: biểu đồ tròn nguồn click, chọn khoảng thời gian, danh sách chỉ số, 2 thanh tiến độ.
- Card bo góc 24px, đệm 24px.
- Không dùng hình 3D minh hoạ và ảnh/tên tác giả trong file Figma; thay bằng icon đơn giản.

## Còn cần kiểm lại khi có Dev Mode

- Các màu "ước lượng" ở bảng trên, cỡ chữ, khoảng cách chính xác, bán kính bo góc.
- Bộ icon gốc của Figma (đang dùng lucide-react).
