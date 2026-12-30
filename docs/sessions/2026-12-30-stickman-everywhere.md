# Phiên 2026-12-30 — Chọn nhân vật Người que sẽ là Người que xuyên suốt

- **Người/AI thực hiện:** Antigravity (theo yêu cầu người dùng)
- **Mục ROADMAP liên quan:** Người que kể chuyện & Phân cảnh (`CreateWizard`, `StoryboardView`, `ReviewNhanh`)

## Kế hoạch đầu phiên

- Kiểm tra nguyên nhân chọn Người que nhưng khi sang trang Phân cảnh (`/videos/[id]`) vẫn thấy hình và nhãn của Vẹt.
- Đảm bảo cả về logic tạo/chỉnh sửa video lẫn giao diện trang Phân cảnh và video dựng đều đồng bộ sang Người que khi chọn nhân vật Người que.
- Bổ sung test Backend & Frontend, chạy kiểm tra lại cả Backend, Video và Frontend.

## Đã làm

- **Backend (`backend/src/reelaff/api/storyboard.py`)**:
  - `build_video`: khi `host.species == "stickman"` (dù ở phong cách `auto`, `default` hay `stickman_story`), tự áp bảng trắng (`whiteboard`), hiệu ứng âm thanh (`sfx = True`) và giữ mọi cảnh dùng hoạt cảnh.
  - `_host_out` & `storyboard_out`: trả thêm `host_rig` (thông số vector rig của người dẫn) và danh sách `hosts` ngay trong phản hồi storyboard (không làm tăng thêm request HTTP ở trang Phân cảnh).
  - `VideoSettingsIn` & `update_video`: hỗ trợ đổi `host_id` ngay tại trang Phân cảnh; khi chuyển sang nhân vật `stickman` sẽ tự bật `whiteboard` + `sfx = True` (khi không chỉ định `look` riêng) và reset ảnh xem trước của các cảnh.
- **Video (`video/src/templates/ReviewNhanh/ReviewNhanh.tsx`, `scenes.tsx`)**:
  - Truyền `mascot.name` vào `Brand` để mẫu `Dialogue` hiện đúng tên người dẫn (ví dụ `Que`) thay vì gán cứng `"Vẹt"`.
- **Frontend (`frontend/src/features/storyboard/*`, `create/*`, `lib/*`)**:
  - Tạo `HostAvatar.tsx` dùng lại `<Character />` thật của video trên nền bảng trắng (`#FEFEFC`) hoặc nền tối tuỳ `look`.
  - `FreeVideoSettings.tsx`: hiển thị rõ **Người dẫn video** kèm hình thu nhỏ `<HostAvatar />` và dropdown chọn/đổi nhân vật ngay trên trang Phân cảnh.
  - `SceneCard.tsx`, `TemplatePicker.tsx`, `labels.ts`: thay ảnh PNG con Vẹt vàng và icon `<Smile />` khi chưa render `preview_url` bằng chính `<HostAvatar />` của nhân vật đang chọn; đổi nhãn/gợi ý sang `"Người que nói"`, `"Vẫy tay chào"`, `"Giơ tay"`, và hiện đúng tên người dẫn (`hostName`) trong `"Ai nói trong cảnh"`.
  - `CreateWizard.tsx`, `Pickers.tsx`: đồng bộ `style: "stickman"` khi chọn nhân vật `stickman` ở Bước 1, và xoá `host` không phải `stickman` nếu chuyển sang phong cách Người que kể chuyện.

## Quyết định (và lý do)

- Gửi kèm `hosts` và `host_rig` trong `storyboard_out` thay vì gọi thêm `GET /api/characters` khi mount `FreeVideoSettings`, giúp trang Phân cảnh hiển thị ngay nhân vật thật và không phát sinh request phụ.

## Kết quả test & lint (dán số liệu chính xác)

| Phần | Lệnh | Kết quả |
|------|------|---------|
| Backend tests | `pytest tests/test_stickman.py tests/test_host_consistency.py tests/test_choices_to_render.py tests/test_brief_flow.py` | 47 passed |
| Backend lint & format | `ruff check` & `ruff format --check` trên `src/reelaff/api/storyboard.py`, `tests/test_stickman.py` | All checks passed, 2 files already formatted |
| Video tests & typecheck | `npm test` & `npm run lint` (`tsc --noEmit`) | 7 files passed, 241 tests passed; `tsc` exit 0 |
| Frontend tests & lint | `npx vitest run src/features/storyboard/StoryboardView.test.tsx src/features/storyboard/SceneCardMascot.test.tsx src/features/create/CreateWizard.test.tsx` & `npm run lint` | 3 files passed, 29 tests passed; `eslint` exit 0 |

## Vấn đề còn mở

- `backend/tests/test_story.py` có 5 lỗi độ dài dòng (E501) có sẵn từ trước (không thuộc phần sửa trong phiên này).

## Bước tiếp theo (cho phiên sau)

1. Tải lại trang `/videos/10` trên trình duyệt để kiểm tra hình Người que hiển thị ngay trên phần cài đặt và từng thẻ cảnh nháp.
