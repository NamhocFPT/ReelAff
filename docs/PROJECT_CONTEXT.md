# Bối cảnh dự án ReelAff

## Mục tiêu

Giúp một người vận hành Fanpage Facebook làm **Shopee Affiliate (KOC)** sản xuất đều đặn Reels review
sản phẩm dạng **hoạt hình 2D / motion graphic**, giọng đọc tiếng Việt, phụ đề lớn — với ít thao tác tay nhất,
nhưng **người vẫn là người duyệt cuối** trước khi đăng.

Chỉ số thành công (giai đoạn đầu):
- Ra được 1 Reel hoàn chỉnh trong < 15 phút thao tác.
- Đăng đều 2 Reels/ngày, mỗi Reel đo được click/đơn/hoa hồng theo Sub ID.

## Người dùng & môi trường

- 1 người dùng (chủ Fanpage), chạy trên **máy Windows cá nhân**, không thuê máy chủ.
- Dữ liệu lưu SQLite cục bộ; có thể chuyển Postgres sau.

## Phạm vi (in scope)

1. **Chọn sản phẩm**: tìm sản phẩm + link affiliate qua Shopee Affiliate Open API; lưu hoa hồng, ảnh, Sub ID.
2. **Ý tưởng & kịch bản**: Claude API sinh hook, góc tiếp cận, lời thoại 20–35 giây, caption, hashtag.
3. **Giọng đọc**: VieNeu-TTS v3 Turbo, **chỉ giọng preset** (giọng thương hiệu chọn 1–2 giọng).
4. **Phụ đề**: faster-whisper lấy mốc thời gian từng từ → phụ đề karaoke.
5. **Dựng video**: Remotion, khung 1080×1920, template `ReviewNhanh` (và các template sau).
6. **Hàng chờ duyệt**: xem video, duyệt/từ chối kèm ghi chú.
7. **Lịch đăng**: đăng Reels lên Fanpage bằng Graph API, tối đa 2–3/ngày, link aff ở bình luận đầu.
8. **Báo cáo**: click, đơn, hoa hồng theo Sub ID; dashboard kiểu sales dashboard.

## Ngoài phạm vi (out of scope)

- Đăng lên trang cá nhân, nhóm, TikTok, YouTube (có thể xem xét sau, ngoài bản này).
- Scrape Shopee, mua bán dữ liệu, tự động comment/like/seeding.
- Clone giọng người thật, dùng hình ảnh/tên người nổi tiếng.
- Chạy đa người dùng / SaaS.

## Chính sách cần tuân thủ

**Shopee Affiliate**
- Chỉ lấy dữ liệu qua Open API. Tài khoản đã đăng ký, **đang chờ duyệt** → khi có App ID/Secret, nhập trong Cài đặt. Trước đó các trang Shopee hiện “Chưa kết nối” (không có dữ liệu mẫu).
- Không quảng cáo sai sự thật, không dùng từ khoá thương hiệu gây hiểu nhầm.
- Mỗi nội dung một Sub ID để đo hiệu quả.

**Meta / Facebook**
- Đăng qua Reels Publishing API của Fanpage, Page access token có quyền phù hợp (`pages_manage_posts`, `pages_read_engagement`, `pages_show_list`, `publish_video`).
- Giới hạn tần suất (2–3 Reels/ngày) để tránh bị coi là spam; link affiliate trong bình luận đầu.
- Nội dung có yếu tố AI: cân nhắc gắn nhãn AI theo chính sách hiện hành của Meta.

**Giọng nói & bản quyền**
- VieNeu-TTS: chỉ giọng preset; không voice cloning.
- F5-TTS tiếng Việt: **cấm** (CC-BY-NC).
- Nhạc nền: chỉ dùng nhạc có giấy phép thương mại/royalty-free.

## Kiến trúc pipeline

```
[1 Chọn sản phẩm]  Shopee Open API (mock hiện tại) → Product (+ aff_link, sub_id)
        ↓
[2 Ý tưởng/kịch bản] Claude API (structured output ReelScript) → Idea
        ↓
[3 Giọng đọc]  VieNeu-TTS preset → voice.wav
        ↓
[4 Phụ đề]    faster-whisper (word timestamps) → words.json / .srt
        ↓
[5 Dựng video] Remotion ReviewNhanh (props: tên, ảnh, câu thoại+mốc, audio) → reel.mp4
        ↓
[6 Duyệt tay]  Hàng chờ duyệt trên dashboard → approved / rejected
        ↓
[7 Đăng Fanpage] Graph API Reels (start→upload→finish) + bình luận đầu chứa link aff
        ↓
[8 Báo cáo Sub ID] Shopee conversion report → dashboard
```

Các bước 2–5 chạy qua hàng đợi job cục bộ (`jobs/queue.py`). Bước 7 luôn đi qua `PublishPolicy`.

## Giọng thương hiệu (gợi ý)

Chọn sau khi nghe mẫu tại `backend/samples/voices/` (tạo bằng `scripts/voice_samples.py`):
- **Thùy Dung** (nữ) – giọng chính, hợp đồ gia dụng/làm đẹp, giới thiệu nhẹ nhàng.
- **Hải Đăng** (nam) – giọng phụ, hợp đồ công nghệ/tiện ích, nhịp nhanh.
- Thay thế: **Mai Anh** / **Quang Sơn**. Giọng hài hước (**Adam bựa**) chỉ dùng cho series giải trí riêng.

## Trạng thái phụ thuộc bên ngoài

| Phụ thuộc | Trạng thái | Cần làm |
|-----------|-----------|---------|
| Shopee Affiliate Open API | Đã đăng ký, chờ duyệt (ghi chú API: `docs/SHOPEE_OPEN_API.md`) | Nhận App ID/Secret → điền `.env` |
| Facebook App + Page token | Chưa cấu hình | Tạo app Meta, lấy Page token dài hạn |
| Claude API | Chưa cấu hình | `ANTHROPIC_API_KEY` trong `.env` |
| Figma "Sales Dashboard" | Chưa đọc được | Cấp quyền/ xuất token màu (xem `docs/DESIGN.md`) |
