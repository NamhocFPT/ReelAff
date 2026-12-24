# Phiên 2026-12-24 — Giai đoạn 1: AI Gemini/Claude, thư viện nhân vật, tự động tạo video

- **Người/AI thực hiện:** Claude (theo yêu cầu của chủ dự án)
- **Mục ROADMAP liên quan:** "Nâng cấp lớn (yêu cầu 2026-12-24)" — GĐ1

## Kế hoạch đầu phiên

- Khởi chạy backend/frontend/Remotion Studio; kiểm tra bí mật rồi đẩy 12 commit lên main (đã được duyệt).
- GĐ1: lớp nhà cung cấp AI, thư viện nhân vật + chuỗi, luồng tự động một lần bấm, bắt buộc ảnh sản phẩm thật.

## Đã làm

- `ai/llm.py`: `GeminiLLM` (google-genai, `response_json_schema`, kiểm tra bằng Pydantic, thử lại tối đa 3 lần khi sai JSON; 429 -> chờ nếu ≤ 20 giây, không thì đổi sang model nhẹ, vẫn hết thì báo "Đã chạm giới hạn miễn phí của Gemini, thử lại sau X giây"; 404 -> model dự phòng) và `ClaudeLLM`. Ý tưởng, kịch bản, chia cảnh, gợi ý từ khoá đều chạy qua lớp này.
- Cài đặt > Kết nối: thẻ "AI viết nội dung" (Tự động / Gemini / Claude, đang dùng gì, lưu ý gói miễn phí + 18 tuổi), thẻ khoá Gemini (mã hoá, che, Kiểm tra kết nối, link aistudio.google.com/apikey).
- `characters.py` + trang `/characters`: nhiều nhân vật (vẹt, mèo, cún, cú, gấu, robot nhỏ, mây; 7 phụ kiện; 4 biểu cảm; tính cách, câu cửa miệng, giọng preset), xem trước cử động thật, người dẫn mặc định, lưu trữ. Vẹt + Mây của kênh tự chuyển thành 2 nhân vật đầu tiên. Đổi Bộ nhận diện thì người dẫn mặc định đổi theo.
- Chuỗi video: nhân vật, bối cảnh, câu mở/kết, chủ đề; tập mới tự đánh số, tiêu đề "Chuỗi · Tập N: …".
- `video/src/mascot/Character.tsx`: vẽ mọi loài từ thông số (không ảnh AI) — cùng thông số cho cùng hình ở mọi tập.
- `auto.py` + trang `/auto`: một lần bấm chạy 9 giai đoạn, AI xếp hạng ý tưởng, chế độ AUTO đổi chỗ [ĐIỀN TRẢI NGHIỆM THẬT] thành câu hỏi cho người xem, bỏ câu xưng "mình đã dùng", bỏ câu cần kiểm tra thông tin. Dừng ở Chờ duyệt (không đăng). Huỷ, chạy tiếp, tự chạy tiếp sau khi khởi động lại; cảnh lỗi tự thử lại 1 lần. Gemini chạm giới hạn thì dùng mẫu có sẵn và ghi rõ lý do.
- Ảnh thật: sản phẩm không có ảnh (Shopee hoặc tải lên) bị chặn (422 + thông báo). Cảnh sản phẩm/so sánh/CTA dùng ảnh thật, nhân vật đứng cạnh.
- Sửa sau khi thử thật: tạo trùng nhân vật mặc định khi trang gọi nhiều API cùng lúc (khoá + kiểm tra lại); người dẫn khác Vẹt giờ nói tên mình trong câu mở/kết; trang Tự động tràn ngang trên điện thoại.

## Quyết định (và lý do)

- Model Gemini mặc định `gemini-3.8-flash`, dự phòng `gemini-3.5-flash-lite` (cấu hình được trong .env) — tài liệu chưa rõ model nào có gói miễn phí nên có sẵn đường lui.
- Thứ tự "Tự động": Gemini trước (miễn phí), không có thì Claude, không có nữa thì mẫu có sẵn.
- Chế độ tự động không bao giờ viết trải nghiệm ngôi thứ nhất — biến thành câu hỏi để không bịa.

## Kết quả test & lint

| Phần | Lệnh | Kết quả |
|------|------|---------|
| backend | pytest | 199 passed |
| backend | ruff check / format --check | sạch |
| frontend | vitest | 120 passed (26 file) |
| frontend | eslint / tsc / next build | sạch / sạch / build xong |
| video | vitest / tsc | 28 passed / sạch |
| thử thật | tài khoản tạm, mẫu có sẵn (chưa có khoá Gemini) | 1 video tự động từ sản phẩm có ảnh: 200 giây tới Chờ duyệt; ảnh khung hình ở docs/screenshots/2026-12-24-auto-video-frames.png |

## Giai đoạn 2 — tạo hàng loạt (cùng ngày)

- API `/api/auto/batches`: tạo lô (≤ 20 mục, bỏ trùng, sản phẩm không ảnh bị bỏ qua kèm lý do), danh sách/chi tiết lô, huỷ phần chưa xong (video đang dựng để dựng nốt), duyệt cả lô hoặc duyệt & xếp lịch vào khung giờ vàng còn trống theo giới hạn Reel/ngày + khoảng cách (video thiếu link tiếp thị thì báo, không xếp). Không đăng ngay.
- Trang `/auto?tab=batch`: chọn nhiều sản phẩm có ảnh + nhiều chủ đề (mỗi dòng một chủ đề), chuỗi dùng chung, bảng các lô tự cập nhật, hộp xác nhận trước khi xếp lịch.
- Test: backend 203 passed, frontend 123 passed. Thử thật: lô 3 video (2 sản phẩm + 1 chủ đề, 1 sản phẩm không ảnh bị bỏ qua) xong sau 7 phút; duyệt & xếp lịch: 2 video vào 20:00 hôm nay và 11:30 ngày mai, 1 video báo thiếu link tiếp thị.

## Cảnh nền Pixabay/Pexels tự động (cùng ngày, theo phản hồi "kết nối mà không kéo được gì về")

- Kiểm tra với khoá Pixabay thật của chủ dự án: API tìm video/ảnh bình thường (cả từ khoá tiếng Việt). Nguyên nhân người dùng không thấy gì: cảnh nền chỉ được chọn tay trong khung "Chọn cảnh nền" của từng cảnh, chưa có chọn tự động; từ khoá gợi ý khi không có AI thường chỉ là "lifestyle".
- `stock/auto_pick.py`: tự chọn cảnh nền cho các cảnh không lấy ảnh sản phẩm làm trọng tâm, không trùng clip trong một video, tải về máy (không hotlink), ghi công vào mô tả. Pixabay: lưu tạm kết quả tìm 24 giờ (theo yêu cầu của Pixabay), safesearch.
- "Tự chọn cảnh nền" (Tự động / Pixabay / Pexels / Tắt) ở Tự động tạo video, Hàng loạt và Chuỗi; nút "Tự chọn cảnh nền cho tất cả cảnh" ở trang Phân cảnh (`POST /api/videos/{id}/auto-backgrounds`); ghi chú ở Cài đặt → Video và gợi ý trong thẻ cảnh.
- Bảng từ Việt → Anh thêm ~40 cụm; dùng chủ đề video làm gợi ý cho video tự do.
- Thử với khoá thật trên tài khoản tạm (khoá chép dạng mã hoá, không giải mã/in ra; đã xoá cùng tài khoản và 7 file tải về): nút chọn 4/4 cảnh; video tự động có nền 3/3 cảnh, dựng xong sau 251 giây. Khung hình: docs/screenshots/2026-12-24-bg-video-frames.png.
- Test: backend 208 passed, frontend 124 passed.

## Giai đoạn 3: trình chỉnh sửa video (`/videos/{id}/edit`)

- Bố cục: khung xem trước Remotion Player (dùng URL nội bộ thay data URL, `GET /api/videos/{id}/editor-props`), bảng chỉnh cảnh, dòng thời gian (khối cảnh theo thời lượng, vạch phát, kéo thả đổi thứ tự, hàng nhạc nền).
- Sửa được: chữ trên màn hình, lời đọc, mẫu cảnh, tư thế, thời lượng (không ngắn hơn giọng đọc), nhãn dán chữ/emoji (tối đa 4, vị trí/cỡ), cảnh nền, nhân bản/tách/gộp/xoá/dời cảnh, nhạc nền của người dùng (MP3/WAV/M4A/OGG ≤15 MB) + âm lượng. Sửa chữ/nhãn hiện ngay trên xem trước trước khi lưu.
- Phím tắt: Space phát/dừng, ←/→ chọn cảnh, Ctrl+D nhân bản, Delete xoá (có hỏi lại).
- "Lưu & dựng lại" (`POST /api/videos/{id}/rebuild`): coi như người dùng duyệt nội dung đã sửa; chỉ tạo lại cảnh đã đổi (đổi phần hình giữ giọng đọc), worker `rebuild.advance_rebuilds` dựng video khi mọi cảnh xong. Video về Chờ duyệt, không tự đăng.
- Lỗi tìm ra khi thử thật và đã sửa: (1) nhạc nền làm Remotion lỗi ECONNREFUSED ::1 trên Windows -> nhúng nhạc dạng data URL như giọng đọc; (2) mẫu Vẹt nói/Mẹo… bỏ qua "Chữ trên màn hình" -> chữ người dùng tự viết giờ thắng, chữ tự cắt "…" vẫn dùng câu đầy đủ.
- Thử thật (tài khoản tạm, đã xoá): video 3 cảnh, sửa chữ + 2 nhãn + nhạc, dựng lại 35–41 giây (chỉ cảnh đổi được tạo lại); kiểm tra đuôi video có nhạc (−44 dB so với −91 dB khi không nhạc). Ảnh: docs/screenshots/2026-12-24-editor-*.png.
- Test: backend 215, frontend 130, video 33.

## Giai đoạn 4: cải tổ giao diện

- Trang chủ: 3 thẻ lớn "Tạo 1 video" (/auto), "Tạo hàng loạt" (/auto?tab=batch), "Tiếp tục video dở" (3 video nháp/lỗi/bị trả lại/đang dựng mới nhất, mở thẳng trình chỉnh sửa; đếm video chờ duyệt -> Hàng đợi đăng). `features/home/QuickStart.tsx`.
- Menu: nút vàng "Tạo video mới" trên cùng; 3 nhóm Tạo video (Tự động, Video tự do, Ý tưởng) / Kho & đăng (Kho video, Hàng đợi đăng, Báo cáo) / Tài nguyên (Sản phẩm, Nhân vật & chuỗi, Thư viện cảnh). Tiêu đề trang con: Phân cảnh, Chỉnh sửa video, Tạo video.
- Phím tắt toàn app (`components/layout/Shortcuts.tsx`): N tạo 1 video, B hàng loạt, H tổng quan, V kho video, Q hàng đợi, / tìm sản phẩm, ? bảng phím tắt; không bắt phím khi đang gõ hay khi có hộp thoại.
- Rà 13 trang ở 1440px và 390px (tài khoản tạm, đã xoá): không tràn ngang, không lỗi trang, không nút thiếu nhãn. Ảnh: docs/screenshots/2026-12-24-ui-*.png.

## Vấn đề còn mở

- Chưa thử với khoá Gemini thật (chủ dự án chưa lưu khoá).
- uv.lock chưa cập nhật google-genai (cài bằng pip vào .venv; cần `uv lock`).

## Bước tiếp theo (cho phiên sau)

1. GĐ2: tạo hàng loạt.
2. GĐ3: trình chỉnh sửa video trong trình duyệt.
3. GĐ4: cải tổ giao diện.
