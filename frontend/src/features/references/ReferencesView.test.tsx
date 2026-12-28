import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { Reference, ReferenceApply } from "@/lib/types";
import { routeFetch } from "@/test/fixtures";

import { ReferencesView } from "./ReferencesView";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
  push.mockReset();
});

const REF: Reference = {
  id: 7,
  title: "Mẹo ngủ trưa đúng cách",
  source_kind: "tiktok",
  source_url: "https://www.tiktok.com/@b/video/2",
  attribution: "Bạn B · TikTok",
  transcript: "Bạn có biết ngủ trưa quá 30 phút sẽ mệt hơn không?",
  duration_s: 18,
  cuts: 6,
  pacing: { words: 12, duration_s: 18, words_per_sec: 0.67, cuts: 6, cuts_per_10s: 3.3 },
  analysis: {
    title: "Mẹo ngủ trưa đúng cách",
    topic: "Ngủ trưa",
    hook_type: "Câu hỏi",
    hook_text: "Hỏi người xem về thói quen ngủ trưa",
    beats: [
      { name: "Mở đầu", purpose: "Câu hỏi gây tò mò", seconds: 3 },
      { name: "Kêu gọi", purpose: "Mời theo dõi", seconds: 3 },
    ],
    on_screen_text: "Chữ to",
    cta: "Theo dõi kênh",
    techniques: ["Mở bằng câu hỏi"],
    why_it_works: ["Ngắn gọn"],
    weak_points: ["Thiếu ví dụ"],
    tone: "Thân thiện",
  },
  provider: "rules",
  note: "Chưa có khoá AI — phân tích bằng luật.",
  video_id: null,
  created_at: "2026-12-25T05:00:00",
};

const APPLY = {
  hook: "Ngủ trưa kiểu này mới đúng!",
  points: [],
  example: "",
  tip: "",
  cta: "Theo dõi Vẹt Biết Hết nhé!",
  narration: ["Ngủ trưa kiểu này mới đúng!", "Theo dõi Vẹt Biết Hết nhé!"],
  caption: "Mẹo ngủ trưa.",
  hashtags: ["ngutrua"],
  first_comment: "",
  disclosure: "",
  source: "rules",
  length: "short",
  mode: "remix",
  note: "Mẫu dự phòng – thêm khoá Gemini để AI viết hay hơn",
  slots: [],
  words: 9,
  seconds: 3,
  length_label: "Ngắn ~20 giây",
  script: "Ngủ trưa kiểu này mới đúng!\nTheo dõi Vẹt Biết Hết nhé!",
  ai_error: "",
  topic: "Ngủ trưa",
  product_id: null,
  originality: { max_run: 3, phrase: "ngủ trưa", dropped: [], rewrites: 0, ok: true, limit: 8 },
  reference: { id: 7, title: REF.title, attribution: REF.attribution, source_url: REF.source_url },
} as unknown as ReferenceApply;

describe("ReferencesView", () => {
  it("link Facebook không tự tải: hiện hướng dẫn dán lời thoại, rồi phân tích và lưu mẫu", async () => {
    let saved: Reference[] = [];
    const bodies: unknown[] = [];
    routeFetch({
      "GET /api/references": () => saved,
      "GET /api/videos": [],
      "GET /api/products": [],
      "POST /api/references/link": (init?: RequestInit) => {
        const b = JSON.parse(String(init?.body));
        bodies.push(b);
        if (!b.transcript) return { needs_transcript: true, kind: "facebook", meta: {}, message: "Facebook không cho phép tải video tự động. Hãy dán lời thoại / caption, hoặc tải lên file video bạn có quyền dùng." };
        saved = [REF];
        return { ...REF, needs_transcript: false };
      },
    });
    render(<ReferencesView />);
    await userEvent.type(await screen.findByRole("textbox", { name: "Link video mẫu" }), "https://www.facebook.com/reel/1");
    await userEvent.click(screen.getByRole("button", { name: "Phân tích" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Facebook không cho phép tải video tự động");
    expect(screen.getByRole("button", { name: "Phân tích" })).toBeDisabled();
    await userEvent.type(screen.getByRole("textbox", { name: "Lời thoại video mẫu" }), "Bạn có biết ngủ trưa quá 30 phút sẽ mệt hơn không?");
    await userEvent.click(screen.getByRole("button", { name: "Phân tích" }));
    expect(await screen.findByText("3 giây đầu")).toBeInTheDocument();
    expect(screen.getByText("Nguồn: Bạn B · TikTok")).toBeInTheDocument();
    expect(screen.getByText("3.3")).toBeInTheDocument();
    expect(within(screen.getByRole("list", { name: "Danh sách mẫu tham khảo" })).getByText(REF.title)).toBeInTheDocument();
    expect(bodies).toHaveLength(2);
  });

  it("xoay mới nội dung: hiện kiểm tra trùng lời và đưa sang Video tự do bằng bản nháp", async () => {
    routeFetch({
      "GET /api/references": [REF],
      "GET /api/videos": [],
      "GET /api/products": [],
      "POST /api/references/7/apply": APPLY,
    });
    render(<ReferencesView />);
    await userEvent.click(await screen.findByRole("radio", { name: /Xoay mới nội dung/ }));
    await userEvent.click(screen.getByRole("button", { name: "Xoay mới nội dung" }));
    expect(await screen.findByText(/Không trùng lời gốc/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Dùng trong Video tự do" }));
    expect(push).toHaveBeenCalledWith("/create?source=topic&mode=manual&count=one&step=2");
    const draft = JSON.parse(window.localStorage.getItem("reelaff.draft.free") || "{}");
    expect(draft.script).toBe(APPLY.script);
    expect(draft.caption).toContain("#ngutrua");
  });

  it("xoay mới lạc ý chính: cảnh báo đỏ, liệt kê ý thiếu và thông tin cần kiểm tra", async () => {
    routeFetch({
      "GET /api/references": [REF],
      "GET /api/videos": [],
      "GET /api/products": [],
      "POST /api/references/7/apply": {
        ...APPLY,
        fidelity: { ok: false, score: 3, coverage: 0.25, missing: ["Henry Norris"], unverified: ["năm mươi lăm thế kỷ trước"], reason: "Nói về chăn gối, không phải đi vệ sinh", checked_by: "gemini", retried: true },
        core: { topic: "Nghề hầu vua đi vệ sinh ở Anh", hook: "", payoff: "", facts: [], entities: [], teaser: "", hashtags: [] },
      },
    });
    render(<ReferencesView />);
    await userEvent.click(await screen.findByRole("radio", { name: /Xoay mới nội dung/ }));
    await userEvent.click(screen.getByRole("button", { name: "Xoay mới nội dung" }));
    expect(await screen.findByText(/Chưa giữ đúng ý chính \(3\/10\)/)).toHaveClass("text-danger");
    expect(screen.getByText(/Ý chính: Nghề hầu vua đi vệ sinh ở Anh/)).toBeInTheDocument();
    expect(screen.getByText(/Còn thiếu: Henry Norris/)).toBeInTheDocument();
    expect(screen.getByText("năm mươi lăm thế kỷ trước")).toBeInTheDocument();
  });

  it("áp dụng cấu trúc cần sản phẩm hoặc chủ đề", async () => {
    routeFetch({ "GET /api/references": [REF], "GET /api/videos": [], "GET /api/products": [] });
    render(<ReferencesView />);
    expect(await screen.findByRole("button", { name: "Viết theo cấu trúc" })).toBeDisabled();
    await userEvent.type(screen.getByRole("textbox", { name: "Chủ đề áp dụng" }), "Uống nước");
    expect(screen.getByRole("button", { name: "Viết theo cấu trúc" })).toBeEnabled();
  });
});
