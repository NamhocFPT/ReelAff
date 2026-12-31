# Kế hoạch tự động hoá toàn bộ quy trình ReelAff

> Mục tiêu: để máy chạy là app tự làm video theo lịch và thứ tự có sẵn. Người chỉ cần
> **duyệt** (một màn hình, vài lần bấm mỗi ngày) trước khi video được đăng.
>
> Tài liệu này chỉ là kế hoạch, chưa sửa code. Mọi số dòng lấy từ code ngày 2026-12-31 (commit f529d84).

---

## 0. Tóm tắt

1. App **đã có** gần đủ "động cơ" tự chạy:
   - Lái tự động (`autopilot.py`) chạy mỗi ngày một lần theo giờ hẹn.
   - Tự động tạo video (`auto.py`) đi từ ý tưởng tới "Chờ duyệt".
   - Bộ hẹn giờ đăng (`publishing/scheduler.py`) đăng đúng giờ, thử lại khi lỗi.
2. Chỗ còn phải bấm tay nằm ở **luồng làm tay** (Tạo video 8 bước, chuỗi chuyện nhiều tập) và ở các
   tình huống lỗi: cảnh bị gián đoạn phải bấm "Thử lại", kịch bản "Cần sửa" phải sửa tay.
3. Còn thiếu:
   - Trần chi phí **theo ngày**, khung giờ chạy, luật dừng.
   - Tự chạy tiếp sau khi máy ngủ hoặc khởi động lại.
   - Chuỗi chuyện nhiều tập trong Lái tự động.
   - Màn hình duyệt hàng loạt cho mọi nguồn.
   - Tự bật 3 máy chủ khi đăng nhập Windows.
4. Luật cứng giữ nguyên: **không bao giờ tự đăng khi chưa có người duyệt** (CLAUDE.md, luật 4).
5. Làm theo 7 pha nhỏ (+ pha 8 nhiều Page, mục 4b), mỗi pha khoảng một ngày. Rẻ và có ích nhất làm trước:
   - pha 1: tự chạy lại sau khi gián đoạn;
   - pha 2: trần chi phí ngày;
   - pha 3: khởi động cùng Windows.

---

## 1. Hiện trạng: chỗ nào cần người bấm

### 1.1 Các động cơ tự chạy đã có

| Phần | File | Làm gì |
|---|---|---|
| Vòng hẹn giờ 30 giây | `backend/src/reelaff/main.py:180` (`scheduler_loop`) | Mỗi 30 s: đăng video tới giờ (`publish_due`), gọi `autopilot_tick` |
| Vòng worker | `backend/src/reelaff/main.py:163` (`worker_loop`) | Chạy job cảnh / dựng / tự động, `advance_runs` |
| Lái tự động mỗi ngày | `backend/src/reelaff/autopilot.py:512` (`autopilot_tick`) → `run_daily` (dòng 488) | Lập lịch tuần (`ensure_plan`), tạo video tới hạn (`create_due` dòng 376), xếp lịch video **đã duyệt** (`schedule_approved` dòng 442) |
| Tự động tạo video | `backend/src/reelaff/auto.py:261` (`run_ai_stages`), `:703` (`advance_runs`) | Ý tưởng → chọn ý → kịch bản → cổng quy chế → cảnh → giọng → phụ đề → dựng → dừng ở "Chờ duyệt" |
| Cổng quy chế kịch bản | `backend/src/reelaff/auto.py:553-564` | Chưa đạt sau 1 lần tự sửa → trạng thái `needs_fix` ("Cần sửa"): không chia cảnh, không dựng |
| Đăng theo lịch | `backend/src/reelaff/publishing/scheduler.py:64` (`due_videos`), `:78` (`publish_due`) | Chỉ đăng video `SCHEDULED`; thử lại theo cấp số nhân (`RETRY_BASE`, `MAX_ATTEMPTS`) |
| Luật đăng | `backend/src/reelaff/publishing/rules.py:15` (`HARD_DAILY_CAP = 3`), `:35` | Từ chối video chưa duyệt; tối đa 3 Reel/ngày |
| Ngân sách AI tháng | `backend/src/reelaff/models.py` (`AiBudget`, ~dòng 638), `backend/src/reelaff/ledger.py:109` (`budget_state`) | Trần theo **tháng**. Vượt trần thì Lái tự động ngừng tạo video mới (`autopilot.py:364`) |
| Khởi động lại backend | `backend/src/reelaff/storyboard/pipeline.py:808` (`recover_interrupted`), `backend/src/reelaff/auto.py:925` (`recover_runs`) | Job dựng / tự động được xếp lại. **Cảnh đang chạy thì thành Lỗi, chờ bấm "Thử lại"** |

### 1.2 Mọi chỗ người phải bấm hoặc gõ

Nhóm: **(a)** phải giữ cho người · **(b)** đặt mặc định được · **(c)** tự động được.

| # | Thao tác | Nơi trong code | Nhóm | Ghi chú |
|---|---|---|---|---|
| 1 | Nhập khoá AI, Facebook, Shopee | Trang Cài đặt / Kết nối (`features/settings`, `features/connections`) | a | Một lần. Không tự động |
| 2 | Đặt ngân sách AI tháng | `AiBudget` (Cài đặt → Chi phí AI) | a | Một lần |
| 3 | Chọn giọng / nhân vật lần đầu, nhạc lần đầu | `features/voices/VoicePicker.tsx:101-120`, `features/characters/CharacterStudio.tsx` | a | Một lần. Sau đó lấy giọng riêng của nhân vật / chuỗi |
| 4 | Bật Lái tự động, chọn số video/ngày, giờ chạy | `features/autopilot/AutopilotView.tsx:71-128` | a | Một lần |
| 5 | Chọn nguồn + nội dung (Tạo video bước 1–2) | `features/create/CreateWizard.tsx`, `features/create/IdeaStep.tsx:94` | b/c | Lái tự động đã tự chọn: sản phẩm có hoa hồng, xoay vòng chủ đề (`autopilot.py:126`) |
| 6 | Tạo ý tưởng, chọn ý tưởng | `features/ideas/IdeasView.tsx:72`, `features/freeform/FreeVideoForm.tsx:132` | c | `auto.py:134` (`rank_ideas`) đã tự chọn |
| 7 | Duyệt tất cả cảnh | `features/storyboard/StoryboardView.tsx:214` → `api/storyboard.py:1414` | c | Đường tự động bỏ qua bước này |
| 8 | Bấm "Tạo cảnh" (giọng + phụ đề) | `StoryboardView.tsx:217` → `api/storyboard.py:1429` | c | Như trên |
| 9 | Bấm "Dựng video cuối" | `StoryboardView.tsx:236` → `api/storyboard.py:1481` | c | Như trên |
| 10 | Bấm "Thử lại" cảnh lỗi do gián đoạn | `pipeline.py:808-818` đặt `FAILED` | **c (thiếu)** | Nên tự thử lại 1–2 lần (pha 1) |
| 11 | Sửa kịch bản "Cần sửa" | `features/auto/AutoView.tsx:120`, `features/rules/RulesPanel.tsx:91` → `auto.py:865/885` | a | Giữ cho người. Không dựng, không đăng |
| 12 | Bấm "Chạy tiếp" lần chạy lỗi | `AutoView.tsx:159` → `auto.py:835` | c | Tự chạy lại có giới hạn (pha 1) |
| 13 | Chuỗi chuyện: viết + duyệt dàn ý | `features/story/StoryStudio.tsx:277` | a | Một lần mỗi chuỗi |
| 14 | Chuỗi chuyện: viết tập, duyệt lời tập, tạo video | `StoryStudio.tsx:317, 390, 399` | b/c | Viết tập + tạo video tự động được. **Duyệt lời** nên giữ cho người, hoặc gộp vào duyệt video (pha 5) |
| 15 | Duyệt video | `features/queue/QueueView.tsx:384` → `POST /api/videos/{id}/approve` | **a** | Luật cứng 4 |
| 16 | Chọn giờ đăng | `QueueView.tsx:127` | c | `schedule_approved` đã tự xếp khi `auto_schedule = True` |
| 17 | Duyệt cả lô | `features/auto/BatchView.tsx:274/290` → `api/auto.py:402` | a | Đã có cho lô. Mở rộng thành màn hình duyệt chung (pha 6) |
| 18 | Đăng ngay | `QueueView.tsx:524` | a | Tuỳ chọn, chỉ cho video đã duyệt |

### 1.3 Số lần bấm cho 4 việc thường làm (đếm theo nút trong code)

Không tính chuyển trang và gõ chữ. "Sau" là sau khi làm xong các pha bên dưới.

| Việc | Bây giờ | Các bước bấm bây giờ | Sau |
|---|---|---|---|
| 1 video từ sản phẩm (Tạo video 8 bước) | ~12 | nguồn → sản phẩm → tiếp → tạo ý tưởng → chọn ý → tạo video → duyệt cảnh → tạo cảnh → dựng → duyệt → chọn giờ → lên lịch | **1** (duyệt; Lái tự động làm phần còn lại) |
| Tự động từ video mẫu | ~5–8 | chọn mẫu → bắt đầu → (Cần sửa: sửa + chấp nhận) → duyệt → chọn giờ → lên lịch | **1** (duyệt), +2 nếu Cần sửa |
| Lô 5 video | ~5 + sửa | cài lô → bắt đầu → duyệt lô → xác nhận (+ sửa từng video Cần sửa) | **2** (chọn cả lô → duyệt) |
| 1 tập chuyện nhiều tập | ~10 | viết tập → xem → duyệt lời → tạo video → duyệt cảnh → tạo cảnh → dựng → duyệt → chọn giờ → lên lịch | **1–2** (duyệt lời + video gộp một màn hình) |

---

## 2. Lịch chạy

### 2.1 Đã có

- `scheduler_loop` mỗi 30 giây (`main.py:180`).
- Lái tự động chạy 1 lần/ngày khi `giờ VN >= run_hour` (`autopilot.py:529`). Giữa các lần chỉ đồng bộ và
  xếp lịch video vừa duyệt.
- Kế hoạch `days_ahead` ngày. Tạo video trước `lead_days` ngày. Ô đã quá giờ đăng thì bỏ (`autopilot.py:398`).
- Giới hạn video chưa xong: lỗi 409 thì để lần sau (`autopilot.py:426`).

### 2.2 Còn thiếu

- **Khung giờ chạy** (ví dụ 01:00–06:00): hiện chỉ có "sau giờ X", chạy một mạch.
- **Thứ tự cố định có kiểm soát** cho mọi loại việc. Hiện mỗi phần tự chạy riêng: Lái tự động, lô,
  chuỗi chuyện (chuỗi chuyện chưa có trong Lái tự động).
- **Luật dừng**: hết khung giờ, chạm trần chi phí ngày, quá nhiều lỗi liền nhau, đầy hàng chờ duyệt.
- **Chuỗi chuyện nhiều tập**: `AutopilotConfig.series_id` có thể trỏ tới chuỗi chuyện, nhưng
  `create_due` gọi `AutoIn` kiểu video lẻ (`autopilot.py:399-414`). Cần đường riêng: viết tập tiếp
  theo dàn ý đã duyệt.

### 2.3 Đề xuất: một bộ lập lịch duy nhất ("Ca chạy đêm")

Một vòng lặp (giữ `scheduler_loop` có sẵn, thêm `nightly.py`). Mỗi ngày mở một **ca** trong khung giờ đã đặt.
Ca làm theo đúng thứ tự, mỗi bước ghi trạng thái vào DB để chạy tiếp được:

1. **Ý tưởng / kế hoạch**: `ensure_plan` (có sẵn), cộng tập tiếp theo của mỗi chuỗi chuyện đang bật.
2. **Kịch bản**: `run_ai_stages` (sản phẩm / tự do) hoặc `write_episode` (chuỗi chuyện).
3. **Cổng chất lượng**: quy chế (`auto.py:553`). Không đạt thì dừng ở "Cần sửa", báo trong bản tóm tắt sáng.
4. **Chia cảnh**.
5. **Giọng, nhạc, chuyển cảnh**: VieNeu trên máy, nhạc tự chọn (`auto_music`).
6. **Dựng** (Remotion).
7. **Hàng chờ duyệt**.
8. **Hàng đăng**: chỉ khi người đã duyệt (`schedule_approved`, có sẵn). Đăng theo `publish_due`, trần 3/ngày.

**Luật dừng ca** (dừng gọn: làm xong bước đang dở của video hiện tại rồi dừng):
- hết khung giờ;
- chạm trần chi phí ngày hoặc tháng;
- 3 lỗi liền nhau ở cùng một bước;
- hàng chờ duyệt đã có ≥ `per_day × 3` video chưa ai duyệt (tránh làm thừa);
- người bấm "Tạm dừng" (`AutopilotConfig.paused`, có sẵn).

---

## 3. Luật chạy khi vắng người

### 3.1 Chi phí
- Thêm **trần ngày** (`AiBudget.daily_vnd`), cạnh trần tháng có sẵn.
- Ca chạy kiểm **trước mỗi lần gọi AI** bằng `ledger.estimate` (`ledger.py:94`). Nếu đã dùng + ước tính > trần
  thì không gọi.
- **Dừng hẳn** khi chạm trần (không chỉ cảnh báo). Phần còn lại chạy bằng luật có sẵn
  (`auto.py:246`, `_ai_or_rules`), hoặc để sang hôm sau.
- Bản tóm tắt sáng ghi: đã tiêu bao nhiêu, còn bao nhiêu.

### 3.2 "Cần sửa"
- Video ở "Cần sửa": **không bao giờ dựng, không bao giờ đăng**. Đây là luật hiện có ở `auto.py:553`; giữ nguyên.
- Ca chạy không tự sửa lần hai (tránh tốn tiền). Chỉ báo để người sửa.

### 3.3 Không có khoá AI
- Ý tưởng và kịch bản dùng luật có sẵn (`source = "rules"`).
- Nếu sản phẩm / chủ đề cần AI mà không có: bỏ ô đó và ghi lý do. Không bịa nội dung.

### 3.4 Thử lại
- Bước AI: tối đa 2 lần, chờ 1 phút rồi 5 phút. Lỗi 429 / 503 thì chờ lâu hơn.
- Cảnh giọng / dựng bị gián đoạn: tự thử lại tối đa 2 lần, thay vì để Lỗi chờ bấm (`pipeline.py:816-818`).
- Đăng: giữ cơ chế có sẵn (`publishing/scheduler.py`, cấp số nhân, `MAX_ATTEMPTS`).

### 3.5 Máy ngủ / tắt / khởi động lại
- Mọi bước đã ghi trạng thái (`AutoRun.stage`, `stages_json`, `state_json`), nên khi bật lại thì **chạy tiếp từ bước cuối**.
- **Không dựng trùng**: trước khi dựng, kiểm tra `final-v{n}.mp4` và trạng thái video. Job dựng dùng khoá theo `video_id`.
- **Không đăng trùng**: `publish_due` đã bỏ qua video đã `PUBLISHED` (`publishing/scheduler.py:57`).
  Thêm khoá theo `video_id` khi đang đăng.
- Giờ đăng đã qua trong lúc máy ngủ: **không đăng dồn**. Xếp sang giờ trống gần nhất, vẫn theo giới hạn ngày.

### 3.6 Windows
- **Khởi động 3 máy chủ khi đăng nhập**: một script `scripts/start-reelaff.ps1`, chạy bằng Task Scheduler ("At log on"):
  - backend: `uvicorn` **không** `--reload`, cổng 8000;
  - giao diện: `npm run build` một lần rồi `npm start`, cổng 3000;
  - TTS VieNeu chạy trong backend.
- **Task Scheduler**: thêm một tác vụ "Wake the computer to run this task" lúc đầu khung giờ, để mở máy dậy từ Sleep.
- **Nguồn điện**: Power Options → khi cắm sạc thì Sleep = "Never", hoặc để ngủ nhưng bật "Allow wake timers".
  Tắt "Hibernate" khi đang chạy ca nếu dùng laptop.
- **Không chạy với quyền Admin**. Ghi log ra `backend/logs/` (không ghi khoá).

---

## 4. Đăng bài

- **Giữ người duyệt trước mọi bài đăng Facebook.** Lý do: CLAUDE.md luật 4, "Người duyệt trước khi đăng… Không có
  đường tắt", và `publishing/rules.py` từ chối video chưa duyệt. Video AI có thể sai sự thật, sai giá hoặc sai sản
  phẩm, và Fanpage chịu trách nhiệm. Vì vậy **không có kế hoạch đăng khi vắng người**.
- **Màn hình duyệt hàng loạt** (pha 6), mỗi sáng:
  - danh sách video đêm qua, mỗi video có xem nhanh, lời, caption, bình luận đầu (link), giờ đăng dự kiến;
  - nút cho từng video: Duyệt · Sửa · Bỏ; nút "Duyệt các video đã chọn";
  - duyệt xong thì `schedule_approved` tự xếp giờ, trần 2–3 Reel/ngày.
- **Có thể làm sau, chưa khuyến nghị**: tự duyệt có giới hạn, chỉ khi bạn bật rõ ràng. Ví dụ chỉ video chuỗi
  chuyện đã duyệt dàn ý, chỉ kênh đã chạy ổn 30 ngày, tối đa 1 video/ngày, có thể thu hồi trong 1 giờ.
  Việc này sẽ đổi luật cứng 4, nên chỉ cân nhắc khi chính bạn yêu cầu.

---

## 4b. Phạm vi đa tài khoản

Mục tiêu bạn đặt ra: app tự quản lý nhiều tài khoản, làm nhiều video, thay phần lớn việc của người.
Phần này nói rõ làm được gì và không làm gì.

### 4b.1 Hiện trạng
- Mỗi bản cài chỉ đăng lên **một Fanpage**: `fb_page_id`, `fb_page_token` trong `backend/src/reelaff/config.py:36-37`.
- Giới hạn 2–3 Reel/ngày tính chung (`publishing/rules.py:15`).

### 4b.2 Được phép (sẽ đưa vào kế hoạch)
- **Nhiều Fanpage hoặc thương hiệu mà bạn sở hữu / quản trị.** Mỗi Page kết nối qua Graph API chính thức,
  với token riêng, lưu ngoài git (luật 1 và 8).
- **Giới hạn theo từng Page**: 2–3 Reel/ngày cho mỗi Page, khoảng cách giờ đăng riêng (luật 3).
- **Nội dung riêng cho từng Page**: mỗi Page có chủ đề, nhân vật, giọng, chuỗi riêng. Video làm cho Page nào thì
  chỉ đăng lên Page đó.
- **Lịch riêng cho từng Page**: kế hoạch tuần, giờ đăng, hàng chờ duyệt lọc theo Page.
- **Shopee**: chỉ Shopee Affiliate Open API (luật 5), mỗi tài khoản affiliate bạn đứng tên có app / khoá riêng.
  Sub ID theo Page để báo cáo tách được.
- Pha mới (sau pha 7): **Pha 8, nhiều Page**: bảng `Page` (tên, id, token được mã hoá, giới hạn/ngày),
  `Video.page_id`, `AutopilotConfig` theo Page, bộ lọc Page ở Hàng đợi / Kho video / Báo cáo.

### 4b.3 Không làm (ngoài phạm vi, không có cách lách)
| Việc | Lý do |
|---|---|
| Chạy nhiều **tài khoản cá nhân**, tài khoản ảo / giả | Luật 1: chỉ Fanpage qua Graph API, không tự động hoá trang cá nhân hay nhóm, không trình duyệt giả lập. Chính sách Facebook cấm tài khoản giả |
| Đăng **cùng một video hoặc video gần giống** lên nhiều Page / tài khoản | Bị coi là nội dung trùng lặp / spam; sai luật 9 (nội dung trung thực, có giá trị riêng) |
| Bỏ bước **người duyệt** trước khi đăng | Luật 4: "Không có đường tắt" |
| **Scrape** Shopee, Facebook, TikTok… | Luật 5; không tải / cào video của nền tảng |
| Đăng từ tài khoản / Page **không phải của bạn** hoặc bạn không được quyền quản trị | Chỉ dùng token Page do chính bạn cấp qua Graph API |
| Bất kỳ cách nào để **giấu việc các tài khoản liên quan nhau** (đổi IP, giả thiết bị, proxy xoay vòng…) | Là hành vi né kiểm duyệt của nền tảng; dễ bị khoá cả cụm tài khoản |

### 4b.4 "Thay việc của người" làm được tới đâu
- **App làm được**: tìm ý tưởng, viết lời, chia cảnh, chọn nhân vật / giọng / nhạc, dựng video, xếp lịch đăng,
  đăng đúng giờ sau khi đã duyệt, báo cáo hoa hồng và chi phí.
- **Vẫn cần người**:
  - duyệt bài trước khi đăng (mỗi sáng, duyệt cả lô);
  - kiểm tra chính sách / sự thật khi nội dung nhạy cảm;
  - cấp và gia hạn khoá, token, giấy phép (nhạc, font).
- Ước tính thời gian của người khi chạy đủ: khoảng 10–15 phút mỗi sáng cho mỗi Page.

---

## 5. Các pha

Mỗi pha khoảng một ngày, có test và tiêu chí "xong". Không gọi AI trả phí khi test (dùng giả lập).

### Pha 1: Tự chạy lại sau gián đoạn (rẻ, có ích ngay)
- **Mục tiêu**: máy tắt hay ngủ giữa chừng thì bật lại tự chạy tiếp, không cần bấm "Thử lại".
- **File**: `storyboard/pipeline.py` (`recover_interrupted`), `auto.py` (`recover_runs`, `advance_runs`), `jobs/queue.py`.
- **Test**: giả lập dừng giữa bước giọng / dựng; khởi động lại thì cảnh tự xếp lại, video không dựng hai lần.
- **Xong khi**: 3 lần ngắt giả lập liên tiếp vẫn ra đúng 1 file `final` và đúng trạng thái "Chờ duyệt".

### Pha 2: Trần chi phí ngày + dừng cứng
- **Mục tiêu**: không bao giờ vượt trần ngày / tháng khi vắng người.
- **File**: `models.py` (`AiBudget.daily_vnd`), `db.py` (thêm cột), `ledger.py` (`budget_state`, kiểm trước khi gọi), trang Cài đặt chi phí.
- **Test**: trần 1.000đ, ước tính 1.500đ thì không gọi AI, chuyển sang luật. Ghi lý do.
- **Xong khi**: test qua; trang Chi phí hiện "hôm nay / trần ngày".

### Pha 3: Khởi động cùng Windows
- **Mục tiêu**: bật máy, đăng nhập là 3 phần tự chạy.
- **File**: `scripts/start-reelaff.ps1`, `scripts/install-task.ps1` (tạo tác vụ Task Scheduler), `docs/INSTALL.md`.
- **Test**: chạy script trên máy, kiểm tra cổng 8000 / 3000 trả lời; gỡ tác vụ được.
- **Xong khi**: khởi động lại máy, sau 2 phút mở được http://localhost:3000.

### Pha 4: Ca chạy đêm (khung giờ + thứ tự + luật dừng)
- **Mục tiêu**: một bộ lập lịch có khung giờ, thứ tự cố định và luật dừng ở mục 2.3.
- **File**: `nightly.py` (mới), `autopilot.py` (`autopilot_tick` gọi ca), `models.py` (`AutopilotConfig.window_start/window_end`), `features/autopilot/AutopilotView.tsx`.
- **Test**: hàm thuần cho luật dừng (hết giờ, trần, 3 lỗi, hàng chờ đầy); thời gian giả lập.
- **Xong khi**: chạy giả lập một đêm ra đúng số video, dừng đúng lúc, ghi bản tóm tắt.

### Pha 5: Chuỗi chuyện nhiều tập trong ca chạy
- **Mục tiêu**: mỗi chuỗi đã duyệt dàn ý tự viết tập tiếp và dựng tới "Chờ duyệt", theo lịch (ví dụ 1 tập / 2 ngày).
- **File**: `story.py`, `api/stories.py` (tách phần viết / tạo video ra hàm gọi được từ nền), `nightly.py`, `models.py` (lịch của chuỗi).
- **Test**: chuỗi 3 tập giả lập; giữ đúng giọng đã ghim; tập sau chỉ làm khi tập trước đã duyệt.
- **Xong khi**: giả lập 3 đêm ra 3 tập theo thứ tự, không tập nào được đăng khi chưa duyệt.

### Pha 6: Màn hình duyệt buổi sáng
- **Mục tiêu**: duyệt mọi video đêm qua ở một chỗ, duyệt nhiều video một lần.
- **File**: `features/queue/ReviewMorning.tsx` (mới), `api/queue.py` (duyệt nhiều), `autopilot.py` (`digest` dòng 542).
- **Test**: duyệt 3 / bỏ 1 / sửa 1; video "Cần sửa" không duyệt được.
- **Xong khi**: từ 5 video tới xếp lịch xong trong ≤ 3 lần bấm.

### Pha 7: Báo cáo và cảnh báo
- **Mục tiêu**: sáng mở app thấy ngay: đêm qua làm gì, lỗi gì, tốn bao nhiêu, cái gì chờ bạn.
- **File**: `autopilot.py` (`digest`), trang Tổng quan, thông báo trong app.
- **Test**: bản tóm tắt đúng số liệu với dữ liệu giả lập.
- **Xong khi**: bản tóm tắt hiện đủ 4 mục: đã làm, lỗi, chi phí, chờ duyệt.

---

## 6. Rủi ro và câu hỏi cho bạn

**Rủi ro**
- Máy ngủ hoặc mất điện giữa ca: pha 1 + 3.5 xử lý; vẫn có thể lỡ giờ đăng (sẽ dời giờ, không đăng dồn).
- Tốn tiền AI khi vắng người: pha 2, dừng cứng.
- Làm thừa video không ai duyệt: luật dừng "hàng chờ đầy".
- Máy nóng / chậm khi dựng nhiều video liền: giới hạn số video mỗi ca.
- Facebook từ chối bài: đã có thử lại và lý do tiếng Việt; không đăng bằng cách khác.

**Câu hỏi cần bạn quyết: mặc định đề xuất (chỉ cần gật đầu, hoặc sửa con số)**
1. **Trần chi phí AI**: 50.000đ/ngày, 500.000đ/tháng. Chạm trần thì **dừng gọi AI, chờ sang ngày / tháng sau**.
   Không chuyển sang làm bằng luật rồi đưa thẳng lên hàng đăng.
2. **Khung giờ chạy**: 01:00–06:00, tối đa **5 video mỗi đêm cho mỗi Page** bạn sở hữu.
3. **Máy**: để bật trong khung giờ; tắt Sleep khi cắm sạc, có hẹn giờ đánh thức (Task Scheduler "Wake the computer").
4. **Đăng**: giữ duyệt tay trước khi đăng; duyệt cả lô **một lần mỗi sáng**.
5. **Chuỗi chuyện**: tối đa **1 tập/ngày** mỗi chuỗi; duyệt dàn ý **một lần** cho mỗi chuỗi; duyệt lời tập cùng lúc
   duyệt lô buổi sáng.
