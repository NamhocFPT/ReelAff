# Phiên 2026-12-24 — Gợi ý nội dung chi tiết từ tiêu đề bằng Gemini

- **Người/AI thực hiện:** Gemini (theo yêu cầu chủ dự án)
- **Mục ROADMAP liên quan:** Phase 1 & Phase 2 — Tạo video nội dung tự do / tự động từ tiêu đề với AI

## Kế hoạch đầu phiên

- Điều tra nguyên nhân Gemini đã báo "Đã kết nối" nhưng khi tạo video từ tiêu đề lại rơi về mẫu có sẵn và không có nội dung chi tiết.
- Sửa kiểm tra kết nối Gemini (`integrations_check.py`, `ai/llm.py`), cải thiện prompt tạo kịch bản chi tiết từ tiêu đề (`ideas/topics.py`, `api/ideas.py`, `auto.py`), và nâng cấp giao diện `/videos/free`, `/auto`, `AiSourceBanner`.

## Đã làm

- **Phát hiện & sửa lỗi ẩn từ Gemini API:**
  - `backend/src/reelaff/integrations_check.py` (`check_gemini`): ngoài `models.get(...)`, gọi thử `generate_content` tối thiểu (`max_output_tokens=4`) để bắt đúng lỗi `403 PERMISSION_DENIED` khi dự án Google Cloud chưa bật gói miễn phí / billing (`code="billing_required"`).
  - `backend/src/reelaff/ai/llm.py` (`explain_gemini`): phân biệt lỗi `free tier is not available` / `billing` thành thông báo tiếng Việt rõ cách xử lý.
- **Tạo nội dung chi tiết từ tiêu đề:**
  - `backend/src/reelaff/ideas/topics.py` (`TOPIC_GUARDRAILS`, `claude_topic_scripts`): yêu cầu viết 2 phương án kịch bản chi tiết 6–9 câu (25–40 giây) triển khai ý/mẹo/ví dụ thực tế từ tiêu đề, không biến mẹo phổ thông thành chỗ `[KIỂM TRA THÔNG TIN: ...]`.
  - `backend/src/reelaff/api/ideas.py`: `TopicSuggestIn` nhận thêm `title`; `suggest_topic_scripts` truyền tiêu đề trực tiếp cho AI khi có khoá thay vì ép hook mẫu.
  - `backend/src/reelaff/auto.py`: trả thêm `script` trong `run_out` để xem trước ở UI; khi fallback mẫu có sẵn bị lược các dòng placeholder, giữ `idea.angle` / `idea.why` để video không bị rỗng nội dung.
- **Giao diện (`frontend/src/`):**
  - `features/ideas/AiSourceBanner.tsx` & `lib/types.ts`: hỗ trợ `source === "gemini"` và dẫn link trực tiếp tới cài đặt Gemini + Claude khi dùng mẫu có sẵn.
  - `features/freeform/FreeVideoForm.tsx`: đổi nhãn rõ ràng **Tiêu đề / chủ đề video**, hiện trạng thái AI đang dùng, thêm ô chỉnh sửa **Caption & hashtag bài đăng**, đếm câu / thời lượng ước lượng, truyền `title` khi tạo video.
  - `features/auto/AutoView.tsx`: thêm nút **Gợi ý & xem trước nội dung AI** cho chế độ nhập tiêu đề, làm nổi bật cảnh báo nếu AI lỗi trong danh sách giai đoạn, hiển thị **Nội dung kịch bản đã tạo**.
- **Test:**
  - Cập nhật `test_check_gemini_results` trong `backend/tests/test_ai_llm.py` (truyền thêm response giả cho `generate_content` vì `check_gemini` nay kiểm tra cả quyền `generateContent`, kèm case `403 free tier`).
  - Thêm test mới trong `backend/tests/test_freeform.py`, `frontend/src/features/freeform/FreeVideoForm.test.tsx`, `frontend/src/features/auto/AutoView.test.tsx` (và thêm `stickers: []` cho `scene` fixture trong `frontend/src/test/fixtures.ts` khớp `Scene` type).

## Quyết định (và lý do)

- Kiểm tra cả `generate_content` trong `check_gemini` thay vì chỉ `models.get`, vì thực tế dự án Google trả `200` cho `models.get` nhưng `403 PERMISSION_DENIED` khi gọi `generateContent` làm người dùng tưởng khoá đang hoạt động.

## Kết quả test & lint (dán số liệu chính xác)

| Phần | Lệnh | Kết quả |
|------|------|---------|
| backend | `.\.venv\Scripts\pytest.exe -q` | 214 passed |
| backend | `.\.venv\Scripts\ruff.exe check .` / `format --check .` | All checks passed / 87 files already formatted |
| frontend | `npm test` (`vitest run`) | 27 files passed, 126 tests passed |
| frontend | `npm run lint` / `npm run typecheck` | sạch (exit 0) |

## Vấn đề còn mở

- Khoá Gemini đang lưu trong `backend/reelaff.db` thuộc dự án Google báo `403 PERMISSION_DENIED: The Gemini API free tier is not available for this project` — người dùng cần tạo khoá ở dự án mới trên `aistudio.google.com/apikey` (hoặc bật billing) rồi bấm **Lưu & kiểm tra** lại trong Cài đặt.

## Bước tiếp theo (cho phiên sau)

1. Thay khoá Gemini thuộc dự án có free tier / billing rồi kiểm tra lại trong **Cài đặt → Kết nối**.
2. Thử bấm **Gợi ý kịch bản ngay** ở `/videos/free` hoặc **Gợi ý & xem trước nội dung AI** ở `/auto` với tiêu đề thật.
