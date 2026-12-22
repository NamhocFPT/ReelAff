# Phiên 2026-12-22 — Phân cảnh và tiến độ từng cảnh

- **Người/AI thực hiện:** Claude (theo yêu cầu của chủ dự án: học chức năng từ Muvio, chọn "Phân cảnh và tiến độ từng cảnh")
- **Mục ROADMAP liên quan:** Giai đoạn 1 (job tts/render), Giai đoạn 3 (worker chạy nền)

## Kế hoạch đầu phiên

- Kịch bản → tự chia cảnh để duyệt → tạo từng cảnh (giọng, mốc chữ, ảnh xem trước) → theo dõi tiến độ, thử lại cảnh lỗi → ghép video cuối.

## Đã làm

- **Dữ liệu:** bảng `Scene` (vị trí, vai trò hook/problem/product/proof/cta, lời đọc, chữ, mô tả hình, asset product/icon/mascot, thời lượng, duyệt, trạng thái, lỗi, số lần, audio/timing/preview, thời gian chạy). `Video` thêm `template`, `aspect` (9:16 mặc định, 1:1, 16:9), `script_text`, `split_source`, `render_error`. Mini migration giờ thêm được cột NOT NULL có giá trị mặc định.
- **Chia cảnh** (`storyboard/split.py`): Claude structured output (`beta.messages.parse`, bật `fallbacks="default"`); không có khoá hoặc lỗi → chia bằng luật (câu, tách câu dài ở dấu phẩy, gộp còn ≤ 8, vai trò theo vị trí). Luật cứng áp cho cả hai: bỏ link, bỏ "logo Shopee", 3–8 giây/cảnh, tối đa 8 cảnh, cảnh cuối luôn là CTA "Link ở bình luận đầu tiên".
- **Pipeline** (`storyboard/pipeline.py`): máy trạng thái rõ ràng `draft → queued → generating_voice → generating_subtitles → rendering → done | failed`. Giọng VieNeu, mốc chữ bằng faster-whisper nếu cài, không thì ước lượng theo độ dài chữ (`timing_source="estimated"`). Ảnh xem trước bằng Remotion still. Lỗi ghi tiếng Việt theo bước. File theo phiên bản `sceneN-vK.*` nên tạo lại một cảnh không đụng cảnh khác. Ghép video cuối dùng lại audio đã có → video sang `pending_review` (vẫn phải người duyệt trước khi đăng).
- **Worker:** luồng chạy cùng backend (`run_worker`, tắt trong test), xử lý job `scene`/`assemble` trong bảng `job`. Khởi động lại backend: cảnh đang chạy → lỗi "Bị gián đoạn…", bấm Thử lại.
- **API** (`api/storyboard.py`): tạo video từ kịch bản, chia lại, xem phân cảnh (kèm tổng thời lượng, x/y xong, cảnh báo ngoài 15–45 s và gợi ý 15–20 s), sửa cảnh (đổi nội dung → về nháp, cần duyệt lại), thêm/xoá/sắp xếp/tách/gộp, duyệt tất cả, tạo video (409 nếu còn cảnh chưa duyệt), thử lại (chỉ cảnh lỗi), tạo lại một cảnh, ghép video, tải media (kiểm tra quyền sở hữu + tên file an toàn).
- **Remotion:** `ReviewNhanh` nhận `scenes` (mỗi cảnh một `<Sequence>` + `<Audio>`), `aspect` qua `calculateMetadata`, dòng công khai "Video có chứa link tiếp thị liên kết Shopee" luôn hiện, nhân vật 2D tự vẽ. Vẫn nhận `lines` kiểu cũ.
- **Frontend:** `/videos/new` (chọn sản phẩm đã lưu, kịch bản, khung gợi ý trung thực có chỗ [ngoặc vuông] buộc tự điền, giọng preset, tỉ lệ) và `/videos/[id]` "Phân cảnh" (thẻ cảnh, sửa tại chỗ khi rời ô, lên/xuống, tách/gộp/xoá/thêm, duyệt, thanh tiến độ, hỏi lại mỗi 2 s khi đang chạy, Thử lại / Tạo lại cảnh này, Dựng video cuối, xem video, sang hàng chờ duyệt). Nút "Tạo video" ở sản phẩm đã lưu và danh sách video.

## Quyết định (và lý do)

- **Nhúng audio dạng data URL khi render cuối:** máy chủ tài nguyên Remotion nghe 0.0.0.0 nhưng tải qua `localhost` → `::1` trên Windows có IPv6 loopback → ECONNREFUSED (gặp khi thử thật). Ảnh tĩnh bỏ audio.
- **`media_root` luôn tuyệt đối:** Remotion chạy với cwd `video/`, đường dẫn tương đối làm ảnh xem trước ghi sai chỗ (gặp khi thử thật).
- **Job cảnh `max_attempts=1`:** thử lại là do người bấm, để không tốn CPU chạy lại âm thầm; job cũ của cảnh đã bị sửa thì bỏ qua.
- **Thời lượng hiệu lực = max(dự kiến, audio + 0,35 s):** không cắt lời đọc.

## Kết quả test & lint (dán số liệu chính xác)

| Phần | Lệnh | Kết quả |
|------|------|---------|
| backend | `pytest` | 111 passed |
| backend | `ruff check .` / `ruff format` | All checks passed |
| frontend | `vitest run` | 49 passed |
| frontend | `eslint src` / `tsc --noEmit` / `next build` | sạch / sạch / build xong (13 route) |
| video | `vitest run` / `tsc --noEmit` | 17 passed / sạch |

**Thử thật trên trình duyệt** (tài khoản thử, đã xoá sau đó): kịch bản 5 câu → chia 5 cảnh bằng luật (23,5 s, có cảnh báo dài hơn 15–20 s) → duyệt tất cả → tạo: giọng VieNeu thật, ~16 s/cảnh trên CPU → khởi động lại backend giữa chừng → cảnh 5 báo "Bị gián đoạn", Thử lại xong → Tạo lại riêng cảnh 1 (lần 2, cảnh khác giữ nguyên) → Dựng video cuối ~50 s → MP4 24,1 s có tiếng, trạng thái "Chờ duyệt".

## Vấn đề còn mở

- faster-whisper chưa cài nên phụ đề đang là ước lượng (đủ dùng cho karaoke, kém chính xác hơn).
- Chưa có khoá Anthropic trên máy nên chưa chạy thử chia cảnh bằng Claude thật (đã test bằng client giả).
- Video từ phân cảnh chưa có caption/hashtag cho bài đăng; hàng chờ duyệt chưa phát được video.
- Chỉ một worker: 5 cảnh chạy lần lượt (~1,5 phút) — đủ cho 2–3 Reels/ngày.

## Bước tiếp theo (cho phiên sau)

1. Cài faster-whisper (`uv sync --extra subtitles --system-certs`) và chạy lại một cảnh để có mốc chữ thật.
2. Hàng chờ duyệt: phát video cuối, sửa caption, sinh hashtag.
3. Gắn khoá Anthropic để thử chia cảnh bằng Claude.


## Bổ sung cùng ngày: sản phẩm thủ công + tải video

- `api/catalog.py`, `products/images.py`: `POST /api/products/manual`, `PATCH /api/products/{id}` (chỉ sản phẩm thủ công), tải ảnh `POST /api/products/{id}/images` (multipart, nhận JPG/PNG/WEBP theo magic bytes, ≤ 5 MB, tối đa 10), xoá/xem ảnh (chỉ chủ sở hữu). Ảnh lưu `backend/data/media/products/<id>/`, ảnh đầu là ảnh đại diện. Xoá sản phẩm còn video → 409.
- Cảnh có thể chọn ảnh riêng (`Scene.image`); ảnh tải lên được nhúng data URL vào props Remotion.
- `GET /api/videos/{id}/download`: tệp đính kèm `ten-san-pham-YYYYMMDD-v<id>.mp4`, chỉ chủ sở hữu. `/api/videos` trả thêm `render_url`, `download_url`.
- Frontend: form "Thêm sản phẩm thủ công" / "Sửa" ở trang Sản phẩm, chọn ảnh theo cảnh ở trang Phân cảnh, nút "Tải video xuống", trang Video có trình phát + tải.
- Test: backend 121 passed, frontend 57 passed, video 17 passed; eslint/tsc/ruff sạch, `next build` xong.
- Thử thật: tạo sản phẩm thủ công kèm 2 ảnh → kịch bản 4 cảnh → cảnh 3 chọn ảnh 2 → giọng VieNeu → dựng MP4 15,6 s (khung hình đúng ảnh đã chọn) → tải về `binh-giu-nhiet-500ml-thu-20261222-v1.mp4`. Đã xoá tài khoản và file thử.
