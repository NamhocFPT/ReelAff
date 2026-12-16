# Phiên 2026-12-16 — Khởi chạy dự án + giao diện theo Figma

- **Người/AI thực hiện:** Claude Code
- **Mục ROADMAP liên quan:** Phase 0 — "Đối chiếu UI với Figma"

## Kế hoạch đầu phiên

- Chạy backend (:8000), frontend (:3000), Remotion Studio (:3001) và kiểm tra từng cái.
- Đổi giao diện frontend sang theme tối của Figma "Sales Dashboard (Community)" (bảng màu khung "Typo").

## Đã làm

- Khởi chạy 3 dịch vụ: `/health` 200, cả 8 trang dashboard 200, Studio 200.
- Token mới (`tokens.ts` + `@theme`): nền #161717, card #242424, phụ #2B2C2C, nhấn vàng #FAD85D, chữ trắng; màu phụ mint/lilac/violet/amber/green.
- Sidebar chỉ icon 100px; Topbar pill search + tiêu đề giữa + người dùng; nút `Button`/`Select` dùng chung.
- Trang Tổng quan dựng lại theo bố cục Figma (3 KPI, biểu đồ đường 2 trục, lịch tháng có tuần tô vàng,
  biểu đồ cột tuần, bảng bài đăng, cột phải: biểu đồ tròn, chỉ số, thanh tiến độ).
- `StatusBadge` thành chữ màu có chấm (theo Figma). Các trang khác tự theo theme qua Card/DataTable.
- Font Be Vietnam Pro thay Poppins (lý do trong `docs/DESIGN.md`).
- Tắt animation biểu đồ tròn (trong tab nền animation bị kẹt ở góc 0 → hiện trống).
- Ảnh chụp: `docs/screenshots/dashboard.jpg` (khung 1600×1200, lưu dạng 800×600).

## Kết quả test & lint

| Phần | Lệnh | Kết quả |
|------|------|---------|
| frontend | `npm test` | 5 files, 9 tests passed |
| frontend | `npm run lint` / `npm run typecheck` | sạch / sạch |
| frontend | `npm run build` | OK, 10 route tĩnh |

## Vấn đề còn mở

- Màu "ước lượng" cần kiểm lại bằng Figma Dev Mode.
- (Đã xử lý ở phiên 2026-12-16-auth-integrations: có `/api/dashboard`, bỏ dữ liệu mẫu.)

## Bước tiếp theo

1. Endpoint `/api/dashboard` ở backend, tắt dữ liệu mẫu.
2. Phase 1: pipeline CLI sản phẩm → kịch bản → TTS → phụ đề → render.

## Bổ sung: đọc Shopee Affiliate Open API

- Trang `affiliate.shopee.vn/open_api/home` cần đăng nhập; đã đọc Explorer V2 công khai thay thế.
- Ghi chú đầy đủ 7 query + 2 mutation, quy ước 5 Sub ID, báo cáo 2 tầng: `docs/SHOPEE_OPEN_API.md`.
- Xác nhận công thức chữ ký bằng ví dụ cURL chính thức → thêm test; `search()` escape keyword an toàn.
- Backend: `uv run pytest` 29 passed, ruff sạch.
