# Thiết kế giao diện

## Nguồn

Mẫu yêu cầu: Figma community **"Sales Dashboard (Community)"**
https://www.figma.com/design/yqaCffT8x9LDvcNLJuNpR0/Sales-Dashboard--Community-?node-id=0-1

Phiên khởi tạo (2026-12-16) **không đọc được file Figma** (cần đăng nhập/quyền Figma). UI hiện tại là bố cục
sales dashboard chuẩn: sidebar trái, top bar, thẻ KPI màu nhạt, biểu đồ, bảng dữ liệu.

## Nơi đặt token

- `frontend/src/styles/tokens.ts` — nguồn chuẩn (dùng trong TS, ví dụ màu biểu đồ).
- `frontend/src/app/globals.css` khối `@theme` — biến Tailwind (`bg-primary`, `text-muted`...).

Hai nơi phải khớp. Component không được hard-code màu mới.

## Cần khớp với Figma (đánh dấu `// FIGMA` trong tokens.ts)

| Nhóm | Token | Giá trị tạm |
|------|-------|-------------|
| Màu | primary, primarySoft | #5D5FEF, #EEF0FF |
| Màu | background, surface, border | #FAFBFC, #FFFFFF, #EDF2F6 |
| Màu | text, textMuted | #151D48, #737791 |
| Màu | success, warning, danger, info | #00B69B, #FF947A, #FA5A7D, #3CD856 |
| Màu | kpiTint pink/orange/green/purple | #FFE2E5, #FFF4DE, #DCFCE7, #F3E8FF |
| Màu | bảng màu biểu đồ (6 màu) | xem tokens.ts |
| Chữ | font family | Poppins → Inter → Segoe UI |
| Chữ | thang cỡ chữ xs…xxl | 12/14/16/20/24/32 px |
| Khoảng cách | thang space 1…8 | 4/8/12/16/20/24/32 px |
| Bo góc | sm/md/lg | 8/12/20 px |
| Đổ bóng | card | 0 4px 20px rgba(238,238,238,.5) |
| Bố cục | sidebar width, topbar height | 260px, 88px |
| Icon | bộ icon | lucide-react (đổi nếu Figma dùng bộ khác) |

## Cách đối chiếu khi có quyền Figma

1. Mở file, Dev Mode → lấy biến màu/typography (hoặc dùng Figma MCP / plugin xuất token).
2. Cập nhật `tokens.ts` + `@theme` trong `globals.css`.
3. So từng màn: Sidebar, Topbar, KPI card, chart card, bảng → chỉnh class trong `components/`.
4. Chạy `npm test`, `npm run lint`, `npm run build`; chụp màn hình so sánh, ghi vào session note.
