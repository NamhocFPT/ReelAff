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

  it("xoay mới nội dung: hiện kiểm tra trùng lời và đưa sang sửa thêm bằng bản nháp", async () => {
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
    await userEvent.click(screen.getByRole("button", { name: "Sửa thêm rồi mới tạo" }));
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

  it("xoay mới Bám sát: huy hiệu cuốn hút, viết lại vài câu đã chọn, dùng lại cảnh quay của tôi", async () => {
    const bodies: Record<string, unknown>[] = [];
    const engagement = { hook: 9, curiosity: 8, payoff: 8, energy: 9, note: "", score: 8.6, source: 8.4, ok: true, bland: [], retried: true, checked_by: "gemini" };
    routeFetch({
      "GET /api/references": [{ ...REF, source_kind: "upload", own_footage: true }],
      "GET /api/videos": [],
      "GET /api/products": [],
      "POST /api/references/7/apply": (init?: RequestInit) => {
        const b = JSON.parse(String(init?.body ?? "{}"));
        bodies.push(b);
        return b.regen ? { ...APPLY, engagement, narration: ["Ngủ trưa kiểu này mới đúng!", "Câu mới cuốn hơn!"], regen: [1] } : { ...APPLY, engagement };
      },
      "POST /api/references/7/footage-video": { video: { id: 42 } },
    });
    render(<ReferencesView />);
    await userEvent.click(await screen.findByRole("radio", { name: /Xoay mới nội dung/ }));
    expect(screen.getByRole("radio", { name: /Bám sát/ })).toHaveAttribute("aria-checked", "true");
    await userEvent.click(screen.getByRole("button", { name: "Xoay mới nội dung" }));
    expect(await screen.findByText(/Độ cuốn hút 8,6\/10 \(bản gốc 8,4\/10\)/)).toBeInTheDocument();
    expect(bodies[0]).toMatchObject({ mode: "remix", style: "close" });
    await userEvent.click(screen.getByRole("checkbox", { name: "Viết lại câu 2" }));
    await userEvent.click(screen.getByRole("button", { name: /Viết lại câu đã chọn \(1\)/ }));
    expect(await screen.findByText("Câu mới cuốn hơn!")).toBeInTheDocument();
    expect(bodies[1]).toMatchObject({ regen: [1], prev: APPLY.narration });
    await userEvent.click(screen.getByRole("button", { name: /Dùng lại cảnh quay của tôi/ }));
    expect(push).toHaveBeenCalledWith("/videos/42");
  });

  it("video của người khác: không có nút dùng lại cảnh quay, có giải thích bản quyền", async () => {
    routeFetch({ "GET /api/references": [REF], "GET /api/videos": [], "GET /api/products": [], "POST /api/references/7/apply": APPLY });
    render(<ReferencesView />);
    await userEvent.click(await screen.findByRole("radio", { name: /Xoay mới nội dung/ }));
    await userEvent.click(screen.getByRole("radio", { name: /Sáng tạo/ }));
    await userEvent.click(screen.getByRole("button", { name: "Xoay mới nội dung" }));
    expect(await screen.findByText(/lật hay cắt khung không làm thay đổi bản quyền/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Dùng lại cảnh quay/ })).toBeNull();
  });

  it("áp dụng cấu trúc cần sản phẩm hoặc chủ đề", async () => {
    routeFetch({ "GET /api/references": [REF], "GET /api/videos": [], "GET /api/products": [] });
    render(<ReferencesView />);
    expect(await screen.findByRole("button", { name: "Viết theo cấu trúc" })).toBeDisabled();
    await userEvent.type(screen.getByRole("textbox", { name: "Chủ đề áp dụng" }), "Uống nước");
    expect(screen.getByRole("button", { name: "Viết theo cấu trúc" })).toBeEnabled();
  });

  it("lấy nguyên nội dung mẫu: tự sửa tiêu đề, lời thoại, caption rồi tạo video", async () => {
    const f = routeFetch({
      "GET /api/references": [REF],
      "GET /api/videos": [],
      "GET /api/products": [],
      "POST /api/videos": { video: { id: 88 } },
    });
    render(<ReferencesView />);
    await userEvent.click(await screen.findByRole("radio", { name: /Lấy nguyên nội dung mẫu/ }));
    const scriptBox = screen.getByRole("textbox", { name: "Nội dung video mẫu" });
    expect(scriptBox).toHaveValue(REF.transcript);
    await userEvent.clear(scriptBox);
    await userEvent.type(scriptBox, "Ngủ trưa 20 phút là đủ tỉnh táo cho cả buổi chiều.");
    await userEvent.clear(screen.getByRole("textbox", { name: "Tiêu đề video từ mẫu" }));
    await userEvent.type(screen.getByRole("textbox", { name: "Tiêu đề video từ mẫu" }), "Ngủ trưa 20 phút");
    await userEvent.click(screen.getByRole("button", { name: "Tạo video từ nội dung này" }));
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/videos/88"));
    const call = f.mock.calls.find(([u, init]) => String(u).endsWith("/api/videos") && init?.method === "POST");
    expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({
      product_id: null,
      title: "Ngủ trưa 20 phút",
      topic: "Ngủ trưa 20 phút",
      script: "Ngủ trưa 20 phút là đủ tỉnh táo cho cả buổi chiều.",
      reference_id: 7,
      preserve_beats: true,
    });
  });

  it("cho phép sửa trực tiếp lời đọc & caption sau khi viết nội dung từ mẫu", async () => {
    const f = routeFetch({
      "GET /api/references": [REF],
      "GET /api/videos": [],
      "GET /api/products": [],
      "POST /api/references/7/apply": APPLY,
      "POST /api/videos": { video: { id: 91 } },
    });
    render(<ReferencesView />);
    await userEvent.click(await screen.findByRole("radio", { name: /Xoay mới nội dung/ }));
    await userEvent.click(screen.getByRole("button", { name: "Xoay mới nội dung" }));
    await userEvent.click(await screen.findByRole("button", { name: /Sửa trực tiếp tại đây/ }));
    const editBox = screen.getByRole("textbox", { name: "Sửa trực tiếp lời đọc" });
    await userEvent.clear(editBox);
    await userEvent.type(editBox, "Bản tự sửa trực tiếp đủ dài để chia cảnh ngay.");
    await userEvent.click(screen.getByRole("button", { name: "Tạo video từ bản này" }));
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/videos/91"));
    const call = f.mock.calls.find(([u, init]) => String(u).endsWith("/api/videos") && init?.method === "POST");
    expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({
      script: "Bản tự sửa trực tiếp đủ dài để chia cảnh ngay.",
    });
  });
});
