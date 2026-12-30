import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import type { CharacterLibrary } from "@/lib/types";
import { autoRun as run, product, routeFetch } from "@/test/fixtures";

import { AutoView, hasPhoto, runMatcher } from "./AutoView";

afterEach(() => vi.unstubAllGlobals());

const LIB: CharacterLibrary = {
  characters: [
    { id: 1, name: "Vẹt", species: "parrot", species_label: "Vẹt", color: "#FAD85D", accent: "#2BB673", accessory: "none", expression: "happy", personality: "", catchphrase: "", voice: "", outfit: "none" as const, outfit_color: "#3A86FF", is_host: true, archived: false },
  ],
  species: [{ id: "parrot", label: "Vẹt" }],
  accessories: [{ id: "none", label: "Không" }],
  expressions: [{ id: "happy", label: "Vui" }],
  outfits: [{ id: "none", label: "Không" }],
  voices: [],
  settings: [{ id: "studio", label: "Studio" }],
};

const base = {
  "GET /api/characters": LIB,
  "GET /api/series": [],
  "GET /api/ai/settings": { provider: "auto", active: "gemini", active_label: "Gemini", connected: { gemini: true, claude: false } },
};

const ui = (el: React.ReactElement) => render(<ToastProvider>{el}</ToastProvider>);

it("chỉ sản phẩm có ảnh thật mới tự động được", () => {
  expect(hasPhoto(product(1))).toBe(false);
  expect(hasPhoto(product(1, { image_url: "https://cf.shopee.vn/a" }))).toBe(true);
  expect(hasPhoto(product(1, { images: [{ name: "a.jpg", url: "/x" }] }))).toBe(true);
});

it("chặn sản phẩm chưa có ảnh, gửi đúng dữ liệu khi bắt đầu", async () => {
  const fetch = routeFetch({
    ...base,
    "GET /api/products": [product(1, { name: "Không ảnh" }), product(2, { name: "Có ảnh", image_url: "https://cf.shopee.vn/a" })],
    "GET /api/auto/runs": [],
    "POST /api/auto/runs": run(5, { status: "queued", progress: 0 }),
  });
  ui(<AutoView />);
  const select = await screen.findByLabelText("Chọn sản phẩm");
  const start = screen.getByRole("button", { name: /Tự động tạo video/ });
  await userEvent.selectOptions(select, "1");
  expect(screen.getByRole("alert")).toHaveTextContent("chưa có ảnh thật");
  expect(start).toBeDisabled();
  await userEvent.selectOptions(select, "2");
  expect(start).toBeEnabled();
  await userEvent.click(start);
  const post = fetch.mock.calls.find(([, i]) => i?.method === "POST");
  expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({ product_id: 2, topic: "" });
  expect(await screen.findByText("Đang chờ")).toBeInTheDocument();
});

it("hiện từng giai đoạn, lý do chọn ý tưởng và nút duyệt", async () => {
  routeFetch({ ...base, "GET /api/products": [], "GET /api/auto/runs": [run(5)] });
  ui(<AutoView />);
  const stages = await screen.findByRole("list", { name: "Các giai đoạn" });
  expect(within(stages).getAllByRole("listitem")).toHaveLength(5);
  expect(screen.getByText(/Hook so sánh dễ hiểu/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Xem & duyệt video" })).toHaveAttribute("href", "/queue?video=9");
  expect(screen.queryByRole("button", { name: /Huỷ/ })).not.toBeInTheDocument();
});

it("lần lỗi cho chạy tiếp từ chỗ dừng", async () => {
  const fetch = routeFetch({
    ...base,
    "GET /api/products": [],
    "GET /api/auto/runs": [run(5, { status: "failed", error: "Remotion lỗi" })],
    "POST /api/auto/runs/5/resume": run(5, { status: "waiting" }),
  });
  ui(<AutoView />);
  expect(await screen.findByText("Remotion lỗi")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /Chạy tiếp/ }));
  expect(fetch.mock.calls.some(([u]) => String(u).endsWith("/api/auto/runs/5/resume"))).toBe(true);
});

it("chế độ tiêu đề cho gợi ý xem trước nội dung AI và hiện kịch bản đã tạo", async () => {
  const fetch = routeFetch({
    ...base,
    "GET /api/products": [],
    "GET /api/auto/runs": [run(6, { product_id: null, product_name: null, topic: "Bí quyết giảm cân", script: "Câu 1.\nCâu 2." })],
    "POST /api/topics/script-suggestions": {
      source: "gemini",
      source_label: "Gemini",
      ai_error: null,
      variants: [
        {
          title: "Bản 1",
          lines: ["Mẹo 1 ăn đủ đạm.", "Mẹo 2 ngủ đủ giấc."],
          script: "Mẹo 1 ăn đủ đạm.\nMẹo 2 ngủ đủ giấc.",
          caption: "Bí quyết giảm cân",
          hashtags: ["#giamcan"],
          slots: [],
        },
      ],
    },
  });
  ui(<AutoView />);
  expect(await screen.findByText(/Nội dung kịch bản đã tạo/)).toBeInTheDocument();
  await userEvent.click(screen.getByRole("radio", { name: /Từ chủ đề/ }));
  await userEvent.type(screen.getByLabelText("Chủ đề"), "Bí quyết giảm cân");
  await userEvent.click(screen.getByRole("button", { name: /Gợi ý & xem trước nội dung AI/ }));
  expect(await screen.findByText(/Mẹo 1 ăn đủ đạm/)).toBeInTheDocument();
  expect(screen.getByText(/Do Gemini viết/)).toBeInTheDocument();
  expect(fetch.mock.calls.some(([u]) => String(u).endsWith("/api/topics/script-suggestions"))).toBe(true);
});

describe("Tiến trình chỉ hiện lần chạy của lựa chọn đang mở", () => {
  const gym = run(13, { topic: "Tại sao tập mãi không lên cơ ?", title: "Tại sao tập mãi không lên cơ ?", status: "needs_fix", progress: 30, reference_id: null, product_id: null, product_name: null });
  const rice = run(14, { topic: "Lịch sử công cụ gặt lúa", title: "Lịch sử công cụ gặt lúa", reference_id: 9, progress: 40, product_id: null, product_name: null });

  it("chọn mẫu chưa chạy: không hiện kịch bản của chủ đề khác, ghi Chưa chạy mẫu này", async () => {
    vi.stubGlobal("fetch", routeFetch({ ...base, "GET /api/products": [], "GET /api/auto/runs": [gym] }));
    ui(<AutoView mode="topic" reference={{ id: 9, title: "Lịch sử công cụ gặt lúa", rewrite: "close" }} />);
    expect(await screen.findByText("Chưa chạy mẫu này")).toBeInTheDocument();
    // lần chạy tăng cơ chỉ nằm trong danh sách, ghi rõ chủ đề — không mở ở ô Tiến trình
    const list = screen.getByRole("list", { name: "Các lần chạy trước" });
    expect(within(list).getByText("Tại sao tập mãi không lên cơ ?")).toBeInTheDocument();
    expect(within(list).getByRole("button", { name: /lên cơ/ })).not.toHaveAttribute("aria-current", "true");
  });

  it("mẫu đã có lần chạy: hiện đúng lần của mẫu đó dù có lần mới hơn của chủ đề khác", async () => {
    vi.stubGlobal("fetch", routeFetch({ ...base, "GET /api/products": [], "GET /api/auto/runs": [run(20, { topic: "Chủ đề khác", reference_id: null, product_id: null, product_name: null }), rice, gym] }));
    ui(<AutoView mode="topic" reference={{ id: 9, title: "Lịch sử công cụ gặt lúa", rewrite: "close" }} />);
    const list = await screen.findByRole("list", { name: "Các lần chạy trước" });
    expect(within(list).getByRole("button", { name: /gặt lúa/ })).toHaveAttribute("aria-current", "true");
    expect(screen.queryByText("Chưa chạy mẫu này")).not.toBeInTheDocument();
  });

  it("bộ lọc theo nguồn", () => {
    expect(runMatcher({ mode: "topic" })(gym)).toBe(true);
    expect(runMatcher({ mode: "topic" })(rice)).toBe(false);
    expect(runMatcher({ productId: 2 })(run(1, { product_id: 2 }))).toBe(true);
    expect(runMatcher({ productId: 2 })(run(1, { product_id: 3 }))).toBe(false);
    expect(runMatcher({ idea: { id: 4, title: "x" } })(run(1, { idea_id: 4 }))).toBe(true);
  });
});
