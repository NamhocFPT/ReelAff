# 2026-12-29 — Một quy trình Tạo video, Người que khớp lựa chọn, nghe thử giọng, thư viện nhạc

- **Người/AI thực hiện:** Claude (Claude Code), theo yêu cầu của chủ dự án
- **Mục ROADMAP liên quan:** "Một quy trình Tạo video", "Giọng đọc + nhạc nền"

## Đã làm

- Gom mọi cách tạo video vào `/create` (bước 1: nguồn, cách làm, số lượng, phong cách, người dẫn, video mẫu, độ dài);
  menu 5 mục (Tổng quan, Tạo video, Xưởng sản xuất, Tài nguyên, Báo cáo) + Hướng dẫn / Cài đặt; địa chỉ cũ tự chuyển.
  Commit 016675d, 685d2a4, 5efa290.
- Người que / Vẹt không khớp: phong cách và người dẫn chốt cùng lúc trước khi chia cảnh; dòng "Tự chọn" sinh từ giá trị
  đã lưu; chuyện nghiêm túc không có hoạt cảnh cười; bảng trắng không tự gắn video nền; lời đọc gọi đúng tên người dẫn.
  Commit eaa7a68, cfff6d9, cd07c2b, 2e5675f.
- Không gọi AI trả phí trong dev/test (CLAUDE.md quy tắc 11, `ai/guard.py`); bảng giá theo model + ngày hiệu lực;
  ước tính số lần gọi / chi phí tối đa trước việc nhiều lần gọi. Commit 84978c2.
- Nghe thử giọng: một bộ chọn giọng dùng chung (10 giọng VieNeu, đoạn mẫu tạo sẵn, nghe với lời của bạn, sao, mặc định,
  báo số cảnh phải đọc lại). Commit 13edd77.
- Thư viện nhạc: 24 bài tự tạo bằng mã trong 6 danh sách, tự chọn theo nội dung cho mọi video mới (kể cả phong cách
  chọn tay), không lặp bài, ghi công CC BY ở mô tả Fanpage / gói TikTok, vào/ra dần + nhỏ lại dưới giọng. Commit 0dc2ade
  và commit cuối phiên.
- Test lựa chọn → bản dựng (`backend/tests/test_choices_to_render.py`): chủ đề, ý tưởng, xu hướng (ô chủ đề), video mẫu;
  một video và hàng loạt; người dẫn, phong cách, giọng (mọi câu đọc đúng giọng của video), nhạc, nhịp.
- Dựng thật trên máy (AI tắt, giọng VieNeu + Remotion thật): video mẫu → Người que, 25,6 giây, 6 cảnh.
- Sửa từ khoá hoạt cảnh: "nhân vật" không còn bị hiểu là "ăn vặt", "an" không còn là "ăn", "đi vệ sinh" không còn là
  "dọn dẹp".
- Xoá 2 tài khoản thử của phiên (qa-lay-1225, qa-e2e-1229) và dữ liệu của chúng; DB sao lưu trước khi xoá; tài khoản
  chủ dự án không đổi.

## Quyết định (và lý do)

- Nhạc chỉ từ nguồn được phép: tự tạo bằng mã, Kevin MacLeod (CC BY 4.0, ghi công), OpenGameArt CC0 (kiểm từng bài).
  Không dùng Thư viện nhạc TikTok / Meta Sound Collection (không mang sang nền tảng khác). Chưa tải nhạc ngoài: chờ chủ
  dự án đồng ý.
- Tâm trạng của bài tự tạo do công thức tạo quy định (giọng, nhịp, nhạc cụ), không do AI nghe đoán.
- VieNeu v3 Turbo không có tham số tốc độ → không có nút tốc độ; nghe thử dùng đúng mô hình dựng video.

## Kết quả test & lint

| Phần | Lệnh | Kết quả |
|------|------|---------|
| backend | `pytest -q` | 407 passed |
| backend | `ruff check src tests` | All checks passed |
| frontend | `vitest run` / `eslint src` / `tsc --noEmit` | 196 passed / sạch / sạch |
| video | `vitest run` / `tsc --noEmit` | 241 passed / sạch |

## Vấn đề còn mở

- Xoay mới bằng luật (khi không có AI) viết câu chung chung ("Nhân vật chính trong chuyện này: Henry, Groom, Stool");
  có Gemini thì không gặp. Hoạt cảnh theo vai trò cảnh còn lặp "ăn mừng" ở chuyện kể.
- Gợi ý "làm thêm kiểu này" xếp theo hoa hồng Shopee thật; chưa dùng lượt xem / giữ chân của Reels.
- Chưa nghe bằng tai các đoạn giọng mẫu và nhạc tự tạo (mới đo có tiếng, độ to, độ dài).

## Bước tiếp theo

1. Khi chủ dự án đồng ý: tải nhạc Kevin MacLeod / OpenGameArt CC0 từng bài, ghi đủ giấy phép.
2. Hoạt cảnh mặc định cho chuyện kể: ưu tiên kể chuyện / chỉ bản đồ / suy nghĩ hơn ăn mừng.
3. Gợi ý từ kết quả đăng: thêm số liệu Reels khi đã có quyền đọc insights.
