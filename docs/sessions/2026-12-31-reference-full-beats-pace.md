# Phiên 2026-12-31 — Lấy full nội dung video mẫu, tách đúng nhịp, đọc nhanh và chuyển cảnh liền mạch

- **Người/AI thực hiện:** Antigravity (theo yêu cầu người dùng)
- **Mục ROADMAP liên quan:** Học từ video mẫu (`references`), Phân cảnh (`storyboard`), Dựng video (`ReviewNhanh`, `ActingScene`)

## Kế hoạch đầu phiên

- Cải thiện trích xuất lời thoại ở `references/analysis.py` và `api/references.py` để lấy nguyên văn đầy đủ 100% lời thoại kèm từng nhịp câu (`segments`), không tóm tắt hay cắt cụt.
- Thêm chế độ tách cảnh theo nhịp video mẫu (`split_by_beats`, `preserve_beats`, tối đa 24 cảnh, thời lượng từ 1 giây thay vì ép tối thiểu 3 giây hoặc gộp vào 8 cảnh).
- Cắt khoảng lặng dư và tăng tốc độ đọc qua `ffmpeg` (`tighten_voice`), thu gọn đuôi im lặng giữa các cảnh (`TIGHT_TAIL_SECONDS = 0.06s`), cho phép chỉnh `Tốc độ đọc` ngay ở trang Phân cảnh.
- Khắc phục nháy nền tối và vẽ lại nhân vật từ 0 ở mỗi cảnh (`continuous` trong `ReviewNhanh.tsx`, `ActingScene.tsx`, `board.ts`).

## Đã làm

- **Trích xuất full nội dung & từng nhịp ([`analysis.py`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/backend/src/reelaff/references/analysis.py), [`references.py`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/backend/src/reelaff/api/references.py))**:
  - Thêm `SegmentOut` và trường `segments` vào `AnalysisOut`; prompt `ai_analysis_media` yêu cầu chép nguyên văn 100% từ giây đầu tới giây cuối và tách nhịp theo video gốc.
  - `transcribe_local` giữ mỗi segment trên một dòng; `_full_transcript` trong `_save` ưu tiên giữ đủ toàn bộ lời thoại dạng từng dòng để giữ nguyên nhịp.
- **Tách cảnh theo nhịp & không ép 3s/8 cảnh ([`split.py`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/backend/src/reelaff/storyboard/split.py), [`models.py`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/backend/src/reelaff/models.py), [`storyboard.py`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/backend/src/reelaff/api/storyboard.py), [`editor_tools.py`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/backend/src/reelaff/editor_tools.py))**:
  - Thêm `speech_rate` và `preserve_beats` vào `Video` (tự migrate qua `add_missing_columns` của SQLite).
  - Thêm `split_by_beats` tách đúng từng dòng/nhịp (cho phép tới 24 cảnh qua `scene_cap`, thời lượng gọn từ `1.0s` khớp `segments`/`target_wps`), mặc định `transition = "cut"` + `nhip_nhanh`.
  - Hỗ trợ `reference_id`, `preserve_beats`, `speech_rate` trong `CreateVideoIn`, và chỉnh `speech_rate` qua `PATCH /api/videos/{id}`.
- **Chống nói chậm ([`pipeline.py`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/backend/src/reelaff/storyboard/pipeline.py))**:
  - Thêm `tighten_voice` dùng `ffmpeg` (`silenceremove` + `atempo` giữ cao độ) chạy trước bước đo `audio_seconds` và phụ đề.
  - Với video `preserve_beats` hoặc `nhip_nhanh`, thu `TIGHT_TAIL_SECONDS = 0.06` và cập nhật `scene.duration` sát `audio_duration + 0.06` để bỏ khoảng lặng cuối cảnh.
- **Chuyển cảnh liền mạch ([`ReviewNhanh.tsx`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/video/src/templates/ReviewNhanh/ReviewNhanh.tsx), [`ActingScene.tsx`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/video/src/acting/ActingScene.tsx), [`board.ts`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/video/src/acting/board.ts))**:
  - Đặt màu nền gốc `ReviewNhanh` khớp với `boardLook` (`#FEFEFC` / `#FFFFFF`) để tránh nháy nền đen khi chuyển cảnh.
  - Thêm `continuous` để các cảnh nối tiếp trên bảng trắng giữ nguyên nhân vật trên khung hình thay vì xoá đi vẽ lại từ đầu ở mỗi câu.
- **Giao diện ([`ReferencesView.tsx`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/frontend/src/features/references/ReferencesView.tsx), [`FreeVideoSettings.tsx`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/frontend/src/features/storyboard/FreeVideoSettings.tsx), [`SceneCard.tsx`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/frontend/src/features/storyboard/SceneCard.tsx))**:
  - Thêm tuỳ chọn *"Tách đúng từng dòng theo nhịp video mẫu & đọc nhanh rõ"* (bật sẵn) ở chế độ `"Lấy nguyên nội dung mẫu"`, và mục **"Tốc độ đọc"** (`0.95x`–`1.35x`) ở trang Phân cảnh.

## Kết quả test & lint

| Phần | Lệnh | Kết quả |
|------|------|---------|
| Backend tests & ruff | `pytest tests/test_references.py tests/test_storyboard.py tests/test_editor_pro.py tests/test_stickman.py` + `ruff check` + `ruff format --check` trên các file đã sửa | 56 passed, ruff sạch |
| Video tests & typecheck | `npm test` & `npm run lint` (`tsc --noEmit`) | 9 files, 249 passed; `tsc` exit 0 |
| Frontend tests & lint | `npx vitest run src/features/references/ReferencesView.test.tsx src/features/storyboard/StoryboardView.test.tsx src/features/storyboard/SceneCardMascot.test.tsx` & `npm run lint` | 3 files, 31 passed; `eslint` exit 0 |

## Vấn đề còn mở

- Với các video mẫu đã phân tích và lưu trước cập nhật này, phần lời thoại cũ trong DB giữ nguyên; phân tích lại video mẫu mới (link/upload) sẽ nhận prompt lấy full lời thoại + `segments` mới.

## Bước tiếp theo (cho phiên sau)

1. Mở app, phân tích một video mẫu hoặc chọn **Lấy nguyên nội dung mẫu** -> bấm **Tạo video từ nội dung này** -> tạo cảnh và dựng thử để nghe tốc độ đọc (`1.15x–1.35x`) và xem độ mượt khi chuyển cảnh.
