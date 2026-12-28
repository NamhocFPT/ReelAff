# 2026-12-28 — Xoay mới giữ đúng ý chính

Lỗi: mẫu "Nghề hầu vua đi vệ sinh" xoay mới thành chuyện kiểm tra chăn gối / nghề gõ cửa, có câu "năm mươi lăm thế kỷ trước", caption chỉ "Theo dõi…". Nguyên nhân: người viết chỉ nhận cấu trúc + chủ đề chung "Nghề lịch sử kỳ lạ" và lệnh "chọn góc nhìn khác hẳn bản gốc"; không có lời gốc, không có kiểm tra ý chính.

Sửa (`references/fidelity.py`, `api/references.py`):
- Rút **lõi** từ lời gốc (AI, lưu vào `analysis_json.core`; không có AI thì rút bằng luật): chủ đề cụ thể, điểm tò mò, lời giải, 3–6 sự thật, tên riêng, câu gợi tò mò cho caption, hashtag.
- Xoay mới: giữ chủ đề + điểm tò mò + sự thật, chỉ đổi lời / góc kể / giọng; cấm đổi chủ đề, cấm thêm sự thật / số / niên đại. Áp dụng cấu trúc: chỉ mượn cấu trúc, không mang sự thật của mẫu sang chủ đề mới.
- Kiểm tra sau khi viết: AI chấm "giữ đúng ý chính" 0–10 (cần ≥ 7) + tỉ lệ tên riêng còn giữ + số / niên đại mới không có trong lời gốc. Không đạt → viết lại 1 lần kèm góp ý; vẫn không đạt → huy hiệu đỏ + liệt kê ý thiếu, thông tin cần kiểm tra.
- Caption chỉ là câu kêu gọi chung → thay bằng caption theo nội dung (câu gợi tò mò + kêu gọi + hashtag đúng chủ đề).
- Lái tự động: mẫu tham khảo đưa vào kế hoạch dùng chủ đề cụ thể của lõi và chỉ dẫn giữ ý chính (trước đây chỉ là "Theo cấu trúc mẫu: <tiêu đề>"). Nút "Xoay mới cho Vẹt" ở Xu hướng / Nghiên cứu đi qua cùng đường này.

Chạy lại mẫu của chủ kênh bằng Gemini thật: điểm 10/10, giữ Henry Norris, mười năm, nước Anh năm trăm năm trước; caption nói đúng nội dung.
