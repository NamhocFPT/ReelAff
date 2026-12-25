import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { MainContent } from "@/lib/types";
import { routeFetch } from "@/test/fixtures";

import { MainContentWriter } from "./MainContentWriter";

afterEach(() => vi.unstubAllGlobals());

const CONTENT: MainContent = {
  hook: "Bình 500ml này giữ nóng bao lâu?",
  points: [
    { title: "Giữ nóng 12 giờ", detail: "Theo mô tả, giữ nóng tới 12 giờ." },
    { title: "Inox 304", detail: "Lòng bình bằng inox 304." },
    { title: "Giá tham khảo", detail: "Khoảng 159.000đ, có thể đổi." },
  ],
  example: "Mang đi làm mỗi ngày.",
  tip: "Mẹo: tráng nước nóng trước khi rót.",
  cta: "Link Vẹt để ở bình luận đầu tiên nha!",
  narration: ["Vẹt biết hết nè!", "Giữ nóng 12 giờ.", "Link Vẹt để ở bình luận đầu tiên nha!"],
  caption: "Bình giữ nhiệt cho dân văn phòng.",
  hashtags: ["#VẹtBiếtHết"],
  first_comment: "👉 Link sản phẩm: https://s.shopee.vn/abc",
  disclosure: "Video có chứa link tiếp thị liên kết Shopee",
  source: "rules",
  length: "short",
  mode: "manual",
  note: "Mẫu dự phòng – thêm khoá Gemini để AI viết hay hơn",
  slots: [],
  words: 12,
  seconds: 4,
  length_label: "Ngắn ~20 giây",
  script: "",
  ai_error: "",
};

describe("Viết nội dung chính", () => {
  it("viết đủ ý theo độ dài, viết lại từng ý, sửa rồi dùng nội dung", async () => {
    const f = routeFetch({
      "POST /api/writer/main": CONTENT,
      "POST /api/writer/rewrite": (init?: RequestInit) => {
        const b = JSON.parse(String(init?.body));
        return { ...b.content, points: b.content.points.map((p: object, i: number) => (i === b.index ? { title: "Nắp chống tràn", detail: "Có nắp chống tràn." } : p)) };
      },
    });
    const onUse = vi.fn();
    render(<MainContentWriter productId={7} onUse={onUse} />);
    await userEvent.click(screen.getByRole("radio", { name: "Ngắn ~20s" }));
    await userEvent.type(screen.getByLabelText("Ghi chú cho AI"), "Màu xanh rêu");
    await userEvent.click(screen.getByRole("button", { name: /Viết nội dung chính/ }));

    const bodyOf = (path: string, n = 0) => JSON.parse(String(f.mock.calls.filter(([u]) => String(u) === path)[n]![1]?.body));
    const body = bodyOf("/api/writer/main");
    expect(body).toMatchObject({ product_id: 7, length: "short", notes: "Màu xanh rêu" });
    expect(await screen.findByDisplayValue("Giữ nóng 12 giờ")).toBeInTheDocument();
    expect(screen.getByText(/Mẫu dự phòng – thêm khoá Gemini/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Cài đặt → Gemini/ })).toHaveAttribute("href", "/settings?tab=connections#gemini");
    expect(screen.getByText(/https:\/\/s.shopee.vn\/abc/)).toBeInTheDocument();

    const rewriteButtons = screen.getAllByRole("button", { name: "Viết lại" });
    await userEvent.click(rewriteButtons[1]);
    expect(await screen.findByDisplayValue("Nắp chống tràn")).toBeInTheDocument();
    const rw = bodyOf("/api/writer/rewrite");
    expect(rw).toMatchObject({ section: "points", index: 1, product_id: 7 });

    const hook = screen.getByLabelText("Mở đầu");
    await userEvent.clear(hook);
    await userEvent.type(hook, "Mở đầu mới");
    await userEvent.click(screen.getByRole("button", { name: "Dùng nội dung này" }));
    expect(onUse).toHaveBeenCalledWith({
      script: CONTENT.narration.join("\n"),
      caption: "Bình giữ nhiệt cho dân văn phòng.\n\n#VẹtBiếtHết",
    });
  });

  it("chưa có sản phẩm / chủ đề thì không cho viết", () => {
    render(<MainContentWriter onUse={vi.fn()} />);
    expect(screen.getByRole("button", { name: /Viết nội dung chính/ })).toBeDisabled();
  });
});
