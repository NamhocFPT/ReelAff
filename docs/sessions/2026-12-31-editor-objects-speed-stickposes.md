# Phiên 2026-12-31 — Trình chỉnh sửa: click chọn đối tượng trên video, tốc độ CapCut & mở rộng tư thế Người que

- **Người/AI thực hiện:** Antigravity (theo yêu cầu người dùng)
- **Mục ROADMAP liên quan:** Trình chỉnh sửa video (`/videos/[id]/edit`), Tư thế Người que (`Stickman`, `Inspector`)

## Kế hoạch đầu phiên

- Cho phép click trực tiếp vào **Chữ trên màn hình**, **Nhân vật & tư thế**, **Phụ đề karaoke**, hoặc **Nhãn dán** trên khung xem trước video trong `EditorView` để chọn & chuyển ngay tới phần chỉnh sửa tương ứng trong `Inspector`.
- Mở rộng thư viện tư thế Người que (`18` tư thế thay vì `8` tư thế Vẹt), tách rõ tư thế Người que vs Vẹt theo nhân vật thật của video, và đảm bảo chọn tư thế ở Editor sẽ ghi đè dáng vẽ thật (`poseCustom` + `ActingScene`).
- Thêm điều khiển tốc độ video kiểu CapCut (`0.5x–2.0x`) trong `EditorView` (xem trước trực tiếp qua `playbackRate` và lưu `speech_rate` xuống backend/ffmpeg `atempo`).

## Đã làm

- **Mở rộng 10 tư thế Người que & áp đúng tư thế đã chọn ([`pose.ts`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/video/src/mascot/pose.ts), [`stickRig.ts`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/video/src/mascot/stickRig.ts), [`ActingScene.tsx`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/video/src/acting/ActingScene.tsx), [`ReviewNhanh.tsx`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/video/src/templates/ReviewNhanh/ReviewNhanh.tsx), [`schema.ts`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/video/src/templates/ReviewNhanh/schema.ts), [`models.py`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/backend/src/reelaff/models.py))**:
  - Thêm 10 tư thế mới vào `POSES`, `MascotPose` và `stickPose`: `two_hands_up`, `thumbs_up`, `hands_hips`, `crossed_arms`, `bow`, `shrug`, `present`, `lean_forward`, `cheer`, `walk`.
  - Truyền `poseCustom` (`scene.pose is not None`) từ `pipeline.py` sang `ReviewNhanh` → `ActingScene` để khi người dùng tự chọn tư thế trong Editor, nhân vật vẽ đúng tư thế đã chọn thay vì bị hoạt cảnh mặc định ghi đè.
- **Tách riêng tư thế Người que vs Vẹt & nhãn đúng nhân vật ([`labels.ts`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/frontend/src/features/storyboard/labels.ts), [`Inspector.tsx`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/frontend/src/features/editor/Inspector.tsx), [`SceneCard.tsx`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/frontend/src/features/storyboard/SceneCard.tsx), [`types.ts`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/frontend/src/lib/types.ts))**:
  - Thêm `STICKMAN_POSES` (18 tư thế) và `PARROT_POSES` (8 tư thế) cùng `posesFor(hostSpecies)` — nếu nhân vật là Người que chỉ hiện đúng 18 tư thế Người que kèm nút chọn nhanh một bấm và huy hiệu nhân vật `<HostAvatar />`; đổi nhãn mẫu cảnh sang `templateInfo` (hết `"Vẹt nói"` / `"Vẫy cánh chào"`).
- **Click chọn trực tiếp trên video & Tốc độ video kiểu CapCut ([`EditorView.tsx`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/frontend/src/features/editor/EditorView.tsx), [`storyboard.py`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/backend/src/reelaff/api/storyboard.py), [`pipeline.py`](file:///c:/Users/ASUS/Documents/AFFREEL/ReelAff/backend/src/reelaff/storyboard/pipeline.py))**:
  - Lớp chọn tương tác đặt phía trên vùng hình của `<Player>` (chừa thanh controls `bottom-12`): bấm vào chữ trên màn hình, nhân vật, phụ đề hoặc từng nhãn dán sẽ highlight và focus thẳng vào ô chỉnh sửa tương ứng bên `Inspector`.
  - Thêm khối **Tốc độ video (CapCut)** (`0.5x–2.0x`) gắn với `playbackRate` của `<Player>` để xem trước tức thì, kèm nút **Áp dụng** lưu `speech_rate` lên backend (`ffmpeg atempo` `0.5..2.0`).

## Kết quả test & lint

| Phần | Lệnh | Kết quả |
|------|------|---------|
| Backend tests & ruff | `pytest tests/test_stickman.py tests/test_storyboard.py tests/test_editor_pro.py tests/test_references.py` + `ruff check` + `ruff format --check` | 56 passed, ruff sạch |
| Video tests & typecheck | `npm test` & `npm run lint` (`tsc --noEmit`) | 9 files, 250 passed; `tsc` exit 0 |
| Frontend tests & lint | `npx vitest run src/features/editor/EditorView.test.tsx src/features/editor/EditorPro.test.tsx src/features/storyboard/StoryboardView.test.tsx src/features/storyboard/SceneCardMascot.test.tsx` & `npm run lint` | 4 files, 34 passed; `eslint` exit 0 |

## Vấn đề còn mở

- Không có.

## Bước tiếp theo (cho phiên sau)

1. Mở `/videos/11/edit`, bấm trực tiếp vào chữ / nhân vật / phụ đề trên khung hình xem trước, thử các tư thế Người que mới và thử thanh tốc độ CapCut (`1.25x / 1.5x`).
