# Phiên 2026-12-30 — Truyện nhiều tập / tập lẻ (B)

- **Người/AI thực hiện:** Claude (Remote Control, theo yêu cầu "Truyện" của chủ dự án)
- **Mục ROADMAP liên quan:** Tạo video · Chuỗi · Xưởng nhân vật · Chọn giọng · Quy chế kịch bản

## Kế hoạch đầu phiên

- "Truyện" là một nguồn trong Tạo video, không thêm tab. Dùng lại Chuỗi (Series), Xưởng nhân vật, diễn chung và Chọn giọng.
- Dàn ý cả truyện được duyệt trước, rồi viết từng tập; mỗi dòng có người nói, lời, cảm xúc, hành động; mỗi nhân vật một giọng cố định.

## Đã làm

- **Backend**
  - `story.py`: dữ liệu truyện (lưu trong `Series.story_json`, `Series.kind = "story"`), tự chọn giọng khác nhau và hợp giới tính, cảnh báo trùng giọng, prompt dàn ý / tập, kiểm quy chế từng tập (mục 7) cộng kiểm nhân vật lạ, tự viết lại tối đa 1 lần, trí nhớ truyện, kiểm thứ tự lịch đăng.
  - `api/stories.py`: tạo / sửa truyện, ước tính chi phí từng bước, dàn ý (AI hoặc khung khi chưa có khoá), từng tập (viết bằng AI, tự viết, Vẫn dùng, duyệt, bỏ duyệt), tạo video tập.
  - Mẫu cảnh mới `cast`; `Scene.emotion`, `Scene.voice_used`; TTS mỗi cảnh dùng giọng của người nói (`scene_voice`).
  - Chặn đăng/lên lịch tập sau trước tập trước: hàng đợi, Studio, Lên lịch hàng loạt, Lái tự động.
- **Video (Remotion)**: layout `Cast`: tối đa 4 nhân vật đứng cạnh nhau, chỉ người nói có lời / miệng / tư thế theo cảm xúc và nhãn tên; người dẫn truyện có nhãn 🎙; phụ đề có "Tên:".
- **Frontend**: nguồn "Truyện nhiều tập / tập lẻ" trong Tạo video (`flow.ts`, `CreateWizard.tsx`), `features/story/StoryStudio.tsx` (truyện mới, dàn ý, từng tập, trí nhớ, dàn nhân vật); ô "Ai nói trong cảnh" ở Phân cảnh dùng dàn nhân vật của truyện. Mẫu `cast` không hiện ở các video thường.
- `docs/USER_GUIDE.md` mục 8.

## Quyết định (và lý do)

- Lưu truyện trong `Series` (thêm `kind`, `story_json`) thay vì bảng mới: dùng lại số tập, chuỗi, lịch đăng có sẵn.
- Hành động của nhân vật lấy từ cột "hành động" của dòng, không đoán từ lời thoại (tránh "chìa khoá đồng" → "tiết kiệm tiền").
- Sau khi dựng tập đầu, khoá giọng và dàn nhân vật để giọng không đổi giữa các tập.

## Kết quả test & lint (dán số liệu chính xác)

| Phần | Lệnh | Kết quả |
|------|------|---------|
| backend | `pytest -q` | 454 passed (trong đó `test_story.py` 15) |
| backend | `ruff check src tests` | sạch |
| frontend | `tsc --noEmit`, `eslint src`, `vitest run` | sạch, sạch, 206 passed |
| video | `tsc --noEmit`, `vitest run` | sạch, 241 passed |
| dựng thật | 3 tập × 3 nhân vật + người dẫn, VieNeu + Remotion trên máy, AI viết lời là bản giả | xem báo cáo |

## Vấn đề còn mở

- Chưa chạy với AI thật (Gemini/Claude): theo luật không gọi AI trả phí khi phát triển.
- Ba nhân vật mặc định cùng tông vàng; nên chọn màu khác nhau ở Xưởng nhân vật để dễ phân biệt.

## Bước tiếp theo (cho phiên sau)

1. Chạy thử một truyện thật với khoá AI khi chủ dự án đồng ý chi phí.
