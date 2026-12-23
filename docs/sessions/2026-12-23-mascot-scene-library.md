# 2026-12-23 — Linh vật vẹt, thư viện mẫu cảnh, cảnh nền Pexels/Pixabay

Chủ dự án chọn "Cả hai": làm linh vật + mẫu cảnh trước, sau đó thêm cảnh nền Pexels/Pixabay làm lớp phụ.
Học ý tưởng từ MoneyPrinterTurbo (MIT): tìm video kho theo từ khoá. Không chép code, vì repo đó
dùng Python/MoviePy, còn ReelAff dựng bằng Remotion.

## Đã làm
- **Linh vật** (`video/src/mascot/`): vẹt SVG tự vẽ, chia lớp đuôi/thân/cánh/đầu/mắt/mỏ/mào.
  - Cử động: nhún, chớp mắt, mỏ mấp máy theo mốc từ của lời đọc.
  - 8 tư thế: đứng yên, vẫy, chỉ trái/phải/xuống, giơ cánh, ngạc nhiên, suy nghĩ.
  - Các hàm thuần trong `pose.ts`, có test riêng.
- **Mẫu cảnh** (`ReviewNhanh/scenes.tsx`): hook, van_de, san_pham (zoom/parallax + giá), so_sanh,
  diem_noi_bat, cta, classic.
  - Dòng công khai tiếp thị liên kết vẫn luôn hiện. Không có logo Shopee.
  - Cảnh nền dùng `Html5Video`, không dùng `OffthreadVideo`: proxy localhost của Remotion lỗi trên Windows có IPv6. Video được nhúng data URL như audio.
- **Backend**
  - `Scene.template / pose / bullets_json / background_id`.
  - Bảng `BrandKit` lưu theo tài khoản. Bảng `StockAsset` lưu tác giả, nguồn, giấy phép.
  - Migration nhỏ: Enum lưu theo TÊN.
  - Chia cảnh tự gán mẫu: cảnh đầu = Mở đầu, cảnh cuối = Kêu gọi; cảnh giữa chọn theo nội dung (danh sách → Điểm nổi bật, trước/sau → So sánh, nỗi khó chịu → Vấn đề). Claude cũng trả `template` + `bullets`.
  - Chỉ đổi phần hình (mẫu, tư thế, ý, cảnh nền, chữ...) thì **giữ giọng đọc**, chỉ dựng lại ảnh xem trước. "Tạo lại cảnh này" thì đọc giọng mới.
  - `/api/brand`.
  - `/api/stock/*`: gợi ý từ khoá (Claude, không có khoá thì dùng bảng từ), tìm kiếm, chọn cảnh nền. Khi chọn, backend lấy lại mục theo id và chỉ tải từ máy chủ của kho; giới hạn 25 MB; file đã tải được dùng lại. Có ghi công trong `Video.caption`.
  - Khoá Pexels/Pixabay đi qua `integrations` (chỉ cần key, mã hoá, che, có "Kiểm tra kết nối").
- **Frontend**
  - Cài đặt: "Bộ nhận diện" (tên, 2 màu, bộ màu gợi ý, bật/tắt, vẹt xem trước cử động), "Kho cảnh nền".
  - Phân cảnh: chọn mẫu cảnh có ảnh thu nhỏ (`public/templates/*.png`, dựng bằng Remotion), tư thế, ô Trước/Sau hoặc 3 ý, khung chọn cảnh nền.
  - Trang `/library` "Thư viện cảnh": Remotion Player xem trước trực tiếp, sửa chữ mẫu, dùng màu vẹt của tài khoản.
  - Alias `@video/*`; react/remotion/zod luôn lấy bản của frontend (`next.config.ts`, `vitest.config.mts`).

## Kiểm tra
- Backend 137 pass (HTTP Pexels/Pixabay giả lập), frontend 71 pass, video 23 pass.
- ruff/eslint/tsc sạch, `next build` xanh.
- Thử thật trên trình duyệt:
  - Đổi bộ nhận diện thành "Vẹt Xanh" → sản phẩm thủ công → chia 4 cảnh (tự ra Mở đầu / Vấn đề / Điểm nổi bật / Kêu gọi) → đổi tư thế cảnh 2 thành vẫy và sửa ý 2 → giọng VieNeu → MP4 14,6 s.
  - Ảnh: `docs/screenshots/2026-12-23-mascot-video.png`.
  - Đã xoá tài khoản và file thử.
- Cảnh nền video: đã dựng ảnh tĩnh bằng CLI với clip thật làm nền (data URL). **Chưa thử với API key thật** vì chủ dự án chưa có key.

## Việc tiếp theo
- Nhập API key Pexels hoặc Pixabay (miễn phí) rồi thử chọn cảnh nền trên trình duyệt.
- Cân nhắc nhạc nền royalty-free và hiệu ứng chuyển cảnh giữa các mẫu.
