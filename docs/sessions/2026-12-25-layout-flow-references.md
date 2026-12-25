# 2026-12-25 — Bố cục không che / chen, luồng gọn hơn, Học từ video mẫu

Yêu cầu: "tối ưu lại thiết kế giao diện tránh để bị che lấp và chen lấn lên nhau, tối ưu hóa lại luồng phần mềm …
cho phép đọc dữ liệu từ video mẫu để học hỏi cải thiện nội dung hoặc xoay mới nội dung" + bổ sung: dán link để AI đọc.

## Bố cục
- Quét tự động (Playwright) 15 trang × 1920/1440/1366/1024/768/390 × sáng/tối + màn thấp 700/640px:
  cuộn ngang, menu bên tự cuộn, nút chồng nhau, chữ bị cắt, nội dung hẹp. Trước: thanh bên cuộn (575>429px) ở mọi trang
  cao 768px, thanh 8 bước tràn ngang ở Video tự do, lọc Kho video / danh sách nhân vật cuộn ngang, bong bóng "N" đè góc.
  Sau: 0 lỗi.
- Thanh bên: mục thấp hơn theo chiều cao màn hình (`max-height:760px` / `min-height:860px`), nhãn nhóm gọn,
  nút thu gọn chuyển lên mép thanh bên (không chiếm chỗ menu).
- Thanh tiến trình: container query — co theo khung, nhãn "ai làm" chỉ hiện khi đủ rộng, không cuộn ngang từ 640px.
- Tắt `devIndicators` của Next (bong bóng "N").
- Kho video: lọc trạng thái xuống dòng; Nhân vật: danh sách xuống dòng.

## Luồng
- Video tự do: 2 cột ở ≥1280px (form trái; Bối cảnh + Tóm tắt + lối vào "Học từ video mẫu" bên phải, dính khi cuộn).
- Gộp "Gợi ý kịch bản ngay" + "Vẹt lên ý tưởng" thành 1 nút chính **Viết kịch bản bằng AI** + nút phụ
  **hoặc xem ý tưởng trước**; có kịch bản rồi thì nút chính là **Chia cảnh**.
- AI viết xong tự cuộn sang mục kịch bản. Nháp tự lưu (`localStorage` `reelaff.draft.free`), nút Bỏ nháp.

## Học từ video mẫu (`/references`)
- Bảng `reference` (tự tạo). API `api/references.py`: `GET/DELETE /api/references[/{id}]`, `POST /link`, `/transcript`,
  `/upload`, `/own/{video_id}`, `/{id}/apply`.
- YouTube: `GeminiLLM.parse_media` truyền URL qua `Part(file_data=FileData(file_uri=…))`, không tải về. Tên/tác giả qua oEmbed.
- Facebook / Instagram / Shopee: không gọi trang đó; TikTok chỉ oEmbed. Trả `needs_transcript` + lời nhắn rõ.
- File: ghi tạm theo khối (≤200 MB), ffprobe + ffmpeg scene detection (dùng ffmpeg máy hoặc của Remotion), Gemini Files
  API (xoá file trên Google sau đó), faster-whisper nếu có cài; luôn xoá file gốc trên máy.
- Không khoá AI: phân tích bằng luật từ lời thoại (mở đầu, nhịp, kêu gọi, kỹ thuật, điểm yếu).
- Áp dụng / Xoay mới: `ai_main` chế độ tự động với ghi chú cấu trúc (không đưa nguyên lời gốc); chống trùng 8 từ
  (viết lại tối đa 2 lần, sau đó bỏ câu trùng). Mẫu dự phòng chỉ dùng khung chung (ghi chú cấu trúc không bị đọc thành lời).
- Thử thật với khoá Gemini đã lưu: video công khai "Building with Gemini 2.0: Multimodal live streaming" (Google for
  Developers, 149 giây) → 86 giây, 5 nhịp, lời thoại 384 từ, 5 lần chuyển cảnh, nhận xét điểm yếu (khung ngang). Không lưu vào tài khoản.

## Kiểm tra
- Backend 239 passed (11 test mới `test_references.py`), ruff sạch.
- Frontend 141 passed (32 file), tsc / eslint sạch, `next build` OK.
- Ảnh: `docs/screenshots/2026-12-25-layout2-*.png`, `2026-12-25-sample-*.png`.

## Còn mở
- Trang Tạo video sản phẩm (`CreateVideoForm`) vẫn 1 cột rộng 768px — nên làm 2 cột như Video tự do.
- Chưa tìm được Short cụ thể để thử; đường dẫn Shorts được chuẩn hoá về `watch?v=` nên dùng cùng đường gọi Gemini.

## Bổ sung: chia lưới thẻ (yêu cầu "cải thiện ngay UI, chia Grid tránh để bị chèn lấn lên nhau")
- Ảnh của bạn: thẻ Kho video có "Mở tiến trình" / "Chỉnh sửa" xuống 2 dòng, 4 nút biểu tượng dồn thành ô 2×2.
- `components/ui/CardActions.tsx`: `CardGrid` (`repeat(auto-fill, minmax(min(260px,100%),1fr))`) + `CardActions`
  (hàng 1: 2 nút chính `grid-cols-2`, cao 36px, chữ 1 dòng — nhãn rút gọn "Tiến trình"; hàng 2: nút biểu tượng chia đều
  một hàng, cao 32px, có `title` + `aria-label`). Áp dụng cho Kho video.
- Máy quét thêm luật `WRAP`: một đoạn chữ trong nút bị bẻ sang dòng 2. Đã sửa: "Thêm nhân vật", nút chọn nguồn ở Tự động
  ("Từ sản phẩm · affiliate" / "Từ chủ đề · không bán hàng", 1 dòng), hàng nút Sản phẩm (lưới 3 cột ở ≥1280px, nút xuống hàng
  riêng khi hẹp), tab Học từ video mẫu (2×2), ô "Gắn sản phẩm" ở Phân cảnh làm tràn ngang màn 390px khi tên sản phẩm dài.
- Quét lại 15 trang × 1920/1440/1366/1024/768/390 × sáng/tối + menu thu gọn, có dữ liệu thử (sản phẩm, mẫu tham khảo, 3 video): 0 lỗi.
- Quy tắc ghi trong `docs/DESIGN.md` → "Thẻ và nút". Ảnh: `docs/screenshots/2026-12-25-grid-*.png`.
