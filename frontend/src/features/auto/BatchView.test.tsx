import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import type { AutoBatch } from "@/lib/types";
import { autoRun as run, product, routeFetch } from "@/test/fixtures";

import { BatchView, parseTopics } from "./BatchView";

afterEach(() => vi.unstubAllGlobals());

const batch = (over: Partial<AutoBatch> = {}): AutoBatch => ({
  id: "b1",
  created_at: "2026-12-24T03:00:00Z",
  total: 2,
  active: 0,
  done: 2,
  failed: 0,
  cancelled: 0,
  ready_for_review: 2,
  progress: 89,
  runs: [run(1, { batch_id: "b1", product_name: "Bình A" }), run(2, { batch_id: "b1", product_name: null, product_id: null, topic: "Mẹo ngủ" })],
  ...over,
});

const ui = () =>
  render(
    <ToastProvider>
      <BatchView />
    </ToastProvider>,
  );

it("tách chủ đề theo dòng, bỏ trống và trùng", () => {
  expect(parseTopics("a\n\n b \na")).toEqual(["a", "b"]);
});

it("chỉ cho chọn sản phẩm có ảnh, gửi lô đúng", async () => {
  const fetch = routeFetch({
    "GET /api/products": [product(1, { name: "Có ảnh", image_url: "https://cf.shopee.vn/a" }), product(2, { name: "Không ảnh" })],
    "GET /api/series": [],
    "GET /api/auto/batches": [],
    "POST /api/auto/batches": batch({ active: 2, done: 0, ready_for_review: 0 }),
  });
  ui();
  const list = await screen.findByRole("list", { name: "Sản phẩm" });
  expect(within(list).queryByText("Không ảnh")).not.toBeInTheDocument();
  expect(screen.getByText(/1 sản phẩm chưa có ảnh thật/)).toBeInTheDocument();
  await userEvent.click(within(list).getByRole("checkbox"));
  await userEvent.type(screen.getByLabelText(/Chủ đề, mỗi dòng/), "Mẹo ngủ{enter}Mẹo ngủ{enter}Cà phê");
  const btn = screen.getByRole("button", { name: "Tạo 3 video" });
  await userEvent.click(btn);
  const post = fetch.mock.calls.find(([, i]) => i?.method === "POST");
  expect(JSON.parse(String(post?.[1]?.body))).toMatchObject({ product_ids: [1], topics: ["Mẹo ngủ", "Cà phê"] });
});

it("duyệt & xếp lịch cần xác nhận, hiện giờ đã xếp", async () => {
  const fetch = routeFetch({
    "GET /api/products": [],
    "GET /api/series": [],
    "GET /api/auto/batches": [batch()],
    "POST /api/auto/batches/b1/approve": batch({
      ready_for_review: 0,
      approved: [9, 10],
      scheduled: [{ video_id: 9, title: "Video A", at: "2026-12-24T13:00:00Z" }],
      skipped: [{ video_id: 10, title: "Video B", reason: "Sản phẩm chưa có link tiếp thị." }],
    }),
  });
  ui();
  await userEvent.click(await screen.findByRole("button", { name: /Duyệt & xếp lịch/ }));
  const dialog = screen.getByRole("dialog", { name: "Xác nhận duyệt cả lô" });
  expect(fetch.mock.calls.some(([, i]) => i?.method === "POST")).toBe(false);
  await userEvent.click(within(dialog).getByRole("button", { name: "Duyệt & xếp lịch" }));
  const post = fetch.mock.calls.find(([, i]) => i?.method === "POST");
  expect(JSON.parse(String(post?.[1]?.body))).toEqual({ schedule: true });
  expect(await screen.findByText(/Đã xếp lịch 1 video/)).toBeInTheDocument();
  expect(screen.getByText(/chưa có link tiếp thị/)).toBeInTheDocument();
});
