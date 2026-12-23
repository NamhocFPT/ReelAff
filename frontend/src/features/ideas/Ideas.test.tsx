import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { DEFAULT_CHANNEL } from "@/features/brand/ChannelProfileCard";
import type { ScriptsResult } from "@/lib/types";
import { idea, product, routeFetch } from "@/test/fixtures";

import { IdeasView } from "./IdeasView";
import { findSlots, removeSlots } from "./slots";

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  useSearchParams: () => new URLSearchParams("product=1"),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  push.mockReset();
});

const SLOT = "[ĐIỀN TRẢI NGHIỆM THẬT: bạn dùng lúc nào?]";
const scripts = (source: "rules" | "claude" = "rules"): ScriptsResult => ({
  source,
  source_label: source === "rules" ? "Mẫu có sẵn (chưa dùng AI)" : "Claude",
  ai_error: null,
  idea_id: 7,
  variants: [
    {
      title: "Bản 1",
      lines: ["Vẹt biết hết nè!", "159.000đ có đáng không?", SLOT, "Link Vẹt để ở bình luận đầu tiên nha!"],
      script: ["Vẹt biết hết nè!", "159.000đ có đáng không?", SLOT, "Link Vẹt để ở bình luận đầu tiên nha!"].join("\n"),
      caption: "Vẹt soi giá 👇",
      hashtags: ["#VẹtBiếtHết", "#reviewnhanh"],
      slots: [SLOT],
    },
    {
      title: "Bản 2",
      lines: ["Hỏi thật nè", "Link Vẹt để ở bình luận đầu tiên nha!"],
      script: "Hỏi thật nè, bình này có đáng tiền?\nLink Vẹt để ở bình luận đầu tiên nha!",
      caption: "",
      hashtags: [],
      slots: [],
    },
  ],
});

function setup(extra: Record<string, unknown> = {}) {
  return routeFetch({
    "GET /api/products": [product(1), product(2, { name: "Quạt mini" })],
    "GET /api/brand/channel": DEFAULT_CHANNEL,
    "GET /api/ideas": [idea(3, { status: "used", pillar: "Vẹt so sánh" })],
    "POST /api/products/1/ideas": {
      ideas: [idea(7), idea(8, { pillar: "Đừng mua nếu…", hook: "Đừng mua nếu bạn hay quên rửa", slots: [] })],
      source: "rules",
      source_label: "Mẫu có sẵn (chưa dùng AI)",
      ai_error: null,
      skipped_pillars: ["Vẹt so sánh"],
    },
    "POST /api/ideas/7/scripts": scripts(),
    "PATCH /api/ideas/8": idea(8, { status: "skipped", pillar: "Đừng mua nếu…", hook: "Đừng mua nếu bạn hay quên rửa", slots: [] }),
    "POST /api/videos": { video: { id: 42 } },
    ...extra,
  });
}

describe("slots", () => {
  it("tìm và bỏ chỗ trống", () => {
    const t = `Câu một.\n${SLOT}\nCâu ba [ghi chú] xong.`;
    expect(findSlots(t)).toEqual([SLOT, "[ghi chú]"]);
    expect(removeSlots(t)).toBe("Câu một.\nCâu ba xong.");
  });
});

describe("Trang Ý tưởng", () => {
  it("Vẹt lên ý tưởng bằng mẫu có sẵn, hiện thẻ ý tưởng và chỉ đường thêm khoá Claude", async () => {
    const fetch = setup();
    render(<IdeasView />);
    expect(await screen.findByText(/Hook 3/)).toBeInTheDocument();
    expect(screen.getByText(/Vẹt lên ý tưởng cho “Vẹt Biết Hết”/)).toBeInTheDocument();
    expect(fetch.mock.calls.some(([u]) => String(u).includes("/api/ideas?product_id=1"))).toBe(true);
    await userEvent.click(screen.getByRole("button", { name: "Vẹt lên ý tưởng" }));
    const card = await screen.findByRole("article", { name: /Ý tưởng: Hook 7/ });
    expect(within(card).getByText("Vẹt soi giá")).toBeInTheDocument();
    expect(within(card).getByRole("list", { name: "Chuỗi mẫu cảnh gợi ý" })).toHaveTextContent("1. Mở đầu");
    expect(within(card).getByText("Bạn dùng nó vào việc gì?")).toBeInTheDocument();
    const banner = screen.getByRole("status");
    expect(banner).toHaveTextContent("Mẫu có sẵn (chưa dùng AI)");
    expect(within(banner).getByRole("link", { name: /Thêm khoá Claude/ })).toHaveAttribute("href", "/settings?tab=connections#anthropic");
    const body = JSON.parse(String(fetch.mock.calls.find(([u, i]) => String(u).endsWith("/api/products/1/ideas") && i?.method === "POST")![1]!.body));
    expect(body).toEqual({ count: 5 });
  });

  it("lỗi 409 (đã đủ chủ đề trong 14 ngày) hiện rõ", async () => {
    setup({
      "POST /api/products/1/ideas": { __status: 409, body: { detail: "Sản phẩm này đã có ý tưởng cho mọi chủ đề trong 14 ngày qua." } },
    });
    render(<IdeasView />);
    await screen.findByText(/Hook 3/);
    await userEvent.click(screen.getByRole("button", { name: "Vẹt lên ý tưởng" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("14 ngày");
  });

  it("viết kịch bản: chặn chia cảnh tới khi điền hoặc bỏ chỗ trống, rồi tạo video kèm ý tưởng", async () => {
    const fetch = setup();
    render(<IdeasView />);
    await screen.findByText(/Hook 3/);
    await userEvent.click(screen.getByRole("button", { name: "Vẹt lên ý tưởng" }));
    const card = await screen.findByRole("article", { name: /Ý tưởng: Hook 7/ });
    await userEvent.click(within(card).getByRole("button", { name: "Viết kịch bản" }));
    const composer = await screen.findByRole("region", { name: "Viết kịch bản" });
    const split = within(composer).getByRole("button", { name: "Chia cảnh" });
    expect(split).toBeDisabled();
    expect(within(composer).getByTestId("slots")).toHaveTextContent("Còn 1 chỗ");
    await userEvent.click(within(composer).getByRole("radio", { name: "Bản 2" }));
    expect(split).toBeEnabled(); // bản 2 không có chỗ trống
    await userEvent.click(within(composer).getByRole("radio", { name: "Bản 1" }));
    expect(split).toBeDisabled();
    await userEvent.click(within(composer).getByRole("button", { name: /Bỏ các chỗ trống/ }));
    expect((within(composer).getByLabelText("Kịch bản") as HTMLTextAreaElement).value).not.toContain("[");
    expect(split).toBeEnabled();
    await userEvent.click(split);
    await waitFor(() => expect(push).toHaveBeenCalledWith("/videos/42"));
    const [, init] = fetch.mock.calls.find(([u, i]) => String(u).endsWith("/api/videos") && i?.method === "POST")!;
    const sent = JSON.parse(String(init!.body));
    expect(sent).toMatchObject({ product_id: 1, idea_id: 7, caption: "Vẹt soi giá 👇\n\n#VẹtBiếtHết #reviewnhanh" });
    expect(sent.script).not.toContain("[");
  });

  it("bỏ qua ý tưởng và lọc theo trạng thái", async () => {
    setup();
    render(<IdeasView />);
    await screen.findByText(/Hook 3/);
    await userEvent.click(screen.getByRole("button", { name: "Vẹt lên ý tưởng" }));
    const card = await screen.findByRole("article", { name: /Đừng mua nếu bạn hay quên rửa/ });
    await userEvent.click(within(card).getByRole("button", { name: "Bỏ qua" }));
    expect(await within(card).findByRole("button", { name: "Khôi phục" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: "Đã dùng" }));
    expect(screen.getAllByRole("article")).toHaveLength(1);
    expect(screen.getByText(/Hook 3/)).toBeInTheDocument();
  });
});
