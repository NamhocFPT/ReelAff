# Phiên 2026-12-24 — Cải thiện UI/UX theo taste-skill

- **Người/AI thực hiện:** Gemini (theo yêu cầu chủ dự án)
- **Mục ROADMAP liên quan:** Cải thiện trải nghiệm giao diện (ngoài checklist riêng, áp dụng cho `frontend/`)

## Kế hoạch đầu phiên

- Cài đặt bộ skill `Leonxlnx/taste-skill` (`design-taste-frontend` và `taste-copywriting`).
- Rà soát và tinh chỉnh giao diện `frontend/` theo các nguyên tắc về phân cấp thị giác, đối chiếu dữ liệu với hành động, focus accessibility và ngôn ngữ gọn rõ, vẫn tuân thủ chặt `src/styles/tokens.ts` và `globals.css`.

## Đã làm

- Cài đặt `design-taste-frontend` và `taste-copywriting` (global qua `npx skills add`).
- Nền tảng UI (`frontend/src/app/globals.css`, `components/ui/Card.tsx`, `KpiCard.tsx`, `DataTable.tsx`, `Form.tsx`, `features/auth/AuthForms.tsx`):
  - Thêm `:focus-visible` thống nhất với màu `--color-primary`, làm dịu hiệu ứng `lift`.
  - Thêm viền hairline `border-surface-2/80` cho `Card`, hoàn thiện tương tác (`cursor-pointer`, `active:scale-[0.98]`, `focus-visible`) cho `Button` và `SubmitButton`.
  - `KpiCard`: giữ nguyên 3 tông Figma (`mint`, `primary`, `lilac`), chỉnh phân cấp chữ và link `Xem danh sách` có focus ring rõ.
  - `DataTable`: thêm hover highlight từng hàng, header gọn và `tabular-nums` cho cột số.
  - Bỏ emoji dư ở lời chào trang Tổng quan và màn hình Đăng nhập.
- Điều hướng (`components/layout/Topbar.tsx`, `Sidebar.tsx`):
  - Đóng menu tài khoản bằng phím `Escape`, thêm viền ngăn mảnh giữa Sidebar/Topbar và nội dung, nổi bật mục đang chọn và focus ring.
- Trang Tổng quan (`features/dashboard/DashboardView.tsx`):
  - Thêm nút thao tác nhanh ("Tự động tạo video", "Hàng đợi đăng") ngay cạnh lời chào.
  - Chú thích màu cho biểu đồ tròn `StatusPie` ở cột phải để khớp từng lát cắt với trạng thái.
  - Liên kết tên video trong bảng "Chi tiết bài đăng" tới `/videos/[id]`.
- Kho video (`features/videos/VideoLibrary.tsx`) & Hàng đợi đăng (`features/queue/QueueView.tsx`):
  - Thẻ video có viền tương tác, tỷ lệ khung xem trước `16/10`, tách rõ nút chính "Mở tiến trình" khỏi các nút thao tác phụ; thêm nhãn `Từ` / `Đến` cho bộ lọc ngày.
  - Hàng đợi đăng: làm rõ nút chuyển chế độ Danh sách / Lịch, nhấn mạnh ngày hôm nay và `tabular-nums` trên `QueueCalendar`.
- Cập nhật test ở `Topbar.test.tsx` và `DashboardView.test.tsx`.

## Quyết định (và lý do)

- Giữ nguyên bảng màu và 3 thẻ KPI màu sáng trong `tokens.ts` / `docs/DESIGN.md` để không phá thiết kế gốc từ Figma; tập trung vào độ tương phản bề mặt, khoảng cách, trạng thái focus/hover và kết nối hành động.

## Kết quả test & lint (dán số liệu chính xác)

| Phần | Lệnh | Kết quả |
|------|------|---------|
| frontend | `npm test` (`vitest run`) | 27 files passed, 123 tests passed |
| frontend | `npm run lint` (`eslint .`) | sạch (exit 0) |
| frontend | `npm run typecheck` (`tsc --noEmit`) | sạch (exit 0) |
| frontend | `npm run build` (`next build`) | build OK (19 routes) |

## Vấn đề còn mở

- Trước đó server Antigravity khởi động lại nhiều lần làm tiến trình dev server chạy nền (`uvicorn` / `next dev`) bị dừng; cần mở lại nếu muốn xem trực tiếp trên trình duyệt.

## Bước tiếp theo (cho phiên sau)

1. Mở app trên trình duyệt (`http://localhost:3000`) để kiểm tra trực quan các màn hình vừa chỉnh (desktop + mobile) hoặc tiếp tục rà soát chi tiết các trang con (`/auto`, `/ideas`, `/reports`, `/settings`).
