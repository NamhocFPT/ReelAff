# Hướng dẫn sử dụng ReelAff

Bản trong app: menu **Hướng dẫn** (`/guide`). Tài liệu này tóm tắt cùng nội dung.

## 1. Cài đặt ban đầu (trang Cài đặt, làm một lần)

| Việc | Bắt buộc? | Để làm gì |
|------|-----------|-----------|
| Hồ sơ kênh | Có | Tên Fanpage, giọng văn, câu mở / kết, chủ đề: AI viết theo đây |
| Bộ nhận diện | Có | Màu + linh vật Vẹt trong video |
| Kết nối Fanpage | Có (để tự đăng) | Page ID + Page Access Token (developers.facebook.com). Chưa có thì video chỉ nằm trong hàng đợi |
| Shopee Affiliate | Tuỳ chọn | Tìm sản phẩm, tạo link tiếp thị, báo cáo hoa hồng |
| Khoá Claude | Tuỳ chọn | Vẹt lên ý tưởng / viết kịch bản bằng AI (không có thì dùng mẫu) |
| Pexels / Pixabay | Tuỳ chọn | Video / ảnh nền miễn phí cho từng cảnh |

Trang **Tổng quan** có danh sách “Bắt đầu với ReelAff” đánh dấu việc đã xong. Ẩn được; hiện lại ở trang Hướng dẫn.

## 2. Tám bước của một video

Mỗi video có thanh tiến trình ở đầu trang, luôn có nút **Bước tiếp theo**. Nhãn cho biết ai làm:
**Bạn làm** (chọn / chỉnh tay), **Tự động** (chỉ cần đợi), **Tự động, bạn kiểm tra** (hệ thống làm trước, bạn sửa nếu cần).

| # | Bước | Ai làm | Bạn làm | Hệ thống tự làm | Thời gian |
|---|------|--------|---------|-----------------|-----------|
| 1 | Ý tưởng | Tự động, bạn kiểm tra | Chọn sản phẩm / chủ đề, chọn 1 ý tưởng | Gợi ý 3–5 ý tưởng theo hồ sơ kênh | vài giây |
| 2 | Kịch bản | Tự động, bạn kiểm tra | Chọn 1 trong 2 bản, sửa chữ, điền chỗ [ĐIỀN TRẢI NGHIỆM THẬT] | Viết 15–30 giây, bỏ link và từ cấm | vài giây |
| 3 | Phân cảnh | Tự động, bạn kiểm tra | Sửa lời / chữ / mẫu cảnh / cảnh nền, Duyệt từng cảnh | Chia 4–8 cảnh, chọn mẫu và tư thế Vẹt | tức thì |
| 4 | Tạo giọng & hình | Tự động | Bấm “Tạo video”, thử lại cảnh lỗi | Giọng VieNeu, phụ đề, ảnh xem trước | ~15–30 giây/cảnh |
| 5 | Dựng video | Tự động | Bấm “Dựng video cuối”, xem, tải về | Ghép video 9:16 | ~1 phút |
| 6 | Duyệt | Bạn làm | Xem hết, sửa caption, Duyệt / Từ chối (ghi lý do) | Soạn caption + bình luận đầu tiên | — |
| 7 | Lên lịch đăng | Bạn làm | Chọn giờ (giờ VN) hoặc khung gợi ý | Gợi ý giờ trống, chặn vượt giới hạn | — |
| 8 | Đã đăng / Báo cáo | Tự động | Không cần; có thể tạm dừng / Đăng ngay | Đăng Reel, bình luận link, thử lại khi lỗi | — |

### Một quy trình “Tạo video” (menu **Tạo video**, nút **Tạo video mới**, phím N)

Mọi cách tạo video nằm chung một trang `/create`:

1. **Bước 1 – Nguồn nội dung**: chọn **Từ sản phẩm** · **Chủ đề tự do** · **Từ video mẫu** · **Tiếp tục bản nháp**;
   **Cách làm**: *Tự làm từng bước* hoặc *Tự động 1 bấm*; **Số lượng**: *1 video* hoặc *Hàng loạt* (hàng loạt luôn tự động;
   video mẫu và bản nháp chỉ làm từng bước). Cột phải tóm tắt lựa chọn. Bấm **Tiếp tục**.
2. **Bước 2 – Nội dung**: hiện đúng phần cần làm (viết nội dung chính / kịch bản, hoặc form tự động, hoặc bảng hàng loạt,
   hoặc thư viện video mẫu, hoặc danh sách video dở). Thanh trên cùng có **Sửa lựa chọn** để quay lại bước 1.
3. Từ **Phân cảnh** trở đi video mở ở trang riêng với thanh 8 bước; tiến trình lưu trên máy chủ nên làm dở quay lại vẫn còn.

Lựa chọn nằm trên địa chỉ trang, nên chuyển trang rồi quay lại (hoặc lưu dấu trang) vẫn giữ nguyên. Các địa chỉ cũ
`/auto`, `/auto?tab=batch`, `/videos/free`, `/videos/new` tự chuyển sang đúng lựa chọn trong `/create`.
Việc AI dài chạy nền trên máy chủ — xem nút **Tác vụ** trên thanh trên.

### Luồng tự làm (chủ đề tự do)

1. Nhập tiêu đề / chủ đề → bấm **Viết kịch bản bằng AI** (nút chính). Muốn xem ý tưởng trước thì bấm
   **hoặc xem ý tưởng trước** rồi chọn **Viết kịch bản** trên thẻ ý tưởng.
2. Viết xong, trang **tự cuộn xuống mục 2** (kịch bản). Lúc này nút chính là **Chia cảnh**; nút AI đổi thành
   **Viết lại bằng AI**.
3. Cột phải: chọn **Bối cảnh**, xem **Tóm tắt** (số câu, thời lượng, chỗ cần điền).
4. **Nháp tự lưu** trên trình duyệt: tải lại trang hay quay lại sau vẫn còn. **Bỏ nháp, làm lại từ đầu** để xoá.

### Học từ video mẫu (`/references`)

Rút ra cấu trúc của một video hay rồi viết nội dung **mới** theo giọng Vẹt:

| Nguồn | Cách đọc |
|-------|----------|
| Link YouTube / Shorts công khai | Gemini xem thẳng link (không tải video về). Cần khoá Gemini; không có khoá thì dán lời thoại. |
| Link Facebook / TikTok / Instagram / Shopee | Không tải hay cào video (điều khoản nền tảng). Dán lời thoại / caption, hoặc tải file bạn có quyền dùng. TikTok lấy thêm tên + tác giả qua oEmbed công khai. |
| Tải video (MP4 / MOV / WEBM ≤ 200 MB) | Máy đo thời lượng + số lần chuyển cảnh (ffmpeg); Gemini nghe lời thoại. File gốc xoá ngay sau khi phân tích. |
| Dán lời thoại | Phân tích chữ (AI hoặc luật). |
| Video của tôi | Phân tích lời đọc + nhịp các cảnh của video trong Kho để chỉ ra điểm cần cải thiện. |

Kết quả lưu thành **Mẫu tham khảo** (kèm nguồn): kiểu mở đầu, 3 giây đầu, các nhịp và thời lượng, chuyển cảnh / 10 giây,
tốc độ nói, chữ trên màn hình, kêu gọi, kỹ thuật giữ chân, vì sao hiệu quả, điểm yếu.

- **Áp dụng cấu trúc**: chọn sản phẩm (ảnh thật, có dòng công khai) hoặc chủ đề → kịch bản mới theo nhịp của mẫu.
- **Xoay mới nội dung**: cùng chủ đề, góc nhìn và lời nói mới.
- **Chống trùng lời gốc**: lời mới không được trùng chuỗi từ 8 từ liên tiếp trở lên với lời gốc (AI viết lại; còn trùng thì bỏ câu đó).
  Không bao giờ dùng hình / tiếng của video gốc. Chỉ dùng lại nội dung gốc khi bạn sở hữu hoặc được phép.
- Viết xong: **Dùng trong Video tự do** (mở Tạo video › Chủ đề tự do với bản nháp sẵn) hoặc **Tạo video với sản phẩm này** (sang Phân cảnh).
- Gemini gói miễn phí: Google có thể dùng nội dung gửi lên để cải thiện sản phẩm — không gửi video có thông tin cá nhân.

### Hoạt cảnh (nhân vật diễn theo lời nói)

Khi chia cảnh, ReelAff tự chọn cho mỗi cảnh một hoạt cảnh hợp lời đọc: "phơi nắng" → Vẹt nằm dưới nắng ở bãi biển, "tập tạ" → nâng tạ ở phòng gym, "mở hộp" → mở hộp cạnh ảnh thật của sản phẩm. Hai cảnh liền nhau không lặp lại cùng một hoạt cảnh. Ở trang Phân cảnh hoặc trình chỉnh sửa, dòng **Hoạt cảnh** có các nút **Đổi hoạt cảnh** (tìm theo tên), **Gợi ý lại** và **Tắt** (quay về đứng nói). Xem toàn bộ danh mục ở **Thư viện cảnh**.

### Giọng đọc (nút **Nghe thử**)

Cạnh mọi ô chọn giọng (Tạo video, Phân cảnh, Xưởng nhân vật, Hồ sơ kênh, Sản phẩm đã lưu) có nút **Nghe thử**, mở bộ chọn giọng:

- 10 giọng VieNeu có sẵn; giới tính / vùng / phong cách lấy đúng từ tệp giọng của VieNeu. Đoạn mẫu tạo sẵn trên máy (nghe ngay).
- **Nghe thử với lời của bạn**: mở từ một video thì điền sẵn câu đầu của video; tối đa 200 ký tự, khoảng 3 giây trên máy này
  (lần đầu sau khi mở app thêm khoảng 9 giây nạp mô hình). Đọc bằng đúng mô hình dựng video; mô hình hiện tại không chỉnh tốc độ.
- Một đoạn phát một lúc; gắn sao; **Đặt làm giọng mặc định**. Đổi giọng video đã có tiếng: app báo số cảnh sẽ đọc lại, không tự đọc lại.
- Chuỗi và Lái tự động không có ô chọn giọng riêng: dùng giọng của nhân vật hoặc giọng mặc định.

### Nhạc nền (Thư viện nhạc)

- **6 danh sách**: Kể chuyện / lịch sử, Hồi hộp, Vui nhộn, Nhẹ nhàng, Năng động, Trang trọng. Bản đầu có 24 bài do app tự tạo bằng mã
  (không thuộc bản quyền của ai, không cần ghi công). Bài không có đủ thông tin giấy phép thì không được dùng.
- **Tự chọn** cho mọi video mới (một video, hàng loạt, Lái tự động): loại nội dung → danh sách → bài; chuyện nghiêm túc (chiến tranh,
  lịch sử, mất mát) không bao giờ dùng Vui nhộn / Năng động; không lặp bài ở các video liền nhau; bài yêu thích trước; bài đã bấm
  **Không dùng bài này nữa** bị bỏ qua. Nhạc bạn tự gắn nhãn ở Kho tài nguyên được ưu tiên. Dòng lý do ở Phân cảnh ghi tên bài.
  Tắt bằng ô **Tự chọn nhạc nền cho video mới**. Video đã có không bị đổi nhạc.
- Trong video: nhạc lặp / cắt theo độ dài, vào dần đầu video, nhỏ dần cuối video, nhỏ lại khi có giọng đọc.
- **Ghi công**: bài CC BY tự thêm dòng “Nhạc: …” cuối mô tả Fanpage và gói TikTok (xoá tay thì lúc đăng vẫn gắn lại; muốn bỏ thì đổi bài).
- Mở ở: trình chỉnh sửa (thanh nhạc dưới dòng thời gian: **Chọn từ thư viện nhạc** / **Đổi bài**), Tạo video (khi chọn Tự chọn theo
  nội dung), Kho tài nguyên (**Mở thư viện nhạc**). Có **Nghe cùng giọng đọc**, danh sách riêng, **Tải bài của bạn lên** (chọn tâm trạng,
  tick có quyền dùng). Không dùng nhạc Thư viện TikTok / Meta Sound Collection (không mang sang nền tảng khác); nhạc Pixabay tự tải về
  rồi tải lên, tránh bài có biểu tượng khiên (Content ID).

## 3. Kho video (`/videos`)

- Tab: Tất cả · Bản nháp · Đang dựng · Chờ duyệt · Đã lên lịch · Đã đăng · Lỗi · Lưu trữ (kèm số lượng).
- Lọc theo loại (sản phẩm / tự do), sản phẩm, chủ đề, khoảng ngày; tìm không cần dấu; sắp xếp mới / cũ / tên / giờ đăng.
- Mỗi thẻ: ảnh cảnh đầu, thời lượng, trạng thái, giờ đăng, tiến trình x/8 và bước tiếp theo.
- Thao tác: xem, tải, **Mở tiến trình**, tạo bản mới (giữ kịch bản + phân cảnh), lưu trữ, xoá (có hỏi lại).
- Video **đã đăng chỉ lưu trữ được**, không xoá (giữ lịch sử báo cáo).

## 4. Hàng đợi đăng (`/queue`)

1. **Chờ duyệt**: xem video, sửa caption, Duyệt hoặc Từ chối có lý do.
2. **Đã duyệt, chờ lên lịch**: chọn giờ (giờ Việt Nam) hoặc bấm khung gợi ý 11:30 / 17:30 / 20:00; xem trước bình luận đầu tiên.
3. **Đã lên lịch**: đổi giờ, bỏ lịch, Đăng ngay (luôn hỏi lại).
4. **Lỗi khi đăng**: xem lý do tiếng Việt, lên lịch lại.
5. **Đã đăng gần đây**: link tới Reel trên Facebook.

Thanh trên cùng: số Reel hôm nay / giới hạn, trạng thái Fanpage, bộ hẹn giờ, chỉnh **tối đa/ngày** (1–3) và **khoảng cách** (mặc định 3 giờ), **Tạm dừng / Chạy lại**. Có chế độ xem **Lịch** theo tháng.

Bộ hẹn giờ chạy cùng backend, kiểm tra mỗi 30 giây:
- Chỉ đăng video **đã duyệt** và đã tới giờ.
- Đăng Reel → lưu mã bài / link → bình luận link tiếp thị (chỉ video có sản phẩm). Bình luận lỗi thì không đăng lại Reel.
- Lỗi mạng: thử lại sau 5 rồi 10 phút; sau 3 lần chuyển sang “Lỗi”. Token hết hạn / thiếu quyền: báo ngay.
- Chưa kết nối Fanpage: video giữ nguyên với ghi chú “Chờ kết nối Fanpage”, **không đăng gì**.

## 5. Studio tự động (2026-12-28)

- **Xưởng sản xuất** (`/studio`): cả chu trình trên một bảng 6 cột. Tích chọn nhiều video (hoặc "Tất cả" một
  cột) để Duyệt & xếp lịch, Trả lại, Bỏ lịch, Lưu trữ, Xoá cùng lúc. **Duyệt nhanh**: xem từng video, bấm
  **S** duyệt & xếp vào giờ vàng trống, **A** chỉ duyệt, **R** trả lại (ghi lý do), **E** mở trình chỉnh sửa,
  ←/→ chuyển video, Esc đóng.
- **Xu hướng** (`/trends`): thêm khoá YouTube Data API (Cài đặt → Kết nối → YouTube, miễn phí 10.000 đơn vị/ngày).
- **Nghiên cứu** (`/research`, cùng khoá YouTube): video nhiều view theo từ khoá (xếp theo lượt xem / xem mỗi giờ / tương tác), **Quét ngách** (kênh ít sub mà view cao), **Phân tích kênh** (giờ và ngày hay đăng theo giờ VN, nhịp đăng, độ dài Shorts), **So sánh** 2–4 kênh, **Từ khoá** (nhu cầu và cạnh tranh — ước tính), **Bình luận, tag, ảnh** (AI tóm tắt bình luận thành ý tưởng, đọc ảnh thu nhỏ) và **Chấm kịch bản**. Giá đơn vị ghi trên mỗi nút; kết quả giữ 6–12 giờ và lưu ở tab Lịch sử. "Khán giả" chỉ là ước tính — số liệu nhân khẩu học thật chỉ có cho kênh của chính bạn (YouTube Studio). Nút **Chấm điểm kịch bản** cũng có ở bước Nội dung và trong trình chỉnh sửa; Lái tự động có tuỳ chọn tự chấm và viết lại câu mở yếu.
  Xem video thịnh hành ở VN hoặc tìm theo từ khoá, bấm **Phân tích** rồi **Xoay mới cho Vẹt** / **Cho sản phẩm**.
  Mẫu đã phân tích được Lái tự động dùng làm chủ đề. Kết quả giữ 6 giờ để đỡ tốn hạn mức.
- **Tạo ảnh AI** (Kho tài nguyên): Gemini vẽ cảnh nền, nhân vật hoặc ảnh bìa theo màu kênh, khoảng 1.750đ/ảnh,
  ghi vào Sổ chi phí AI và dừng khi vượt ngân sách (nếu bật). Không vẽ sản phẩm/logo/người thật. Cần bật thanh toán
  cho dự án Google của khoá Gemini (tạo ảnh không có gói miễn phí). Ảnh nằm trong "Cảnh nền" để dùng cho cảnh.
- **Xuất cho TikTok** (trang Phân cảnh, khi video đã dựng): tải video 9:16, chép caption đã bỏ link và gom hashtag,
  làm theo danh sách: bật "Nội dung do AI tạo" (và "Tiết lộ nội dung" với video sản phẩm). ReelAff không tự đăng TikTok.

- **Lái tự động** (`/autopilot`): đặt số video/ngày, tỉ lệ sản phẩm / nội dung tự do, giờ chạy.
  Bấm **Lập kế hoạch tuần** rồi **Chạy**. Mỗi ngày nó tự tạo video tới bước Chờ duyệt. Ở Tổng quan có thẻ
  **Hôm nay cần duyệt N video**. Duyệt xong video mới được xếp vào giờ đăng. Có **Tạm dừng**; hết ngân sách
  AI thì tự dừng.
- **Trình chỉnh sửa** (`/videos/{id}/edit`): gõ lệnh như "làm câu mở mạnh hơn", "rút gọn còn 30 giây"
  → xem trước rồi Áp dụng / Hoàn tác (Ctrl+Z, Ctrl+Shift+Z). Mỗi cảnh có **Tạo phương án**, chuyển cảnh, kiểu
  chữ; kiểu chữ chi tiết, sửa thời gian từng từ phụ đề và cắt một đoạn giữa cảnh nằm trong mục **Nâng cao**
  (bấm để mở, nhớ trên máy). Lịch sử phiên bản ở thanh trên, khôi phục được. Lần đầu mở có **hướng dẫn nhanh**
  6 bước; bấm nút **?** cạnh "Lưu & dựng lại" để xem lại.
- **Brand DNA** (Cài đặt › Thương hiệu): điền giọng văn, từ nên/không dùng, câu mở, kêu gọi, emoji, màu;
  hoặc dán vài bài cũ của bạn để AI phân tích. Mỗi lần lưu là một phiên bản; AI viết mọi nội dung theo đó.
- **Nhân vật & chuỗi** (`/characters`): 13 loài, phụ kiện, trang phục và màu. Ô **Tạo từ mô tả** (vd "bạn
  cáo tên Bông, mặc áo hoodie, tính lém lỉnh") điền sẵn form, bạn xem rồi Lưu. Trong chuỗi có thể đặt danh
  sách khách mời xoay vòng theo tập.
- **Chi phí AI** (Cài đặt › Kết nối): tiền ước tính tháng này theo nhà cung cấp / tính năng / ngày, ngân
  sách tháng, mức cảnh báo, **dừng khi vượt**. Số là ước tính; số thật xem trang thanh toán của Google/Anthropic.
- **Kho tài nguyên** (`/assets`): mọi video, ảnh sản phẩm, video nền, nhạc, nhân vật, mẫu ở một chỗ; gắn
  nhãn, đánh sao, tìm không dấu; **Dùng lại** video nền cho một cảnh hoặc nhạc cho video khác.
- **Claude Desktop** (Cài đặt › Kết nối › Claude Desktop): bấm **Tạo mã cho Claude Desktop**, chép đoạn
  cấu hình vào Claude Desktop (Settings › Developer › Edit Config), mở lại Claude Desktop. Sau đó có thể nói
  "tạo 3 video từ 3 sản phẩm mới nhất" hay "video nào đang chờ duyệt?". Claude chỉ xem và tạo video tới bước
  Duyệt; không duyệt, không lên lịch, không đăng, không xoá. ReelAff phải đang chạy. Lộ mã thì bấm **Thu hồi**.

## 6. Luật luôn áp dụng

- Chỉ đăng Fanpage qua Facebook Graph API chính thức.
- Link tiếp thị chỉ ở bình luận đầu tiên, không trong caption hay lời đọc (caption chứa link bị chặn).
- Tối đa 2–3 Reels/ngày (trần cứng 3).
- Không duyệt thì không đăng.
- Nội dung trung thực, không người thật, không logo Shopee; giọng VieNeu có sẵn, không nhái giọng.

## 7. Quy chế kịch bản (2026-12-29)

Mọi đường viết kịch bản (sản phẩm, chủ đề, ý tưởng, video mẫu / Xoay mới, hàng loạt, Lái tự động, viết lại một cảnh, mẫu dự phòng khi không có khoá) dùng chung một bộ quy chế:

- **Câu mở đầu** đứng đầu, đọc trong khoảng 3 giây, nêu chi tiết cụ thể nhất; không chào / tự giới thiệu / "hôm nay mình sẽ" trước nó. Câu quen thuộc của kênh đặt ngay sau.
- **Câu hỏi mở đầu** phải được trả lời ở nửa sau video; điều câu mở đầu nói phải có trong nội dung.
- **Thân bài**: mỗi cảnh một thông tin mới, không lặp ý, không câu độn (chỉ cảnh báo).
- **Câu kết** theo định dạng: video lẻ kết bằng câu hỏi cụ thể / chi tiết gợi tò mò; tập có phần sau dừng ở một sự kiện cụ thể của phần sau ("đón xem phần sau" trơn không đạt); tập cuối khép lại câu chuyện.
- **Cấm**: xin like / share / tag / "bình luận chữ…", câu nhử xem, thổi phồng, câu sáo rỗng, giật gân về cái chết. "Link ở bình luận" và dòng công khai vẫn được dùng.

Chưa đạt: app tự viết lại **một lần** đúng các cảnh chưa đạt. Vẫn chưa đạt thì lần chạy dừng ở **Cần sửa** (không chia cảnh, không dựng; hàng loạt và Lái tự động cũng không dựng), kèm câu và lý do. Bạn sửa lời rồi bấm **Kiểm tra lại và chạy tiếp** (kiểm bằng code, không tốn lượt AI), hoặc **Vẫn dùng**.

**Phần sau** (bước 1 của Tạo video, chế độ tự động): Tự động / Có phần sau / Video lẻ. Khi có phần sau, dàn ý phần sau được lưu thành ý tưởng ở Xưởng sản xuất.

Bản nháp cũ: nút **Kiểm tra quy chế** ở Phân cảnh — miễn phí, không đổi gì.

## 8. Truyện nhiều tập / tập lẻ (2026-12-30)

Trong **Tạo video**, bước 1 chọn nguồn **Truyện nhiều tập / tập lẻ** (không phải tab riêng). Truyện luôn làm từng bước, một tập một video, người duyệt từng bước.

1. **Truyện mới**: tên, ý tưởng, nhiều tập (mặc định 3) hay tập lẻ, 60 / 75 / 90 giây mỗi tập. Chọn 2–4 nhân vật từ Xưởng nhân vật, ghi vai và giới tính. Mỗi người **một giọng cố định cho cả truyện**; để trống thì app tự chọn giọng khác nhau, hợp giới tính. Có thể thêm **Người dẫn truyện** (chỉ có giọng). Hai người trùng giọng hoặc giọng khác giới tính: app cảnh báo. Đã dựng tập đầu thì không đổi giọng / dàn nhân vật được nữa.
2. **Dàn ý cả truyện**: AI viết (hiện số lần gọi và chi phí tối đa trước khi bấm) hoặc, khi chưa có khoá AI, app tạo khung để bạn tự điền. Sửa, lưu, rồi **Duyệt dàn ý**. Truyện nhiều tập cần ghi "Dẫn sang tập sau bằng" cho mọi tập trừ tập cuối.
3. **Từng tập**: tập sau chỉ viết được khi đã duyệt lời tập trước. Mỗi dòng có người nói, lời, cảm xúc, hành động. Viết bằng AI (tối đa 2 lần gọi: 1 lần viết + 1 lần tự sửa) hoặc tự viết (miễn phí). Quy chế kịch bản (mục 7) áp cho từng tập; tên nhân vật lạ bị đánh dấu và chặn "Vẫn dùng". **Duyệt lời** rồi **Tạo video tập n** để sang Phân cảnh.
4. **Trí nhớ truyện**: sau mỗi tập đã duyệt, app ghi điều đã xảy ra, quan hệ, việc còn bỏ ngỏ và đưa vào khi viết tập sau.
5. **Video**: mỗi câu một cảnh, đọc bằng giọng của người nói; chỉ người nói cử động miệng; phụ đề có tên người nói. Tiêu đề và caption có "Tập n/N". Lịch đăng không cho tập sau lên trước tập trước.

## 9. Chuyển cảnh và hình khớp lời (2026-12-30)

- **Chuyển cảnh theo mạch**, app tự chọn khi chia cảnh, mọi nguồn:
  - cắt thẳng trong cùng một nhịp;
  - mờ dần qua đen khi lời đổi thời gian ("Năm 2019…", "Hôm sau…");
  - lướt ngang khi đổi nơi chốn;
  - zoom nhẹ khi sang phần mới (sản phẩm, kêu gọi, cảnh kết).
  
  Lướt và zoom đè lên cảnh trước nên không lộ nền đen. Tiếng và phụ đề không bị cắt. Đổi được từng cảnh ở Chỉnh sửa.
- **Một sợi chỉ chung:**
  - một kiểu máy quay (đẩy nhẹ vào) cho cả video;
  - nhân vật đứng cùng chỗ;
  - vạch tiến độ màu nhấn chạy liền qua mọi cảnh;
  - cảnh trung tính đứng luôn ở nơi chốn vừa được nhắc.
- **Hình lấy từ lời của chính cảnh đó:**
  - "vua" → vương miện, ngai vàng, cung điện;
  - "kiện", "phiên tòa" → phòng xử án, búa, cán cân;
  - "nhà vệ sinh" → bồn cầu;
  - "nắp lon" → lon nước;
  - "chiếu chỉ", "đơn kiện" → cuộn giấy.
  
  Lời không gọi tên thì không vẽ đạo cụ, không đổi bối cảnh. Chủ đề cả video cũng được tính.
- **Kiểm "khớp nội dung" (miễn phí):** đạo cụ, bối cảnh hay trang phục mà lời không nhắc bị ghi **Cần sửa** ngay ở cảnh đó, kèm tên thẻ và lý do. Nút **Kiểm tra quy chế** cũng báo. Hai cảnh liền nhau giống hệt (cùng chuyển cảnh, cùng bố cục) được nhắc, không chặn.

## 10. Menu theo mục đích (2026-12-30)

| Nhóm | Mục | Mở ra |
|------|-----|-------|
| Bán hàng | Review sản phẩm · Sản phẩm | Tạo video (nguồn Sản phẩm) · danh sách sản phẩm |
| Kể chuyện | Video lẻ · Truyện nhiều tập · Làm lại từ video mẫu | Tạo video, nguồn Chủ đề tự do / Truyện / Video mẫu |
| Sáng tạo nhanh | Từ ý tưởng · Bắt trend | Tạo video (nguồn Ý tưởng) · Xu hướng + Nghiên cứu |
| Quản lý | Xưởng sản xuất · Báo cáo | Bảng sản xuất, Ý tưởng, Kho video, Hàng đợi đăng, Lái tự động · hoa hồng |
| Thư viện | Nhân vật · Giọng đọc · Nhạc nền · Video mẫu · Cảnh & phong cách · Kho tài nguyên | các thư viện dùng chung |

- Các lối tắt chỉ mở **cùng một quy trình Tạo video** với nguồn chọn sẵn; mục đang dùng sáng lên.
- Đường dẫn cũ vẫn mở đúng trang (vd. /videos/free → Video lẻ, /ideas → Xưởng sản xuất).
- **Giọng đọc** (/voices) và **Nhạc nền** (/music) mở đúng bộ chọn giọng và thư viện nhạc dùng trong Tạo video / Phân cảnh.
