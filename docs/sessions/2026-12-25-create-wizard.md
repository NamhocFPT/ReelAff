# 2026-12-25 — Một quy trình "Tạo video"

Yêu cầu: "tối ưu hóa luôn quy trình, hiện tại đang phân mảnh các chức năng trong cùng 1 flow tạo video … tạo video hay tạo
video từ nội dung AI đều là trong quy trình tạo video và được chọn option theo người dùng".

## Trước
Bốn lối vào riêng: Tự động tạo video (`/auto`, có tab Hàng loạt), Video tự do (`/videos/free`), Tạo video sản phẩm
(`/videos/new`), Học từ video mẫu (`/references` → "Dùng trong Video tự do"). Mỗi trang một thanh bước khác nhau.

## Sau
- `/create` (`features/create/CreateWizard.tsx`, `flow.ts`):
  - Bước 1 **Nguồn nội dung**: Từ sản phẩm · Chủ đề tự do · Từ video mẫu · Tiếp tục bản nháp; **Cách làm** (tự làm từng
    bước / tự động 1 bấm); **Số lượng** (1 video / hàng loạt). Luật: hàng loạt ⇒ tự động; video mẫu, bản nháp ⇒ từng bước,
    1 video (nút bị khoá kèm lý do). Cột phải "Bạn đã chọn". Một nút chính **Tiếp tục**.
  - Bước 2 **Nội dung**: thanh tóm tắt + **Sửa lựa chọn**; dùng lại form có sẵn, không lặp code: `CreateVideoForm`
    (sản phẩm), `FreeVideoForm` (chủ đề), `AutoView` (khoá sẵn nguồn, bỏ ô chọn trùng), `BatchView`, `ReferencesView`,
    danh sách video dở.
  - Thanh 8 bước gọn (Nguồn nội dung → Nội dung → Phân cảnh → Giọng & hình → Dựng → Chỉnh sửa → Duyệt → Lên lịch/Đăng);
    bước 3+ tiếp tục ở trang video (thanh bước theo dữ liệu máy chủ). Form nhúng ẩn thanh bước riêng (`embedded`).
  - Lựa chọn lưu trên URL → rời trang / tải lại / dấu trang vẫn giữ; bản nháp video lưu trên máy chủ như cũ.
- Địa chỉ cũ chuyển hướng: `/auto[?product&run&tab=batch]`, `/videos/free`, `/videos/new?product=` → `/create?...`.
- Thanh bên: nhóm Tạo video còn **Tạo video** · Ý tưởng · Video mẫu. Nút "Tạo video mới", phím N/B, trang chủ, Tổng quan,
  Kho video, Sản phẩm ("Tạo video" của từng sản phẩm), "Dùng trong Video tự do", liên kết lần chạy hàng loạt — đều vào `/create`.
- Hướng dẫn trong app + `docs/USER_GUIDE.md` có mục "Một quy trình Tạo video".

## Kiểm tra
- Vitest 145 passed (mới `CreateWizard.test.tsx`: đọc URL + luật, chọn phần bước 2, nút Tiếp tục / Sửa, khoá tuỳ chọn).
  tsc / eslint / build sạch.
- Trình duyệt 1440 tối, 1366 sáng, 768 tối, 390 sáng: không cuộn ngang, nút không xuống dòng; chuyển hướng đúng.
  Ảnh `docs/screenshots/2026-12-25-wizard-*.png`.
