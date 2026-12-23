# Phiên 2026-12-23 — Tiến trình quy trình, Kho video, Hàng đợi đăng

- **Người/AI thực hiện:** Claude (theo yêu cầu chủ dự án)
- **Mục ROADMAP liên quan:** Phase 3 — Hàng chờ duyệt, Lịch đăng

## Kế hoạch đầu phiên

- Thanh tiến trình 8 bước trên mỗi video, ghi rõ bước nào bạn làm / tự động, hướng dẫn chi tiết.
- Kho video có tab trạng thái + lọc; Hàng đợi đăng gộp duyệt + lịch, tự đăng tới giờ.

## Đã làm

- Backend:
  - `workflow.py` suy ra 8 bước từ trạng thái video + cảnh.
  - `publishing/schedule.py`: giờ VN, giới hạn/ngày, khoảng cách, gợi ý giờ vàng.
  - `publishing/scheduler.py` + luồng `scheduler_loop` trong `main.py`.
  - `service.py` viết lại: đường dẫn file thật, giới hạn theo từng chủ, commit trước khi bình luận.
  - `api/queue.py`: queue, settings, post caption, schedule/unschedule, publish-now, duplicate/archive/unarchive/delete, workflow, onboarding.
  - Model: Video thêm approved_at, archived, parent_id, publish_attempts, next_attempt_at, publish_error, fb_post_url, post_caption, first_comment_id. BrandKit thêm posts_per_day, min_gap_hours, queue_paused. Cột mới tự thêm khi khởi động.
- Frontend:
  - `features/workflow` (Stepper + nội dung hướng dẫn), `features/videos` (Kho video), `features/queue` (Hàng đợi đăng + lịch tháng), `features/onboarding`, `features/guide`.
  - Hộp xác nhận `ConfirmDialog`.
  - Menu mới: Tạo nội dung / Kho & đăng / Bán hàng, Hướng dẫn + Cài đặt ở cuối.
  - `/review` và `/schedule` chuyển về `/queue`.
- Tài liệu: `docs/USER_GUIDE.md`.
- Ảnh chụp: `docs/screenshots/2026-12-23-workflow-*.png` (1366 và 390).

## Quyết định (và lý do)

- Gộp Hàng chờ duyệt + Lịch đăng thành một trang: một luồng duyệt → lên lịch → tự đăng, ít chuyển trang.
- Lưu giờ hẹn theo UTC, hiển thị và nhận giờ theo Asia/Ho_Chi_Minh (+07:00 cố định).
- Bình luận lỗi không đăng lại Reel (tránh đăng trùng), chỉ ghi lỗi.
- Chưa kết nối Fanpage thì giữ trạng thái “Đã lên lịch” kèm ghi chú, không chuyển “Lỗi”.
- Video đã đăng chỉ lưu trữ, không xoá.
- Kéo thả đổi giờ trên lịch: chưa làm, đổi giờ ở chế độ Danh sách.

## Kết quả test & lint (dán số liệu chính xác)

| Phần | Lệnh | Kết quả |
|------|------|---------|
| backend | `pytest -q` | 180 passed |
| backend | `ruff check` / `ruff format --check` | All checks passed / 70 files formatted |
| frontend | `vitest run` / `eslint src` / `tsc --noEmit` / `next build` | 107 passed / sạch / sạch / build OK |
| video | `vitest run` / `tsc --noEmit` | 25 passed / sạch |

Thử trên trình duyệt với tài khoản tạm:
- Tạo 2 video tự do, đặt trạng thái “đã dựng”, duyệt trên UI, lên lịch.
- Server chặn đúng: quá gần (422), quá khứ (422), caption có link (422).
- Đặt 1 video tới giờ: bộ hẹn giờ ghi “Chờ kết nối Fanpage”, không đăng gì.
- Dữ liệu tạm đã xoá.

## Vấn đề còn mở

- Chưa thử đăng Reels thật lên Fanpage (cần Page token).
- Kéo thả đổi giờ trên lịch.

## Bước tiếp theo (cho phiên sau)

1. Làm lại trang Cài đặt (nhóm mục, mức độ sẵn sàng, lưu từng phần).
2. Kết nối Fanpage thật và thử đăng 1 Reel không công khai.
