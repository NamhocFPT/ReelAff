# Phiên 2026-12-16 — Tài khoản, gắn khoá API, bỏ dữ liệu mẫu, nâng giao diện

- **Người/AI thực hiện:** Claude (theo yêu cầu của chủ dự án)
- **Mục ROADMAP liên quan:** Phase 3 (tài khoản, kết nối Shopee/Facebook, nối frontend thật), Phase 4 (báo cáo 2 tầng)

## Kế hoạch đầu phiên

- Bỏ dữ liệu mẫu / mock khỏi code chạy thật; trang hiện trạng thái trống + skeleton.
- Đăng ký, đăng nhập; Cài đặt: hồ sơ, đổi mật khẩu, gắn khoá Facebook Page + Shopee Affiliate.
- Dùng tài liệu `docs/SHOPEE_OPEN_API.md` để làm tìm sản phẩm, tạo link Sub ID, báo cáo tạm tính / đã đối soát.
- Lazy loading + animation, tôn trọng prefers-reduced-motion.

## Đã làm

- **Backend**
  - `security.py`: băm scrypt, token phiên, Fernet, `mask()`, `LoginRateLimiter`.
  - `api/auth.py`: register/login/logout/me, hồ sơ, đổi mật khẩu (thu hồi phiên khác).
  - `api/integrations.py`: lưu/xoá/kiểm tra khoá theo tài khoản; Shopee kiểm tra bằng `productOfferV2(limit:1)`,
    Facebook bằng `GET /{page-id}?fields=id,name`.
  - `api/shopee.py`: tìm offer, lưu sản phẩm, tạo short link với 5 Sub ID.
  - `api/reports.py`: đồng bộ `conversionReport` / `validatedReport` (lấy liền các trang scrollId), tổng hợp, `/api/dashboard`.
  - Bảng mới: `User`, `AuthSession`, `Integration`, `Conversion`; `Product` có thêm `user_id`, hoa hồng, đã bán, sao, link.
  - Xoá `MockProductSource`, `MockScriptGenerator`, `MockTTS` khỏi `src/`; bộ giả lập chuyển vào `tests/fakes.py`.
  - DB cũ (bảng trống, schema cũ) chuyển sang `backend/backups/reelaff-2026-12-16-truoc-dang-nhap.db`.
- **Frontend**
  - Nhóm route `(auth)` (/login, /register) và `(app)`; `src/proxy.ts` chặn trang khi chưa đăng nhập.
  - Next rewrite `/api/*` → backend (cookie cùng origin, không cần CORS).
  - Xoá `lib/sample-data.ts`; mọi trang tải dữ liệu thật qua `useApi`, có skeleton, trạng thái trống, lỗi "Chưa kết nối".
  - Cài đặt: thẻ kết nối (chỉ hiện ••••1234), Lưu & kiểm tra, Kiểm tra kết nối, Gỡ kết nối; hồ sơ; đổi mật khẩu.
  - Sản phẩm: tìm Shopee (sắp xếp hoa hồng/bán chạy/giá, Top bán chạy, phân trang), ảnh `next/image` lazy,
    lưu sản phẩm, tạo/chép link aff với Sub ID.
  - Báo cáo: thẻ tạm tính vs đã đối soát, đồng bộ theo số ngày, nhập theo validationId, bảng Sub ID, trạng thái đơn.
  - Topbar: người dùng thật + menu đăng xuất; ô tìm kiếm chuyển sang trang Sản phẩm.
  - Biểu đồ Recharts tách bundle bằng `next/dynamic`; `loading.tsx`; animation CSS (fade-up lần lượt, hover nổi,
    skeleton shimmer, số chạy, thanh chỉ mục sidebar) và tắt khi người dùng chọn giảm chuyển động.

## Quyết định (và lý do)

- **Phiên lưu trong DB (token ngẫu nhiên, lưu SHA-256) thay vì JWT:** công cụ chạy 1 máy, cần đăng xuất/đổi mật khẩu
  có hiệu lực ngay; không cần thêm thư viện JWT.
- **scrypt (thư viện chuẩn Python)** thay vì argon2/bcrypt: đủ mạnh, không thêm phụ thuộc biên dịch trên Windows.
- **Fernet** cho khoá API; thiếu `ENCRYPTION_KEY` thì tự tạo `backend/data/encryption.key` (gitignored) để chạy được ngay.
- **Đường dẫn tiếng Anh** (/login, /register, /settings) cho khớp các trang có sẵn; giao diện vẫn tiếng Việt.
- **BACKEND_URL mặc định 127.0.0.1**: Node phân giải `localhost` thành `::1` trong khi uvicorn chỉ nghe IPv4.
- Không thêm script seed dữ liệu: yêu cầu là dọn sạch dữ liệu giả; dữ liệu giả chỉ nằm trong test.
- Tách `utmContent` thành Sub ID bằng dấu `-` là **giả định**; cần kiểm lại khi có dữ liệu Shopee thật.

## Kết quả test & lint

| Phần | Lệnh | Kết quả |
|------|------|---------|
| backend | `uv run pytest` | 56 passed |
| backend | `uv run ruff check .` / `ruff format --check .` | sạch |
| frontend | `npm test` | 8 file, 23 test passed |
| frontend | `npm run lint` / `npm run typecheck` | sạch |
| frontend | `npm run build` | OK, 12 route + proxy |
| thủ công | đăng ký → Cài đặt → Tổng quan → Sản phẩm (chưa kết nối) trên trình duyệt | OK; tài khoản thử đã xoá |

## Vấn đề còn mở

- Chưa thử Shopee/Facebook với khoá thật (Shopee đang chờ duyệt).
- Rate limit Shopee / mã lỗi chưa rõ (tài liệu sau đăng nhập).
- Chưa có Alembic: thêm cột mới cho DB cũ cần migration (lần này DB trống nên tạo lại).
- Video/Ý tưởng chưa có nút tạo từ giao diện (pipeline Phase 1).

## Bước tiếp theo (cho phiên sau)

1. Khi có App ID/Secret: nhập trong Cài đặt → Kiểm tra kết nối → thử tìm sản phẩm, tạo link, đồng bộ báo cáo; xác nhận `utmContent`.
2. Pipeline Phase 1: từ sản phẩm đã lưu → sinh ý tưởng (Claude) → TTS → phụ đề → render.
3. Alembic migration trước khi có dữ liệu thật.
