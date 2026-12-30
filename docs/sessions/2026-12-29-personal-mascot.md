# Phiên 2026-12-29 — Dựng mascot cá nhân theo page-mascot

- **Người/AI thực hiện:** Gemini (theo yêu cầu chủ dự án)
- **Mục ROADMAP liên quan:** Cải thiện trải nghiệm trang Tổng quan (ngoài checklist ROADMAP chính)

## Kế hoạch đầu phiên

- Cài skill `nilbuild/page-mascot` (`page-mascot`).
- Dựng 2 bảng sprite 3×3 (9 hướng đầu + 9 biểu cảm) từ ảnh chân dung của chủ dự án, tách nền xanh và kiểm tra độ lệch khung hình bằng pipeline `mascot.py`.
- Đưa component `<Mascot />` lên đầu trang Tổng quan (`DashboardView.tsx`).

## Đã làm

- Cài `page-mascot` ở mức global (`~\.agents\skills\page-mascot`).
- Vẽ bảng `directions` và `reactions` bằng `image-generator` (nền `#00FF00`), tách nền bằng `key.py` và dựng atlas bằng `mascot.py me --skip-generate --dest frontend/public/mascots`:
  - `frontend/public/mascots/me-directions.webp` (211 KB)
  - `frontend/public/mascots/me-reactions.webp` (214 KB)
  - Ảnh nguồn giữ tại `characters/me/directions.png` và `characters/me/reactions.png`.
- Tạo `frontend/src/components/mascot/Mascot.tsx` (thêm `"use client"` và guard `window.matchMedia?.(...)` cho SSR/jsdom) và gắn vào đầu thẻ chào trong `frontend/src/features/dashboard/DashboardView.tsx`.
- Thêm test `frontend/src/components/mascot/Mascot.test.tsx`.

## Quyết định (và lý do)

- Chép `mascot.tsx` vào `frontend/src/components/mascot/Mascot.tsx` thay vì cài thêm package `page-mascot` để tuân thủ quy ước không thêm dependency mới trong `CLAUDE.md`.
- Đặt mascot ở đầu thẻ chào trên trang Tổng quan (`/`) để người dùng thấy ngay khi mở app và có khoảng trống xoay đầu theo con trỏ chuột.

## Kết quả test & lint (dán số liệu chính xác)

| Phần | Lệnh | Kết quả |
|------|------|---------|
| `page-mascot` verify | `mascot.py me --skip-generate --dest frontend/public/mascots` | shift `0.00 px`, overlap `94.8%`, palette `81.5%`, width change `1.7%` |
| frontend test | `npx vitest run src/components/mascot/Mascot.test.tsx src/features/dashboard/DashboardView.test.tsx` | 2 files passed, 4 tests passed |
| frontend lint | `npm run lint` (`eslint .`) | sạch (exit 0) |
| static assets | HTTP GET `/mascots/me-directions.webp`, `/mascots/me-reactions.webp` | 200 / 200 |

## Vấn đề còn mở

- Không có. Nếu muốn đưa mascot sang các trang khác hoặc vào Topbar/AuthLayout, chỉ cần render `<Mascot />` dùng lại 2 file WebP trong `frontend/public/mascots/`.

## Bước tiếp theo (cho phiên sau)

1. Mở http://localhost:3000 và di chuột / bấm thử vào mascot ở góc trái lời chào trên trang Tổng quan.
