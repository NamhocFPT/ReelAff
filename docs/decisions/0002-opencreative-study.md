# ADR 0002 — Học từ OpenCreative để biến ReelAff thành studio tự động

- **Ngày:** 2026-12-28
- **Trạng thái:** Chấp nhận

## Bối cảnh

Chủ dự án muốn ReelAff thành "studio cá nhân tự động", ít việc tay, nhiều nhân vật hơn, và gửi mẫu
[Prantikc22/opencreative](https://github.com/Prantikc22/opencreative) (giấy phép MIT; Next.js +
Supabase + OpenRouter + R2; tạo ảnh/video/avatar/giọng, Brand DNA, kho tài sản, chiến dịch, MCP).
Đã clone vào `C:\Users\ASUS\Documents\AFFREEL\_ref\opencreative` (ngoài repo) để đọc.

## Quyết định

Chỉ học **ý tưởng**, tự viết lại bằng stack của ReelAff (FastAPI/SQLite, Next, Remotion).
**Không chép mã** nên không cần THIRD_PARTY_NOTICES. Không dùng Supabase, R2, credits, thanh toán,
analytics, tạo video/ảnh bằng mô hình trả phí, nhái giọng (chính OpenCreative cũng tắt nhái giọng).

| Ý tưởng ở OpenCreative | Làm trong ReelAff | Commit |
|---|---|---|
| Campaign planner / agent | **Lái tự động**: lập lịch tuần từ trụ cột nội dung, sản phẩm có ảnh thật, mẫu tham khảo; tự tạo video tới "Chờ duyệt"; chỉ xếp giờ đăng sau khi người duyệt | c60b746 |
| Studio có help text, preset, ước tính chi phí, nhiều biến thể | **Trình chỉnh sửa**: thanh lệnh AI tiếng Việt, 2–3 phương án/cảnh, preset nhịp, chuyển cảnh, kiểu phụ đề, sửa thời gian từng từ, cắt giữa cảnh, hoàn tác + lịch sử phiên bản | 7198034 |
| Brand DNA | **Brand DNA Fanpage**: form + phân tích bài của chính bạn; giọng, từ vựng, từ cấm, kiểu câu mở / kêu gọi, emoji, màu; có phiên bản; chèn vào mọi prompt AI | 0af06c8 |
| Avatars đa dạng | **Xưởng nhân vật**: thêm 6 loài (thỏ, cáo, gà, cánh cụt, khủng long, cá heo), trang phục, "tạo nhân vật từ mô tả" (AI → thông số rig), xoay vòng khách mời theo chuỗi | 47cfd40 |
| Generation lifecycle, credit hold, idempotency | **Sổ chi phí AI**: ghi mọi lần gọi Gemini/Claude (token, ước tính VNĐ), ngân sách tháng + cảnh báo + dừng cứng; khoá idempotency để thử lại không chạy / tính tiền hai lần | 589dfec |
| Asset management | **Kho tài nguyên**: video, ảnh sản phẩm, video nền, nhạc, nhân vật, mẫu; nhãn, yêu thích, tìm kiếm, dùng lại | 066cb85 |
| MCP server (31 thao tác) | **MCP cục bộ cho Claude Desktop**: 11 công cụ; mã truy cập chỉ dùng từ 127.0.0.1; chỉ xem + tạo video tới bước Duyệt | 9928ec4 |

## Luật giữ nguyên (không đổi vì tự động hoá)

- Người duyệt trước khi đăng. Lái tự động và Claude Desktop **không** duyệt, xếp lịch hay đăng.
- Tối đa 2–3 Reels/ngày; link tiếp thị chỉ ở bình luận đầu; Graph API chính thức; Shopee Open API.
- Giọng VieNeu có sẵn, không nhái giọng; hình nhân vật tự vẽ.

## Hệ quả

- MCP tự viết (JSON-RPC qua stdio) thay vì thêm gói `mcp`: không thêm phụ thuộc; chỉ có `tools`.
- Trên máy này có phần mềm chen giữa làm hỏng phản hồi của đúng đường dẫn `GET /api/mcp`
  (nhận chunked lỗi), nên API quản lý mã đặt ở `/api/claude-desktop`.
