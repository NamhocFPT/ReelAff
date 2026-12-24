import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import type { AutoRun, CharacterLibrary } from "@/lib/types";
import { product, routeFetch } from "@/test/fixtures";

import { AutoView, hasPhoto } from "./AutoView";

afterEach(() => vi.unstubAllGlobals());

const STAGES: [string, string, AutoRun["stages"][number]["who"]][] = [
  ["ideas", "Lên ý tưởng", "ai"],
  ["pick", "Chọn ý tưởng hay nhất", "ai"],
  ["script", "Viết kịch bản", "ai"],
  ["render", "Dựng video", "auto"],
  ["review", "Chờ bạn duyệt", "you"],
];

export const run = (id: number, over: Partial<AutoRun> = {}): AutoRun => ({
  id,
  status: "done",
  stage: "review",
  error: null,
  source: "gemini",
  product_id: 1,
  product_name: "Bình giữ nhiệt",
  topic: "",
  series_id: null,
  host_id: null,
  guest_id: null,
  video_id: 9,
  video_status: "pending_review",
  title: "So với bình thường?",
  idea: { pillar: "Vẹt so sánh", hook: "So với bình thường?", angle: "" },
  pick_reason: "Hook so sánh dễ hiểu",
  batch_id: null,
  progress: 80,
  stages: STAGES.map(([key, label, who]) => ({ key, label, who, status: key === "review" ? "waiting" : "done", detail: "" })),
  created_at: "2026-12-24T03:00:00Z",
  updated_at: "2026-12-24T03:05:00Z",
  ...over,
});

const LIB: CharacterLibrary = {
  characters: [
    { id: 1, name: "Vẹt", species: "parrot", species_label: "Vẹt", color: "#FAD85D", accent: "#2BB673", accessory: "none", expression: "happy", personality: "", catchphrase: "", voice: "", is_host: true, archived: false },
  ],
  species: [{ id: "parrot", label: "Vẹt" }],
  accessories: [{ id: "none", label: "Không" }],
  expressions: [{ id: "happy", label: "Vui" }],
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
