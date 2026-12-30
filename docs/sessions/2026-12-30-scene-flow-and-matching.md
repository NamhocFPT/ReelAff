# Phiên 2026-12-30 — Chuyển cảnh mạch lạc và hình khớp lời

- **Người/AI thực hiện:** Claude (Remote Control, theo yêu cầu của chủ dự án ngày 2026-12-30)
- **Mục ROADMAP liên quan:** Phân cảnh · Hoạt cảnh · Dựng video

## Kế hoạch đầu phiên

- Cảnh nối nhau rời rạc: thêm chuyển cảnh theo mạch và một sợi chỉ hình ảnh chung.
- Hình chưa khớp nội dung: nhà vua cần vương miện / ngai, vụ kiện cần phòng xử án; đồng thời không vẽ đạo cụ lời không nhắc.

## Đã làm

- `storyboard/visual_match.py`: bảng từ khoá cho từng đạo cụ / bối cảnh / trang phục (so trên chữ bỏ dấu, và trên chữ còn dấu cho từ dễ trùng như "vua"/"vừa", "kiện"/"kiến", "mưa"/"mua"); `fit` chỉ giữ hình lời gọi tên; `carried_place` giữ nơi chốn tới khi lời đổi nơi hoặc đổi thời gian; `transition_for`; `check` (khớp nội dung + hai cảnh liền nhau y hệt).
- `acting.py`: hành động theo nội dung (`rule`, `judge`, `decree`, `toilet`, `open_can`, `explain`); hành động dự phòng không được mang đạo cụ lạ; một kiểu máy quay cho cả video; `plan_transitions`.
- Áp cho mọi nguồn: tạo video, chia lại, đổi phong cách, Truyện (chuyển cảnh theo câu thoại). Script-check và Phân cảnh hiện "Cần sửa" ở đúng cảnh.
- Remotion: bối cảnh `palace`, `courtroom`; đạo cụ `throne`, `gavel`, `scales`, `toilet`, `can`, `scroll`; `costume` cho hoạt cảnh; lướt / zoom / quét đè lên cảnh trước (tiếng tách Sequence riêng nên không kéo dài), mờ qua đen thật (cảnh trước tối dần); vạch tiến độ màu nhấn chạy liền cả video.

## Quyết định (và lý do)

- Lời không gọi tên thì không vẽ, kể cả khi AI chọn: hình sai còn tệ hơn không có hình.
- Cảnh trung tính đứng ở nơi vừa được nhắc thay vì nhảy về studio: liền mạch hơn; đổi thời gian thì bỏ nơi cũ.
- Cảnh truyện (mẫu `cast`) không bị kiểm đạo cụ vì layout đó không vẽ đạo cụ.

## Kết quả test & lint (dán số liệu chính xác)

| Phần | Lệnh | Kết quả |
|------|------|---------|
| backend | `pytest -q` | 464 passed (`test_visual_match.py` 9, 20 mẫu: 17/17 đúng, 0 báo nhầm, 0 bỏ sót) |
| backend | `ruff check src tests` | sạch |
| frontend | `tsc`, `eslint src`, `vitest run` | sạch, sạch, 208 passed |
| video | `tsc`, `vitest run` | sạch, 245 passed |
| dựng thật | 8 cảnh (vua, nhà vệ sinh, vụ kiện nắp lon), VieNeu + Remotion, không AI | xem báo cáo |

## Vấn đề còn mở

- Code không chấm được chuyển cảnh có "mượt" hay không, chỉ chấm cấu trúc.
- Câu có cả vua và người hầu: code không biết người dẫn đóng vai nào (vương miện đi theo câu nói tới vua).
- Lúc lướt, phụ đề đổi sang câu mới ngay đầu hiệu ứng (khoảng 0,3 giây trước khi hình mới phủ hết).
