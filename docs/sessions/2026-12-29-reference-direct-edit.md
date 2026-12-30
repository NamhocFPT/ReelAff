# Phiên 2026-12-29 — Lấy nguyên nội dung video mẫu và tự sửa trực tiếp

- **Người/AI thực hiện:** Antigravity (theo yêu cầu người dùng)
- **Mục ROADMAP liên quan:** Cải thiện luồng dùng video mẫu (`ReferencesView` & `CreateWizard`)

## Kế hoạch đầu phiên

- Kiểm tra mô hình `Reference` và các API dựng video từ lời thoại có sẵn trong backend (`references.py`, `videos.py`).
- Bổ sung chế độ lấy nguyên nội dung từ video mẫu cho phép người dùng chỉnh sửa trực tiếp ngay trong `ApplyPanel`, dùng được cho cả trang Video mẫu (`/references`) và luồng Tạo video (`/create?source=reference&ref=...`).
- Bổ sung cho phép sửa trực tiếp lời đọc và caption ngay trên kết quả sinh ra ở các chế độ `structure` / `remix`.
- Thêm unit test trong `ReferencesView.test.tsx`, chạy lại test + ESLint và ghi session note.

## Đã làm

- Cập nhật `frontend/src/features/references/ReferencesView.tsx` (trong `ApplyPanel`):
  - Thêm chế độ thứ 3 `"direct"` (**"Lấy nguyên nội dung mẫu"**): điền sẵn tiêu đề (`directTitle`), lời thoại gốc (`r.transcript || r.analysis.hook_text`) vào `directScript`, caption (`directCaption`), và tuỳ chọn sản phẩm (`productId`).
  - Hỗ trợ đếm từ / ước lượng giây đọc live, kiểm tra tối thiểu 20 ký tự, phát hiện và xoá nhanh chỗ trống `[...]` (`findSlots`/`removeSlots`), nút **"Khôi phục bản gốc"**, **"Tạo video từ nội dung này"** (`api.createVideo`), **"Dùng lại cảnh quay của tôi"** (khi `r.own_footage`), và **"Mở sang trình soạn chi tiết"** (`DRAFT_KEY` → `/create?source=topic&mode=manual&count=one&step=2`).
  - Thêm nút **"Sửa trực tiếp tại đây"** ở kết quả chế độ `"structure"` và `"remix"` (`editingOut`, `outScriptEdit`, `outCaptionEdit`) để chỉnh sửa lời đọc và caption ngay tại chỗ trước khi tạo video hoặc dùng lại cảnh quay của mình.
- Cập nhật `frontend/src/features/references/ReferencesView.test.tsx`: bổ sung 2 test mới cho luồng `"direct"` và luồng `"Sửa trực tiếp tại đây"`.

## Quyết định (và lý do)

- Tận dụng `POST /api/videos` (`api.createVideo`) và `POST /api/references/{id}/footage-video` (`api.footageVideo`) hiện có thay vì tạo endpoint mới vì backend đã lưu sẵn `r.transcript` và nhận `script`/`caption` tuỳ chỉnh trực tiếp (không cần qua AI rewrite hay chặn trùng lặp khi người dùng chủ động lấy nguyên nội dung).
- Đặt toàn bộ trong `ApplyPanel` vì component này dùng chung cho cả `/references` và `ReferenceStep` trong `/create`.

## Kết quả test & lint (dán số liệu chính xác)

| Phần | Lệnh | Kết quả |
|------|------|---------|
| ReferencesView tests | `npx vitest run src/features/references/ReferencesView.test.tsx` | 1 file passed, 8 tests passed |
| CreateWizard tests | `npx vitest run src/features/create/CreateWizard.test.tsx` | 1 file passed, 8 tests passed |
| frontend lint | `npm run lint` (`eslint .`) | sạch (exit 0) |

## Vấn đề còn mở

- Chưa chạy `tsc --noEmit` lại trong lượt cuối (trước đó trong phiên có lỗi sẵn ngoài phạm vi tại `src/test/fixtures.ts` từ chỉnh sửa khác chưa đụng tới).

## Bước tiếp theo (cho phiên sau)

1. Mở trang Video mẫu hoặc `/create?source=reference` để thử chọn mục **"Lấy nguyên nội dung mẫu"**, sửa nội dung rồi tạo video.
