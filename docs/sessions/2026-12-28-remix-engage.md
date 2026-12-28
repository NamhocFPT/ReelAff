# 2026-12-28 — Xoay mới cuốn hút hơn + dùng lại cảnh quay của bạn

## Vấn đề
Bản xoay mới giữ đúng chủ đề nhưng nhạt: mất câu mở gây sốc, mất điểm tò mò, kết thúc chung chung.

## Đã làm
- `references/engage.py`: "ADN cuốn hút" của mẫu (cơ chế câu mở, vòng mở/trả, cao trào, sự thật gây "wow",
  cú twist, ngắt nhịp), lưu trong `analysis_json["dna"]`, kèm điểm cuốn hút của bản gốc.
- 3 mức bám mẫu (`style`): Bám sát (mặc định: giữ trọn mạch, mọi chi tiết, câu mở, twist; chỉ đổi lời,
  giọng, hình) · Cân bằng · Sáng tạo. Luật chung: câu mở mạnh nhất trong 3 giây, trả lời mọi điểm tò mò,
  giữ con số / chi tiết cụ thể, kết bằng twist, câu ngắn, danh sách câu sáo rỗng bị cấm.
- Chấm "Độ cuốn hút" (mở đầu ×2, tò mò, trả lời, năng lượng): thấp hơn bản gốc quá 1 điểm hoặc còn câu sáo
  rỗng → tự viết lại 1 lần kèm góp ý. Ba huy hiệu: Giữ đúng ý chính · Độ cuốn hút · Không trùng lời gốc
  (giới hạn 8 từ liên tiếp vẫn giữ).
- "Sửa vài chỗ": tích các câu chưa ưng → chỉ viết lại các câu đó (`prev` + `regen`), câu khác giữ nguyên.
- Dùng lại cảnh quay: CHỈ với video bạn tự tải lên và tích "Video này do tôi quay / tôi có quyền sử dụng".
  File được giữ (Kho tài nguyên, provider `own`), nút "Dùng lại cảnh quay của tôi" tạo video mới: mỗi cảnh
  lấy một đoạn khác của clip, cắt khung theo tỉ lệ, zoom + lia chậm, giọng và phụ đề mới. Link YouTube /
  video người khác: không có nút, hiện giải thích bản quyền (lật, cắt khung không thay đổi điều đó).

## Chạy lại mẫu "hoàng gia đi vệ sinh" (Gemini thật, Bám sát)
- Bản cũ (trước khi sửa lạc đề): nghề kiểm tra chăn gối, lạc đề.
- Bản sửa lạc đề (bd132f3): độ cuốn hút 5,2/10.
- Bản mới: độ cuốn hút 7,2/10 (bản gốc 7,0), giữ đúng ý chính 10/10, chuỗi giống dài nhất 6 từ.
  Giữ lại chi tiết bị xử tử không bằng chứng và con trai vua xin chức trước ngày ra tòa (bản trước bỏ mất).
