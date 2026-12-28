# Phiên 2026-12-28 — Studio tự động (học từ OpenCreative)

- **Người/AI thực hiện:** Claude (Claude Code, Remote Control)
- **Mục ROADMAP liên quan:** "Studio tự động (yêu cầu 2026-12-28)"; ADR 0002

## Kế hoạch đầu phiên

- Đọc OpenCreative (MIT), lấy ý tưởng, tự viết lại; mỗi giai đoạn: test, quét bố cục, commit cục bộ, không đẩy.

## Đã làm

| GĐ | Nội dung | Commit |
|---|---|---|
| 1 | Lái tự động `/autopilot` | c60b746 |
| 1b | Trình chỉnh sửa nâng cao | 7198034 |
| 2 | Brand DNA (Cài đặt › Thương hiệu) | 0af06c8 |
| 3 | Xưởng nhân vật | 47cfd40 |
| 4 | Sổ chi phí AI (Cài đặt › Kết nối) | 589dfec |
| 5 | Kho tài nguyên `/assets` | 066cb85 |
| 6 | MCP cục bộ cho Claude Desktop (`python -m reelaff.mcp_server`) | 9928ec4 |

Ảnh chụp: `docs/screenshots/2026-12-28-*.png` (tối/sáng, 1440 và 390).

## Quyết định (và lý do)

- Không chép mã OpenCreative; không dùng Supabase/R2/credits/thanh toán.
- Tự động hoá dừng ở "Chờ duyệt": Lái tự động và Claude Desktop không duyệt / xếp lịch / đăng / xoá.
- MCP tự viết JSON-RPC stdio (không thêm gói `mcp`); mã truy cập `ra_…` chỉ lưu băm, chỉ nhận từ
  127.0.0.1, danh sách API cho phép trong `mcp_access.py`; mã không tự tạo/thu hồi mã khác.
- API quản lý mã ở `/api/claude-desktop` vì trên máy này phản hồi của `GET /api/mcp` bị phần mềm chen giữa
  làm hỏng (header chunked nhưng thân không chia khối), kể cả với lỗi 500 có content-length.
- Cài đặt: bố cục 2 cột (menu + nội dung) chuyển từ `md` lên `lg`, vì ở 768px thẻ chỉ còn 196px.
- Sổ chi phí: giá là ước tính theo bảng giá công khai; thử lại trong 6 giờ dùng kết quả đã lưu, lỗi ghi 0đ.

## Kết quả test & lint

| Phần | Lệnh | Kết quả |
|------|------|---------|
| backend | `pytest -q` | 293 passed |
| backend | `ruff check src tests` | All checks passed |
| frontend | `vitest run` / `tsc --noEmit` / `eslint src` | 164 passed (40 tệp) / sạch / sạch |
| video | `vitest run` / `tsc` | 40 passed / sạch |

Quét bố cục 1920/1366/1024/768/390, tối + sáng: không tràn ngang, không nút xuống dòng, không lỗi trang
(nhân vật, chi phí AI, kho tài nguyên, Claude Desktop). Chạy thử MCP thật qua stdio: khởi tạo, 11 công
cụ, xem video / nhân vật / chi phí; gọi đăng bằng mã → 403; sau thu hồi → 401.

## Vấn đề còn mở

- Chưa thử với Claude Desktop thật (máy chưa cấu hình); đã thử bằng client stdio giả lập.
- Các commit sau c32a88f chưa đẩy lên GitHub (cần chủ dự án nhắn đẩy).

## Bước tiếp theo (cho phiên sau)

1. Chủ dự án tạo mã trong Cài đặt, gắn vào Claude Desktop, thử "video nào đang chờ duyệt?".
2. Lái tự động dùng số liệu Reels thật khi đủ dữ liệu.
