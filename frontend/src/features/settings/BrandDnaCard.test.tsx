import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import { routeFetch } from "@/test/fixtures";

import { BrandDnaCard } from "./BrandDnaCard";

afterEach(() => vi.unstubAllGlobals());

const dna = { tone_words: ["hóm hỉnh"], vocabulary: ["vẹt soi"], banned: [], hook_styles: ["Câu hỏi"], cta_styles: [], emoji: "light", sentence_length: "short", palette: [], notes: "" };
const empty = { active: null, active_version_id: null, prompt_preview: "", versions: [] };

describe("BrandDnaCard", () => {
  it("phân tích bài -> bản nháp -> lưu phiên bản", async () => {
    const saved = { active: dna, active_version_id: 5, prompt_preview: "Brand DNA của Fanpage (bắt buộc theo):\n- Tính cách giọng văn: hóm hỉnh", versions: [{ id: 5, number: 1, source: "analysis", note: "Từ phân tích bài (đếm tự động)", created_at: "2026-12-28T05:00:00Z" }] };
    const f = routeFetch({
      "GET /api/brand/dna": empty,
      "POST /api/brand/dna/analyze": { dna, stats: { posts: 3, sentences: 9, avg_words_per_sentence: 7.5, emoji_per_post: 1, top_hashtags: [] }, source: "rules", estimate: null },
      "PUT /api/brand/dna": saved,
    });
    vi.stubGlobal("fetch", f);
    render(
      <ToastProvider>
        <BrandDnaCard />
      </ToastProvider>,
    );
    expect(await screen.findByText(/Chưa có Brand DNA/)).toBeInTheDocument();
    await userEvent.type(screen.getByLabelText("Bài của Fanpage"), "Bạn có biết vì sao bình nước hay có mùi? Vẹt soi giúp nè, lưu lại nha.");
    await userEvent.click(screen.getByRole("button", { name: /Phân tích/ }));
    expect(await screen.findByText(/Đã đọc 3 bài/)).toBeInTheDocument();
    expect(screen.getByLabelText("Tính cách giọng văn")).toHaveValue("hóm hỉnh");
    await userEvent.click(screen.getByRole("button", { name: /Lưu thành phiên bản mới/ }));
    await waitFor(() => expect(screen.getByText("Đang dùng")).toBeInTheDocument());
    const put = f.mock.calls.find(([u, i]) => String(u) === "/api/brand/dna" && i?.method === "PUT");
    expect(JSON.parse(String(put?.[1]?.body))).toMatchObject({ source: "analysis", dna: { tone_words: ["hóm hỉnh"] } });
    expect(screen.getByText(/Tính cách giọng văn: hóm hỉnh/)).toBeInTheDocument();
  });

  it("gõ được dấu phẩy và xuống dòng, tách khi rời ô", async () => {
    const f = routeFetch({ "GET /api/brand/dna": empty, "PUT /api/brand/dna": empty });
    vi.stubGlobal("fetch", f);
    render(
      <ToastProvider>
        <BrandDnaCard />
      </ToastProvider>,
    );
    const tone = await screen.findByLabelText("Tính cách giọng văn");
    await userEvent.type(tone, "hóm hỉnh, gần gũi");
    expect(tone).toHaveValue("hóm hỉnh, gần gũi");
    const hooks = screen.getByLabelText("Kiểu câu mở");
    await userEvent.type(hooks, "Câu hỏi{Enter}Con số");
    await userEvent.click(screen.getByRole("button", { name: /Lưu thành phiên bản mới/ }));
    await waitFor(() => expect(f.mock.calls.some(([u, i]) => String(u) === "/api/brand/dna" && i?.method === "PUT")).toBe(true));
    const put = f.mock.calls.find(([u, i]) => String(u) === "/api/brand/dna" && i?.method === "PUT");
    expect(JSON.parse(String(put?.[1]?.body)).dna).toMatchObject({ tone_words: ["hóm hỉnh", "gần gũi"], hook_styles: ["Câu hỏi", "Con số"] });
  });
});
