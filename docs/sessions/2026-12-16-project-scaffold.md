# Phiên 2026-12-16 — Khởi tạo dự án (scaffold)

- **Người/AI thực hiện:** Claude Code (theo yêu cầu của chủ dự án)
- **Mục ROADMAP liên quan:** Phase 0

## Kế hoạch đầu phiên

- Clone repo `NamhocFPT/ReelAff` (repo trống) vào `C:\Users\ASUS\Documents\AFFREEL\ReelAff`.
- Dựng monorepo `backend/`, `frontend/`, `video/`, `docs/` + quy tắc AI, mỗi phần có test thật.
- Thử cài VieNeu-TTS và tạo mẫu 10 giọng để chọn giọng thương hiệu.

## Đã làm

- **Backend** (`backend/`): FastAPI + SQLModel; module products (Shopee Open API client + chữ ký SHA256 + mock),
  ideas (Claude `beta.messages.parse` structured output, fallback phía server, mock), tts (VieNeu wrapper +
  MockTTS + danh sách 10 giọng preset, chặn giọng ngoài danh sách), subtitles (faster-whisper wrapper, xuất SRT/JSON),
  jobs (hàng đợi trong DB có retry), publishing (luật đăng + Graph API Reels 3 pha + bình luận đầu), reports (gộp theo Sub ID).
  API: `/health`, `/api/voices`, `/api/products/search`, `/api/products`, `/api/videos`, approve/reject, `/api/reports/status`.
- **Frontend** (`frontend/`): Next.js 16 + Tailwind v4 + Recharts; 8 trang (Tổng quan, Sản phẩm, Ý tưởng, Video,
  Hàng chờ duyệt, Lịch đăng, Báo cáo, Cài đặt); design tokens tập trung `src/styles/tokens.ts`; lớp API client
  `src/lib/api.ts` dùng dữ liệu mẫu.
- **Video** (`video/`): Remotion 4, composition `ReviewNhanh` 1080×1920 @30fps, schema zod cho props, phụ đề karaoke
  (dùng mốc từ whisper hoặc chia đều), CTA cuối video. Render thử 1 khung (frame 60) thành công, chữ tiếng Việt hiển thị đúng.
- **Tài liệu**: CLAUDE.md (quy trình phiên + quy tắc cứng), AGENTS.md, PROJECT_CONTEXT, ARCHITECTURE, ROADMAP, DESIGN, ADR 0001, README Windows.
- **VieNeu**: cài `vieneu 3.8.7` qua extra `tts`; API thật: `Vieneu(mode="v3turbo")`, `infer(text, voice=...)`, `save(audio, path)`.
  Danh sách 10 giọng editor-pick khớp với file `voices_v3_turbo.json` của gói (giọng mặc định của gói: Hải Đăng).
- **Mẫu giọng**: `scripts/voice_samples.py` đã chạy xong trên CPU (ONNX), tạo 10 file trong `backend/samples/voices/`
  (gitignored), mỗi câu ~5–8 giây xử lý. Câu mẫu: "Bình giữ nhiệt này giữ đá suốt hai mươi bốn giờ...".

## Quyết định (và lý do)

- Package Python `reelaff` dưới `backend/src/`; thư viện nặng là extras + import lười → test không cần cài.
- Hàng đợi job dùng bảng `job` trong SQLite (đủ cho 2–3 video/ngày), xem ADR 0001.
- Claude: model `claude-opus-5-5`, effort `medium`, bật `fallbacks="default"` (beta `server-side-fallback-2026-07-01`) khi bị từ chối.
- Máy này cần `--system-certs` cho uv (SSL bị kiểm tra bởi phần mềm trên máy); git dùng `http.sslBackend=schannel` trong repo.
- Không đọc được Figma → giữ bố cục sales dashboard chuẩn, liệt kê token cần đối chiếu trong `docs/DESIGN.md`.

## Kết quả test & lint

| Phần | Lệnh | Kết quả |
|------|------|---------|
| backend | `uv run pytest` | 27 passed |
| backend | `uv run ruff check .` / `ruff format --check .` | All checks passed / 27 files formatted |
| frontend | `npm test` | 3 files, 4 tests passed |
| frontend | `npm run lint` / `npm run typecheck` / `npm run build` | sạch / sạch / build OK (10 route tĩnh) |
| video | `npm test` | 1 file, 8 tests passed |
| video | `npm run lint` (tsc) | sạch |

## Vấn đề còn mở

- Shopee Affiliate Open API: chưa có quyền (KOC thiếu mã số thuế). Tên field GraphQL (`productOfferV2`...) cần kiểm chứng.
- Facebook: chưa có App/Page token; luồng Reels 3 pha cần thử thật trên Fanpage.
- Figma: chưa đối chiếu token.
- Frontend gọi `/api/dashboard`, `/api/ideas`, `/api/reports/sub-ids` — backend chưa có (đang dùng dữ liệu mẫu).
- Chưa có worker chạy job nền và bước gọi Remotion CLI từ backend.

## Bước tiếp theo (cho phiên sau)

1. Chủ dự án nghe mẫu giọng ở `backend/samples/voices/`, chốt 1–2 giọng thương hiệu → cập nhật `DEFAULT_VOICE`.
2. Phase 1: CLI pipeline sản phẩm mẫu → kịch bản (Claude) → TTS → whisper → render Remotion.
3. Thêm endpoint backend còn thiếu cho frontend, tắt dữ liệu mẫu.
