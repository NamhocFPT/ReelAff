# Phiên 2026-12-25 — Giao diện kiểu analytics, sáng/tối

- **Người/AI thực hiện:** Claude (theo yêu cầu "dựa trên live demo materialm-nuxt…/dashboards/analytics cải thiện UI")
- **Mục ROADMAP liên quan:** Giao diện kiểu analytics (2026-12-25)

## Kế hoạch đầu phiên

- Kiểm việc dở hôm qua (không có: cây làm việc sạch, commit cuối 27a763d), bật lại Remotion Studio (3001).
- Khoá Gemini mới của người dùng đã lưu (trạng thái ok 2026-12-24 07:33 UTC). Chạy thật 1 lần "Viết nội dung chính"
  (chủ đề "3 mẹo giữ nồi chiên không dầu bền và sạch"): Gemini viết trong ~35 giây, 4 ý chính có chi tiết cụ thể,
  mẹo, ví dụ, 8 cảnh, caption. Lỗi nhỏ: caption tự đặt tên "Vẹt Vàng" thay vì tên linh vật.
- Xem demo (chụp màn hình bằng trình duyệt headless), rút phong cách, tự dựng lại.

## Đã làm

- Token màu qua biến CSS, 2 giao diện: tối (mặc định, nền xanh đen) và sáng (nền #F4F7FB, thẻ trắng). Nút đổi ở thanh trên,
  nhớ lựa chọn, script trong `<head>` chống nháy.
- Thanh bên: nền surface, mặc định mở rộng, tiêu đề nhóm đậm, mục đang chọn dạng viên thuốc xanh nhạt, logo chuyển màu.
- Thanh trên: tiêu đề trái, ô tìm, nút sáng/tối, tài khoản; cao 72px.
- Thẻ / KPI / viên trạng thái / bảng / biểu đồ (vùng có dải màu, tooltip theo giao diện) đồng bộ; viền chung `border-border`.
- Tổng quan: thẻ chào + biểu đồ sản lượng video 14 ngày, 4 KPI có % xu hướng (chỉ khi kỳ trước có số), Sản phẩm nổi bật
  (ảnh thật), Lịch đăng sắp tới, giữ hoa hồng/đơn, Reels tuần, Video gần đây.
- API `/api/dashboard` thêm: `output`, `upcoming`, `top_products`, `video_status`, KPI "Video đã tạo (30 ngày)", `trend`.

## Quyết định (và lý do)

- Chỉ lấy cảm hứng phong cách; không chép mã, hình 3D, logo, ảnh người hay tên mẫu (mẫu là sản phẩm của WrapPixel).
- Giữ tối làm mặc định như trước; sáng là tuỳ chọn (demo mặc định sáng).
- Primary sáng #1677D6 thay vì xanh tươi của demo để chữ trắng trên nút đạt 4.5:1.
- Không bịa xu hướng: `trend = null` khi 30 ngày trước bằng 0.

## Kết quả test & lint

| Phần | Lệnh | Kết quả |
|------|------|---------|
| backend | `pytest -q` | 226 passed |
| backend | `ruff check` / `ruff format --check` | sạch / 88 files already formatted |
| frontend | `npx vitest run` | 137 passed (31 files) |
| frontend | `npx tsc --noEmit` / `npx eslint src` | sạch / sạch |
| frontend | `npx next build` | OK |

Ảnh: `docs/screenshots/2026-12-25-ui-{before,dark,light}-dashboard-{1440,1366,768,390}.png`,
`2026-12-25-ui-{dark,light}-{videos,queue,auto,settings}-1366.png`, `2026-12-25-ui-light-login-1366.png`,
`2026-12-25-ui-before-videos-1366.png`. Không tràn ngang ở cả 4 cỡ.

## Bổ sung cùng ngày

- Tên linh vật: prompt ghi rõ tên linh vật / người dẫn (từ hồ sơ kênh hoặc nhân vật của chuỗi) và tên Fanpage;
  `fix_names` sửa sau khi AI viết (vd. "Vẹt Vàng" → "Vẹt", "Theo dõi Vẹt Vàng" → "Theo dõi Vẹt Biết Hết") cho mở đầu,
  ý chính, ví dụ, mẹo, lời đọc theo cảnh và caption. Test: `test_fix_names_*`, `test_ai_main_prompt_names_host_*`.
- Rà giao diện sáng: quét tương phản tự động 13 trang (trình chỉnh sửa, phân cảnh, tổng quan, hàng đợi, tự động, cài đặt,
  nhân vật, sản phẩm, báo cáo, ý tưởng, video tự do, thư viện, hướng dẫn) ở cả 2 giao diện. Làm đậm màu chữ nhấn ở giao
  diện sáng, đổi thẻ hoa hồng ở Báo cáo sang kiểu thẻ chung, sửa chữ phụ mục cài đặt đang chọn. Kết quả: 0 chỗ dưới 4.5:1.
- Backend 228 passed.

## Vấn đề còn mở

- Hộp thoại ít dùng chưa quét tương phản tự động.
