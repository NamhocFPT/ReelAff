# Thiết kế giao diện

## Nguồn

**2026-12-25 — phong cách "analytics dashboard"**: lấy cảm hứng bố cục từ bản demo công khai
https://materialm-nuxt-main.netlify.app/dashboards/analytics (mẫu admin của WrapPixel) theo yêu cầu người dùng.
Chỉ tham khảo **phong cách** (lưới, thẻ bo góc, đổ bóng nhẹ, menu chia nhóm, viên trạng thái, biểu đồ vùng);
toàn bộ được **tự dựng lại** bằng Next.js + Tailwind của dự án. Không chép mã nguồn, hình minh hoạ 3D, logo,
ảnh đại diện hay tên thương hiệu của mẫu đó.

Trước đó (2026-12-16) giao diện theo Figma community "Sales Dashboard" (tối, vàng). Ảnh cũ: `docs/screenshots/dashboard.jpg`,
`docs/screenshots/2026-12-25-ui-before-*.png`.

## Nơi đặt token

- `frontend/src/app/globals.css`: biến màu `--c-*` (`:root` = **tối, mặc định**; `[data-theme="light"]` = sáng)
  và khối `@theme inline` ánh xạ sang lớp Tailwind (`bg-surface`, `text-muted`, `bg-primary/15`...).
- `frontend/src/styles/tokens.ts`: `palette` (giá trị hex của 2 giao diện) + `tokens.color` (trỏ tới biến CSS, dùng cho biểu đồ).

Hai nơi phải khớp. Component không được hard-code màu mới (trừ lớp phủ ảnh/video `bg-black/60 text-white`).

## Giao diện sáng / tối

- Mặc định **tối**. Nút mặt trời / mặt trăng trên thanh trên đổi giao diện, nhớ trong `localStorage["reelaff.theme"]`.
- Một đoạn script nhỏ trong `<head>` đặt `data-theme` trước khi vẽ trang → không nháy màu khi tải.
- Code: `frontend/src/components/layout/theme.ts`.

## Bảng màu

| Token | Tối | Sáng | Dùng cho |
|-------|-----|------|----------|
| background | #0E1525 | #F4F7FB | nền trang |
| surface | #172036 | #FFFFFF | thẻ, thanh bên |
| surface-2 | #212C45 | #EEF2F8 | ô nhập, nút phụ, hàng nhấn |
| border | #26324D | #E3E9F1 | viền thẻ, bảng |
| primary | #4DB5FF | #0F63B5 | nút chính, mục menu đang chọn, đường biểu đồ chính |
| on-accent | #06121F | #FFFFFF | chữ trên nền primary (≥ 4.5:1) |
| text | #E8EEF7 | #111C2D | chữ |
| muted | #96A3BA | #5E6E82 | chữ phụ (≥ 4.5:1 trên surface) |
| violet | #9B8AFB | #5638D4 | đường biểu đồ phụ, "Đang dựng" |
| mint | #2DD4BF | #08665C | "Đã duyệt", KPI hoa hồng |
| amber | #F7B84B | #7A4F00 | "Chờ duyệt" |
| green | #4ADE80 | #06724D | "Đã đăng", xu hướng tăng |
| danger | #FF6B81 | #B92849 | lỗi, xu hướng giảm |

Ô icon và viên trạng thái dùng màu nhạt `bg-<màu>/15` + chữ cùng màu. Màu chữ ở giao diện sáng được làm đậm để chữ trên nền nhạt /15 vẫn ≥ 4.5:1 (đã quét tự động 13 trang, cả 2 giao diện, 2026-12-25).

## Chữ

**Be Vietnam Pro** (`next/font/google`, subset `vietnamese`) — đủ dấu tiếng Việt. Cỡ: tiêu đề trang 20px (600),
tiêu đề thẻ 18px (600), số KPI 28px (700), chữ thường 14px, chữ phụ 12–14px.

## Bố cục (đã dựng)

- **Thanh bên** 264px, nền surface, mặc định mở rộng: logo, nút "Tạo video mới" dạng viên thuốc, menu chia nhóm
  (Tạo video / Kho & đăng / Tài nguyên) với tiêu đề nhóm đậm; mục đang chọn = nền primary nhạt + chữ primary.
  Thu gọn còn 88px (chỉ icon, tên ở tooltip), lựa chọn được nhớ. Điện thoại: ngăn kéo.
- **Thanh trên** 72px, dính, mờ nền: tiêu đề trang (trái), ô tìm sản phẩm, nút sáng/tối, tài khoản.
- **Thẻ** bo 24px, viền `border`, đổ bóng `--shadow-card` (sáng: `0 1px 4px rgb(133 146 173 / .2)`), đệm 20–24px.
- **Tổng quan**: thẻ chào (3 số nhỏ: chờ duyệt, đã lên lịch, đã đăng tuần này) + biểu đồ vùng "Sản lượng video"
  14 ngày → 3 việc chính → checklist / nhắc kết nối → 4 KPI (icon nhạt, % xu hướng so với 30 ngày trước, chỉ
  hiện khi kỳ trước có số liệu) → Sản phẩm nổi bật (ảnh thật) + Lịch đăng sắp tới (dòng thời gian + lịch tháng)
  → Hoa hồng & đơn hàng + thống kê nhanh → Reels tuần này + Video gần đây.
- Không có số liệu giả: thiếu dữ liệu thì hiện trạng thái trống có nút dẫn tới việc cần làm.

## Thẻ và nút (quy tắc)

- **Chữ trong nút không bao giờ xuống dòng** (`whitespace-nowrap`). Thiếu chỗ thì rút gọn nhãn ("Tiến trình"),
  đổi sang nút biểu tượng có `aria-label` + `title`, hoặc chuyển nút phụ vào menu "⋯".
- Danh sách thẻ dùng `CardGrid` (`components/ui/CardActions.tsx`): `repeat(auto-fill, minmax(260px, 1fr))`, thẻ cao bằng nhau.
- Chân thẻ dùng `CardActions`: hàng 1 tối đa 2 nút chính chia đều (`grid-cols-2`, cao 36px), hàng 2 các nút biểu tượng
  chia đều một hàng (cao 32px). Chân thẻ luôn sát đáy (`mt-auto`).
- Tiêu đề thẻ tối đa 2 dòng, dòng phụ 1 dòng (`truncate`), hàng trạng thái + ngày không xuống dòng.
- Máy quét bố cục báo `WRAP` khi chữ một nút chiếm hơn 1 dòng; mọi trang phải sạch ở 1920 → 390, sáng và tối.

## Còn cần kiểm lại

- Hộp thoại ít dùng (xác nhận xoá, chọn cảnh nền) chưa quét tương phản tự động.
- Icon dùng lucide-react.
