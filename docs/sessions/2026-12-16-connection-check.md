# 2026-12-16 — Sửa lỗi hydration + kiểm tra kết nối API rõ ràng

## Yêu cầu
Sửa lỗi "A tree hydrated but some attributes ... didn't match" (ảnh chụp) và giúp người dùng
nhận ra ngay khoá API đã kết nối được hay chưa.

## Đã làm
- **Hydration:** `suppressHydrationWarning` CHỈ trên `<html>`/`<body>` (tiện ích trình duyệt chèn
  `data-cc-prev-cursor`, `style={cursor}` trước khi React chạy). `CountUp` dùng
  `useSyncExternalStore` (server snapshot cố định). `formatDateTime` cố định `Asia/Ho_Chi_Minh`.
- **Backend `integrations_check.py`:** kết quả `{ok, status ok|warning|error, message, hint, code,
  raw_error, latency_ms, details[], checked_at}`; bảng giải thích lỗi Shopee/Facebook bằng tiếng Việt.
  - `PUT /api/integrations/{p}` kiểm tra TRƯỚC, sai thì không lưu (trừ `force: true`).
  - `POST /api/integrations/{p}/test` thử khoá không lưu; `/check` lưu kết quả vào DB.
  - Facebook: đọc Page + `debug_token` (loại token, quyền, hạn) — thiếu quyền -> `warning`.
  - Lỗi Shopee khi tìm sản phẩm/báo cáo cũng trả 502 `{code, message, raw}` đã giải thích.
- **Migration tối giản** `db.add_missing_columns` (SQLite, chỉ thêm cột NULL) — chạy khi khởi động.
- **SSL trên máy Windows:** httpx dùng `truststore` (kho chứng chỉ Windows). Trước đó mọi gọi Shopee
  lỗi `CERTIFICATE_VERIFY_FAILED` vì phần mềm quét HTTPS. Lỗi SSL có mã riêng `ssl` + hướng dẫn.
- **Frontend:** `HealthBadge` 6 trạng thái, `CheckResultPanel` (cách khắc phục + chi tiết kỹ thuật
  thu gọn), toast, nút "Vẫn lưu khoá này", tự kiểm tra lại khi lần cuối > 24h, chấm trạng thái ở
  icon Cài đặt, `ConnectionBanner` ở Tổng quan / Sản phẩm / Báo cáo. `ConnectionsProvider` dùng chung.

## Phát hiện từ API thật
- App ID không có quyền / chưa duyệt -> Shopee trả `error [10035]: You currently do not have access
  to the Shopee Affiliate Open API Platform` (HTTP 200, trong `errors`). Đã map -> `not_approved`.
- Chưa biết mã lỗi khi Secret sai với App ID ĐÃ duyệt — xác minh khi có khoá thật.

## Kiểm thử
- Backend 81 test; frontend 37 test; eslint, tsc, `next build` sạch.
- Trình duyệt: đăng ký -> nhập khoá giả -> Shopee thật trả 10035 -> hiển thị đúng; tải lại trang
  không còn cảnh báo hydration. Đã xoá tài khoản thử.

## Lưu ý phiên sau
- `uvicorn --reload` trên máy này đôi khi treo khi nhiều file đổi cùng lúc -> khởi động lại.
