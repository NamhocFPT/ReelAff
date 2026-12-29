# CLAUDE.md — Quy tắc làm việc cho AI trong dự án ReelAff

> File này là "luật" cho mọi phiên AI (Claude Code, Codex, Cursor...). Đọc hết trước khi làm.
> Tài liệu viết tiếng Việt; tên biến, hàm, file, commit dùng tiếng Anh.

## 1. Dự án là gì

**ReelAff** là công cụ chạy trên **máy tính cá nhân (Windows)** giúp vận hành một Fanpage Facebook
làm **Shopee Affiliate** bằng Reels review sản phẩm:

```
chọn sản phẩm → ý tưởng/kịch bản (Claude API) → giọng đọc (VieNeu-TTS preset)
→ phụ đề karaoke (faster-whisper) → dựng video 9:16 (Remotion) → DUYỆT TAY
→ đăng Fanpage (Graph API, link aff ở bình luận đầu) → báo cáo theo Sub ID (Shopee Open API)
```

Chi tiết: `docs/PROJECT_CONTEXT.md`, kiến trúc: `docs/ARCHITECTURE.md`, kế hoạch: `docs/ROADMAP.md`,
Shopee Open API: `docs/SHOPEE_OPEN_API.md`.

## 2. Quy trình BẮT BUỘC cho mỗi phiên AI

1. **Bắt đầu phiên** — đọc theo thứ tự:
   1. `CLAUDE.md` (file này)
   2. `docs/PROJECT_CONTEXT.md`
   3. `docs/ROADMAP.md`
   4. File mới nhất trong `docs/sessions/` (sắp theo tên `YYYY-MM-DD-*.md`)
2. **Nêu kế hoạch phiên**: viết ngắn gọn sẽ làm gì, thuộc mục nào trong ROADMAP, file nào bị ảnh hưởng.
3. **Code từng bước nhỏ**: mỗi bước một thay đổi có thể kiểm tra được; không viết lại cả module khi chỉ cần sửa một phần.
4. **Test ngay khi xong một chức năng / một giai đoạn**:
   - Viết test cho chức năng vừa làm (backend: pytest; frontend & video: Vitest).
   - Chạy test + lint của phần bị ảnh hưởng **ngay lập tức**, sửa tới khi xanh.
   - **Không bao giờ** skip, xoá, comment hoặc nới lỏng test để cho qua. Test sai thì sửa test có lý do ghi trong session note.
5. **Kết thúc phiên**:
   - Viết `docs/sessions/YYYY-MM-DD-<chu-de>.md` theo `docs/sessions/TEMPLATE.md`
     (đã làm gì, quyết định, kết quả test chính xác, vấn đề còn mở, bước tiếp theo).
   - Cập nhật checkbox trong `docs/ROADMAP.md`.
   - Quyết định kiến trúc quan trọng → thêm ADR vào `docs/decisions/NNNN-ten.md`.

## 3. Quy tắc cứng (không được vi phạm)

| # | Quy tắc |
|---|---------|
| 1 | Facebook: **chỉ đăng lên Fanpage qua Graph API** (Reels Publishing API). Không tự động hoá trang cá nhân, nhóm, không dùng trình duyệt giả lập. |
| 2 | Link affiliate đặt ở **bình luận đầu tiên**, không nhét vào caption hay lời thoại. |
| 3 | Tối đa **2–3 Reels/ngày** (mặc định 2, trần cứng 3 — `publishing/rules.py`). |
| 4 | **Người duyệt trước khi đăng**: chỉ video `approved`/`scheduled` mới được đăng. Không có đường tắt. |
| 5 | Shopee: **chỉ dùng Shopee Affiliate Open API**. Cấm scrape/crawl website hay app Shopee. |
| 6 | Giọng đọc: **chỉ giọng preset của VieNeu-TTS**. Cấm nhân bản (clone) giọng người thật. |
| 7 | **Không dùng F5-TTS tiếng Việt** (giấy phép CC-BY-NC, không dùng thương mại). |
| 8 | **Không commit bí mật**. Chỉ `.env.example` với giá trị giả. `.env`, token, cookie, file model nằm ngoài git. |
| 9 | Nội dung review trung thực: không bịa tính năng, không hứa hẹn sai, không dùng hình/tên người thật khi chưa được phép. |
| 10 | Code gọi Claude dùng SDK chính thức `anthropic`, model mặc định `claude-opus-5-5` (cấu hình qua `CLAUDE_MODEL`). |
| 11 | **Không gọi AI trả phí khi phát triển / kiểm thử.** Không dùng khoá Gemini / Claude đã lưu của người dùng để test (chia cảnh, Xoay mới, phân tích mẫu, chấm điểm, tạo ảnh, chạy thử đầu-cuối). Dùng mock, dữ liệu ghi sẵn, giọng đọc và bộ dựng cục bộ (miễn phí). Guard: `ai/guard.py` — pytest luôn chặn; máy chủ chạy thử đặt `REELAFF_NO_REAL_AI=1`; chỉ gọi thật với `REELAFF_ALLOW_REAL_AI=1` khi người dùng đồng ý trả phí. Việc chỉ kiểm được bằng gọi thật: báo việc đó + chi phí ước tính để người dùng quyết. |

## 4. Stack & bản đồ thư mục

| Phần | Công nghệ | Thư mục |
|------|-----------|---------|
| Backend | Python 3.11+, FastAPI, SQLModel (SQLite → Postgres), uv, ruff, pytest | `backend/` |
| Frontend | Next.js 16 (App Router) + TypeScript + Tailwind v4, Recharts, Vitest + Testing Library, ESLint | `frontend/` |
| Video | Remotion 4 (TypeScript), zod schema, Vitest | `video/` |
| Tài liệu | Markdown | `docs/` |

```
backend/src/reelaff/
  config.py            # đọc .env
  models.py            # User, AuthSession, Integration, Product, Idea, Video, Scene, Job, Conversion, BrandKit, StockAsset, Character, Series, AutoRun
  db.py                # engine/session
  main.py              # tạo FastAPI app, gắn router
  security.py          # băm mật khẩu, token phiên, mã hoá khoá API (Fernet), che secret
  api/                 # router: auth, integrations, catalog (sản phẩm thủ công), shopee, content, ideas (Vẹt lên ý tưởng + nháp bài đăng), storyboard (phân cảnh), brand (bộ nhận diện + hồ sơ kênh), stock (cảnh nền), reports
  ai/llm.py            # nhà cung cấp AI: GeminiLLM (JSON theo schema, thử lại khi sai JSON, 429 -> chờ / model nhẹ / báo số giây) + ClaudeLLM; chọn ở Cài đặt (api/deps.ai_client)
  characters.py        # thư viện nhân vật (loài, phụ kiện, biểu cảm), người dẫn mặc định, chuỗi video + đánh số tập; api/characters.py
  rebuild.py           # worker: "Lưu & dựng lại" -> mọi cảnh xong thì dựng video; api/editor.py (props xem trước, nhân bản cảnh, nhạc nền, dựng lại)
  auto.py              # "Tự động tạo video": ý tưởng -> chọn -> kịch bản (chế độ AUTO, không bịa trải nghiệm) -> cảnh -> giọng -> phụ đề -> dựng -> dừng ở Chờ duyệt; lưu tiến độ để chạy tiếp; api/auto.py
  stock/               # Pexels/Pixabay: providers.py (tìm/lấy theo id), keywords.py (gợi ý từ khoá), store.py (tải + cache + ghi công)
  storyboard/split.py  # kịch bản -> 4–8 cảnh (Claude, lỗi thì chia bằng luật) + luật cứng + tự gán mẫu cảnh / tư thế vẹt
  freeform.py          # video nội dung tự do (không sản phẩm): bối cảnh, chủ đề kênh, chia cảnh theo mẫu Talk/Dialogue/ListTips/FactCard/QandA/Story, [KIỂM TRA THÔNG TIN: …], has_affiliate
  storyboard/pipeline.py # từng cảnh: giọng -> mốc chữ -> ảnh xem trước; ghép video cuối; worker chạy nền
  products/shopee.py   # Shopee Affiliate Open API client (offers, short link, báo cáo scrollId)
  products/subids.py   # quy ước 5 Sub ID
  ideas/               # persona.py (hồ sơ kênh), ideator.py (Claude: ý tưởng + 2 kịch bản), templates.py (mẫu có sẵn khi chưa có khoá), content.py (chỗ [ĐIỀN TRẢI NGHIỆM THẬT], bỏ link, câu kết), topics.py (ý tưởng + kịch bản theo chủ đề, không cần sản phẩm)
  tts/engine.py        # VieNeu wrapper, danh sách giọng preset
  subtitles/whisper.py # faster-whisper wrapper, xuất SRT/JSON karaoke
  jobs/queue.py        # hàng đợi job trong DB
  publishing/          # rules.py (luật đăng), facebook.py (Graph API), service.py (đăng 1 video), schedule.py (giờ VN, giới hạn/ngày, khoảng cách, gợi ý giờ vàng), scheduler.py (bộ hẹn giờ: đăng video tới giờ, thử lại, lý do tiếng Việt)
  workflow.py          # tiến trình 8 bước của một video (trạng thái + ai làm)
  api/queue.py         # Hàng đợi đăng, lên lịch / đăng ngay, Kho video (nhân bản, lưu trữ, xoá), tiến trình, danh sách "Bắt đầu"
  reports/service.py   # nhập conversion, tổng hợp theo Sub ID / trạng thái
backend/scripts/voice_samples.py  # tạo mẫu 10 giọng VieNeu
frontend/src/
  app/(auth)/          # /login, /register (không có sidebar)
  app/(app)/           # các trang cần đăng nhập: / auto (Tự động tạo video) characters (Nhân vật & chuỗi) products ideas videos (Kho video) queue (Hàng đợi đăng) guide reports settings; review + schedule chuyển hướng về queue
  proxy.ts             # chặn trang khi chưa đăng nhập (Next 16: proxy thay middleware)
  components/          # layout (Sidebar, Topbar), ui (Card, KpiCard, DataTable...), charts
  features/            # auth, brand (+ Hồ sơ kênh), dashboard, freeform (Tạo video tự do), ideas (Ý tưởng, ScriptComposer), library (Thư viện cảnh), videos (Kho video), queue (Hàng đợi đăng), workflow (thanh tiến trình + nội dung hướng dẫn từng bước), onboarding, guide, products, reports, settings (sections.ts: nhóm + link sâu, dirty.tsx: báo chưa lưu), storyboard
  lib/api.ts           # lớp API client (gọi /api/* cùng origin) · lib/useApi.ts: hook tải dữ liệu
  test/fixtures.ts     # dữ liệu giả CHỈ dùng trong test
  styles/tokens.ts     # DESIGN TOKENS — nguồn duy nhất cho màu/spacing/chữ
video/src/templates/ReviewNhanh/  # template 9:16/1:1/16:9, props `scenes` (hoặc `lines` kiểu cũ) + schema; scenes.tsx = 12 mẫu cảnh (6 sản phẩm + 6 nội dung tự do), settings.tsx = 7 bối cảnh vẽ sẵn
video/src/mascot/     # linh vật "Vẹt" SVG tự vẽ (Parrot.tsx) + bạn diễn "Mây" (Buddy.tsx) + tư thế/cử động (pose.ts) + Character.tsx (mọi nhân vật: 7 loài, phụ kiện, biểu cảm — cùng thông số = cùng hình); frontend import qua alias @video/*
docs/                  # PROJECT_CONTEXT, ARCHITECTURE, ROADMAP, DESIGN, sessions/, decisions/
```

## 5. Lệnh (PowerShell, chạy từ thư mục gốc repo)

Mạng máy này cần chứng chỉ hệ thống: dùng `uv ... --system-certs` (hoặc `$env:UV_SYSTEM_CERTS="1"`).

| Việc | Backend (`cd backend`) | Frontend (`cd frontend`) | Video (`cd video`) |
|------|------------------------|--------------------------|--------------------|
| Cài | `uv sync --system-certs` | `npm install` | `npm install` |
| Cài phần nặng | `uv sync --extra tts --extra subtitles --system-certs` | — | — |
| Chạy dev | `uv run uvicorn reelaff.main:app --reload --port 8000` | `npm run dev` (http://localhost:3000) | `npm run studio` |
| Test | `uv run pytest` | `npm test` | `npm test` |
| Lint | `uv run ruff check .` và `uv run ruff format --check .` | `npm run lint` và `npm run typecheck` | `npm run lint` |
| Build/Render | — | `npm run build` | `npm run render` |

**Trước khi kết thúc phiên phải chạy test + lint của mọi phần đã sửa và ghi kết quả vào session note.**

## 6. Quy ước code

- Python: type hints đầy đủ, ruff (line 100), hàm thuần cho luật nghiệp vụ (dễ test), I/O tách sau `Protocol` để mock (TTS, Whisper, Graph API, Shopee, Claude).
- Thư viện nặng (`vieneu`, `faster_whisper`) **import lười** bên trong class, để test chạy không cần cài.
- TypeScript: `strict`, không `any`; component trình bày nhận props, gọi dữ liệu qua `src/lib/api.ts`.
- UI: **mọi màu/khoảng cách/chữ lấy từ `src/styles/tokens.ts` + khối `@theme` trong `globals.css`**. Không hard-code màu mới trong component.
- Văn bản hiển thị cho người dùng: tiếng Việt. Identifier, commit message: tiếng Anh (`feat:`, `fix:`, `docs:`, `test:`, `chore:`).
- Mỗi Reel có một **Sub ID** riêng (`reel_<id>`) để đo chuyển đổi.
- Không thêm dependency mới nếu không cần; nếu thêm, ghi lý do vào session note.

## 7. Khi không chắc

- API bên ngoài (Meta, Shopee, VieNeu) thay đổi thường xuyên: kiểm chứng tài liệu chính thức, ghi nguồn vào session note.
- Việc có thể vi phạm quy tắc cứng → dừng lại và hỏi người dùng.
