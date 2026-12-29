# Lộ trình

Đánh dấu `[x]` khi xong **và** đã có test xanh. Cập nhật cuối mỗi phiên.

## Phase 0 — Khởi tạo dự án

- [x] Monorepo `backend/`, `frontend/`, `video/`, `docs/`
- [x] CLAUDE.md, AGENTS.md, quy trình phiên AI, mẫu session note, ADR 0001
- [x] Backend: FastAPI + SQLModel, health, mock Shopee/Claude/TTS, luật đăng + test
- [x] Frontend: khung sales dashboard 8 trang + design tokens + test
- [x] Video: template `ReviewNhanh` + schema props + test
- [x] Đối chiếu UI với Figma "Sales Dashboard (Community)" (theme tối; vài màu còn ước lượng)

## Phase 1 — Pipeline video bán thủ công

- [x] Vẹt lên ý tưởng (Claude hoặc mẫu có sẵn) → 2 kịch bản theo hồ sơ kênh → chia cảnh; lưu Idea, không lặp chủ đề 14 ngày
- [x] Hồ sơ kênh "Vẹt Biết Hết" + nháp bài đăng (caption, bình luận đầu tiên có link + công khai)
- [ ] Thử Vẹt lên ý tưởng với khoá Claude thật
- [x] Cài VieNeu v3 Turbo (CPU) + tạo mẫu 10 giọng `backend/samples/voices/`
- [ ] Chốt 1–2 giọng thương hiệu sau khi nghe mẫu
- [x] Job `tts` theo từng cảnh: lời đọc cảnh → sceneN-vK.wav (VieNeu, hàng đợi DB)
- [ ] Cài faster-whisper, job `subtitles`: voice.wav → words.json
- [x] Job `render`: Remotion CLI, ảnh xem trước từng cảnh + ghép video cuối (dùng lại audio đã tạo)
- [x] Phân cảnh (học từ Muvio): tự chia 4–8 cảnh, sửa/sắp xếp/tách/gộp, duyệt, tiến độ từng cảnh, thử lại / tạo lại riêng một cảnh
- [ ] Đăng tay thử 3–5 Reels, ghi nhận thời gian thao tác

## Phase 2 — Template Remotion

- [ ] Hoàn thiện `ReviewNhanh` (nhạc nền royalty-free, hiệu ứng chuyển cảnh, logo Fanpage)
- [ ] Template `SoSanh` (so sánh 2 sản phẩm)
- [ ] Template `TopList` (top 3–5 sản phẩm)
- [x] Linh vật 2D dùng chung: vẹt SVG tự vẽ, 8 tư thế, mấp máy mỏ theo lời đọc, màu theo Bộ nhận diện
- [x] 6 mẫu cảnh: Mở đầu, Vấn đề, Sản phẩm, So sánh, Điểm nổi bật, Kêu gọi + trang Thư viện cảnh (Remotion Player)
- [x] Cảnh nền Pexels / Pixabay (làm mờ phía sau mẫu cảnh, ghi công tác giả vào mô tả)
- [ ] Thử cảnh nền với API key Pexels/Pixabay thật
- [x] Video nội dung tự do (không cần sản phẩm): chủ đề kênh, 7 bối cảnh vẽ sẵn, bạn diễn "Mây", 6 mẫu cảnh mới (Vẹt nói, Thoại, Mẹo đánh số, Thẻ sự thật, Hỏi – đáp, Kể chuyện); gắn/bỏ sản phẩm sau khi tạo
- [ ] Bối cảnh từ ảnh tự tải lên (hiện dùng bối cảnh vẽ sẵn hoặc cảnh nền Pexels/Pixabay từng cảnh)
- [ ] Chia cảnh video tự do bằng Claude (hiện chia bằng luật)

## Phase 3 — Tích hợp API + hàng chờ duyệt

- [x] Đọc Open API Explorer V2, ghi chú nghiệp vụ + quy ước 5 Sub ID (`docs/SHOPEE_OPEN_API.md`)
- [x] Tài khoản: đăng ký / đăng nhập / đổi mật khẩu, cookie httpOnly, giới hạn đăng nhập sai
- [x] Cài đặt: gắn khoá Facebook Page + Shopee theo tài khoản (mã hoá Fernet, chỉ hiện dạng che), nút kiểm tra kết nối
- [x] Code Shopee thật: productOfferV2, lưu sản phẩm, generateShortLink + 5 Sub ID (test bằng HTTP giả lập)
- [x] Sản phẩm thủ công (khi chưa có Open API): tên, giá, link, link tiếp thị tự dán, mô tả, 1–10 ảnh (kiểm tra chữ ký file, ≤ 5 MB)
- [x] Tải video cuối xuống (tên file không dấu) + trang Video có trình phát
- [ ] Chạy thử Shopee với App ID/Secret thật (đang chờ duyệt) — xác nhận định dạng utmContent
- [ ] Facebook App, Page token; thử Reels Publishing API trên Fanpage
- [x] Worker hàng đợi chạy nền (luồng chạy cùng backend, `RUN_WORKER=true`; khởi động lại thì cảnh dở dang -> lỗi để thử lại)
- [x] Nối frontend với backend thật, bỏ dữ liệu mẫu, trạng thái trống + skeleton, lazy-load biểu đồ, animation
- [x] Hàng đợi đăng (gộp Hàng chờ duyệt + Lịch đăng, `/queue`): xem video, duyệt/từ chối có lý do, sửa caption (chặn link), xem trước bình luận đầu tiên
- [x] Lịch đăng: giờ Việt Nam, gợi ý giờ vàng 11:30/17:30/20:00, tối đa 2–3 Reels/ngày + cách nhau tối thiểu (mặc định 3 giờ), lịch tháng, tạm dừng/chạy lại, "Đăng ngay" có xác nhận
- [x] Bộ hẹn giờ đăng (luồng nền, 30 giây/lần): đăng Reel → lưu post id/URL → bình luận link (chỉ video sản phẩm); thử lại 5/10 phút, lỗi sau 3 lần, lý do tiếng Việt; chưa kết nối Fanpage thì giữ "Chờ kết nối Fanpage"
- [x] Tiến trình 8 bước trên mỗi video (Bạn làm / Tự động / Tự động, bạn kiểm tra), hướng dẫn từng bước, trang Hướng dẫn sử dụng, danh sách "Bắt đầu" ở Tổng quan
- [x] Kho video: tab theo trạng thái, lọc/tìm/sắp xếp, nhân bản, lưu trữ, xoá (video đã đăng chỉ lưu trữ)
- [ ] Kéo thả để đổi giờ trên lịch (hiện đổi giờ ở chế độ Danh sách)
- [x] Trang Cài đặt: 6 nhóm, mức độ sẵn sàng, link thẳng tới mục, lưu từng phần + báo chưa lưu, tìm kiếm
- [ ] Alembic migration

## Phase 4 — Báo cáo & tối ưu

- [x] Đồng bộ conversionReport (tạm tính) + validatedReport (đã đối soát) theo Sub ID — bấm tay ở trang Báo cáo
- [ ] Tự động đồng bộ hằng ngày (worker)
- [ ] Lấy insight Reels (lượt xem, giữ chân) từ Graph API
- [ ] Dashboard: hoa hồng/ngày, top Sub ID, tỉ lệ chuyển đổi theo template/giọng/hook
- [ ] Gợi ý sản phẩm & hook dựa trên dữ liệu (Claude phân tích báo cáo)

## Nâng cấp lớn (yêu cầu 2026-12-24)

- [x] GĐ1: nhà cung cấp AI Gemini (miễn phí) / Claude, chọn trong Cài đặt; JSON theo schema, thử lại, xử lý giới hạn 429
- [x] GĐ1: thư viện nhân vật (nhiều nhân vật gốc, người dẫn mặc định) + chuỗi video (nhân vật, bối cảnh, câu mở/kết, đánh số tập)
- [x] GĐ1: "Tự động tạo video" một lần bấm, dừng ở Chờ duyệt, huỷ / chạy tiếp / chạy tiếp sau khi khởi động lại
- [x] GĐ1: video sản phẩm bắt buộc ảnh thật; nhân vật đứng cạnh ảnh
- [x] GĐ2: tạo hàng loạt (tối đa 20 sản phẩm/chủ đề mỗi lô, chạy lần lượt, bảng theo dõi lô, huỷ phần chưa xong, duyệt cả lô / duyệt & xếp lịch vào giờ vàng trong giới hạn/ngày)
- [x] GĐ3 (2026-12-24, trang /videos/{id}/edit; chưa có: chỉnh phụ đề theo từng từ, cắt giữa clip): trình chỉnh sửa video trong trình duyệt (dòng thời gian cảnh, cắt/đổi thứ tự/tách, chữ, phụ đề, tư thế, nhạc, xem trước, dựng lại phần đổi)
- [x] GĐ4 (2026-12-24: trang chủ 3 việc chính, menu gọn, nút Tạo video mới, phím tắt, rà trang trên máy tính/điện thoại): cải tổ giao diện (trang chủ 3 nút lớn, điều hướng gọn, phím tắt, trạng thái trống, điện thoại)
- [x] Viết nội dung chính (2026-12-24): AI viết đủ mở đầu, 3–5 ý chính có chi tiết, ví dụ, mẹo, kêu gọi, lời đọc theo cảnh, caption + bình luận đầu tiên; chọn độ dài, sửa/viết lại từng phần; tự động & hàng loạt dùng chung; mẫu dự phòng điền từ dữ liệu sản phẩm
- [x] Giao diện kiểu analytics (2026-12-25): token màu mới, giao diện sáng/tối (mặc định tối), thanh bên chia nhóm mở rộng, thanh trên gọn, thẻ có bóng, viên trạng thái; Tổng quan có sản lượng video 14 ngày, KPI có xu hướng thật, sản phẩm nổi bật, lịch sắp đăng
- [x] Logo ReelAff từ linh vật Vẹt (2026-12-25): biểu tượng, chữ, favicon, manifest, ảnh 1024 cho Meta — docs/sessions/2026-12-25-logo.md
- [x] Bố cục không che / chen + luồng Video tự do gọn (2 cột, 1 nút chính, nháp) + Học từ video mẫu (YouTube qua Gemini, file, lời thoại, video của mình; áp dụng cấu trúc / xoay mới, chống trùng 8 từ) (2026-12-25) — docs/sessions/2026-12-25-layout-flow-references.md
- [x] Tác vụ AI dài chạy nền trên máy chủ, không dừng khi chuyển trang / đổi tab; nút "Tác vụ" trên thanh trên (2026-12-25) — docs/sessions/2026-12-25-background-tasks.md
- [x] Một quy trình "Tạo video" (/create): nguồn × cách làm × số lượng, trang cũ chuyển hướng (2026-12-25) — docs/sessions/2026-12-25-create-wizard.md
- [ ] `uv lock` để cập nhật uv.lock cho google-genai (máy này chưa có lệnh uv)
- [x] 2026-12-25 Hoạt cảnh: nhân vật diễn theo lời nói (26 hành động, 15 bối cảnh, 20 đạo cụ tự vẽ, hiệu ứng, máy quay); AI + luật từ khoá chọn khi chia cảnh, chống lặp; chọn ở Phân cảnh / trình chỉnh sửa / Thư viện cảnh.
- [ ] Sau này: ảnh nền minh hoạ do AI vẽ cho từng cảnh (chưa làm).

## Xưởng sản xuất, xu hướng, AI đa dạng nội dung (2026-12-28)

- [x] Xưởng sản xuất (`/studio`): bảng 6 cột, thao tác hàng loạt, Duyệt nhanh bằng phím (S/A/R/E).
- [x] Xu hướng YouTube Data API v3 (thịnh hành VN, tìm theo từ khoá, Shorts, nhớ 6 giờ, đồng hồ hạn mức).
- [x] Tạo ảnh AI Gemini (cảnh nền / nhân vật / ảnh bìa), chặn sản phẩm–thương hiệu–người thật, ghi sổ chi phí.
- [x] Gói "Xuất cho TikTok" (video, caption bỏ link, ≤5 hashtag, nhắc nhãn AI / tiết lộ quảng cáo). Không tự đăng.
- [ ] Veo (tuỳ chọn, trả phí): đoạn mở đầu 3–5 giây, ước tính 0,05–0,12 USD/giây, chỉ cảnh không có sản phẩm.
- [ ] Google Trends API: chờ hết alpha (hiện chỉ cấp cho người nộp đơn được duyệt).
- [ ] Không làm: giọng đọc trả phí, nhạc AI, người ảo — Vẹt + VieNeu đã là nét riêng của kênh.

## Studio tự động (yêu cầu 2026-12-28, học từ OpenCreative — ADR 0002)

- [x] Lái tự động: kế hoạch tuần, tự tạo video tới Chờ duyệt, xếp lịch sau khi duyệt, thẻ "Hôm nay cần duyệt" (c60b746)
- [x] Trình chỉnh sửa: lệnh AI, phương án, preset, chuyển cảnh, kiểu phụ đề, thời gian từng từ, cắt giữa cảnh, hoàn tác, phiên bản (7198034)
- [x] Brand DNA Fanpage: form + phân tích bài của mình, phiên bản, chèn vào prompt (0af06c8)
- [x] Xưởng nhân vật: 6 loài mới, trang phục, tạo từ mô tả, xoay vòng khách mời (47cfd40)
- [x] Sổ chi phí AI + ngân sách tháng + idempotency (589dfec)
- [x] Kho tài nguyên chung (066cb85)
- [x] MCP cục bộ cho Claude Desktop, mã truy cập, chỉ tới bước Duyệt (9928ec4)
- [ ] Sau này: Claude Desktop xem ảnh khung hình / bản xem trước video (MCP resources)
- [ ] Sau này: Lái tự động học từ số liệu Reels thật khi đã có đủ dữ liệu đăng

## Nghiên cứu YouTube (2026-12-28)

- [x] Trang Nghiên cứu: video nhiều view, quét ngách, phân tích + so sánh kênh, từ khoá, bình luận/tag/ảnh thu nhỏ, chấm kịch bản, lịch sử (YouTube Data API v3 + AI).
- [x] Lái tự động: tuỳ chọn tự chấm kịch bản, câu mở dưới ngưỡng thì viết lại.
- [ ] Không làm (chưa có đường chính thức): TikTok Research API chỉ dành cho nhà nghiên cứu học thuật được duyệt; Creative Center không có API công khai; API TikTok Shop affiliate cần là đối tác TikTok Shop. Douyin/Bilibili: không có API dùng được cho việc này, phim ngắn có bản quyền — không lấy, không đăng lại. Vẫn dán lời thoại / tải file ở Video mẫu.
- [ ] Nhân khẩu học thật cho kênh của chính mình: YouTube Analytics API (OAuth) — làm khi có kênh YouTube riêng.

## Một quy trình Tạo video, giọng đọc, nhạc nền (2026-12-29)

- [x] Một trang `/create` cho mọi nguồn / cách làm / số lượng; menu 5 mục; địa chỉ cũ tự chuyển (685d2a4, 5efa290).
- [x] Phong cách + người dẫn chốt cùng lúc; lựa chọn trên form đi đúng tới bản dựng (eaa7a68, test_choices_to_render).
- [x] Không gọi AI trả phí khi dev/test; giá theo model + ngày; ước tính trước khi chạy nhiều lần gọi (84978c2).
- [x] Nghe thử giọng ở mọi ô chọn giọng (13edd77).
- [x] Thư viện nhạc: 24 bài tự tạo, 6 danh sách, tự chọn theo nội dung, ghi công CC BY (0dc2ade).
- [ ] Tải nhạc Kevin MacLeod (CC BY 4.0) / OpenGameArt CC0 — chờ chủ dự án đồng ý.
- [ ] Gợi ý "làm thêm kiểu này" dùng thêm số liệu Reels (lượt xem, giữ chân).
