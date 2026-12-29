# 2026-12-29 — Quy chế kịch bản (A)

Yêu cầu: kịch bản phải có câu mở đầu cuốn và câu kết đủ mở; dùng chung cho mọi đường viết kịch bản.

## Đã làm
- `ideas/script_rules.py`: prompt quy chế (có ví dụ tốt/dở), schema khai báo `ScriptPlan` (3 phương án mở đầu, nhịp từng cảnh, kiểu kết, phần sau), `check()` bằng code, `rewrite_prompt` / `merge_fixed` (viết lại chỉ cảnh chưa đạt), `rules_fix` (bỏ lời chào trước câu mở đầu), `arrange` (câu mở đầu trước, câu quen thuộc sau), `guess_hook_type`, `recent_hook_types`.
- Gắn vào: Viết nội dung chính, Tự động (cổng + "Cần sửa" + "Vẫn dùng" + sửa lời), hàng loạt, Xoay mới (chỉ kiểm/sửa bằng code, giữ câu đã khoá), phương án kịch bản của ý tưởng (gắn kết quả), viết lại một cảnh (xếp phương án đạt lên trước), lệnh AI chỉnh phân cảnh (prompt), mẫu dự phòng (đều đạt).
- `GET /api/videos/{id}/script-check` + nút "Kiểm tra quy chế".
- Gợi ý đổi tên ở cảnh mở đầu bỏ hẳn lời chào ("Que đây! Lịch sử…" → "Lịch sử…").
- Video lưu `hook_type`, `rules_json`; AutoRun `next_part`.

## Ngưỡng
- Câu mở đầu ≤ 4,0 giây (ước 4,5 âm tiết/giây; có audio thì đo thật) — "khoảng 3 giây" có dư.
- Hai cảnh liền nhau trùng ≥ 60% từ nội dung = cùng ý (cảnh báo).

## Code không chấm được
Câu chuyện có thật sự gây cấn không; sự thật có đúng không (chỉ so số / tên riêng với nguồn khi có nguồn); câu hỏi kết có hay không (chỉ biết nó cụ thể, đúng chủ đề); giọng điệu; ý nghĩa trùng nhau khi dùng từ khác.

## Kiểm thử
29 kịch bản mẫu (11 tốt, 18 dở): đánh trượt nhầm 0, lọt nhầm 0. Không gọi AI thật.
