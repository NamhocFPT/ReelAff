import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import type { AutopilotData } from "@/lib/types";
import { routeFetch } from "@/test/fixtures";

import { AutopilotDigestCard, AutopilotView } from "./AutopilotView";

afterEach(() => vi.unstubAllGlobals());

const cfg = {
  enabled: true,
  paused: false,
  per_day: 2,
  product_ratio: 70,
  days_ahead: 7,
  lead_days: 1,
  run_hour: 7,
  length: "medium" as const,
  stock_mode: "auto" as const,
  series_id: null,
  auto_schedule: true,
  last_note: "Thêm 4 ô kế hoạch",
};
const digest = { to_review: 2, review_ids: [5, 6], creating: 1, planned: 3, scheduled_today: 1, enabled: true, paused: false, last_note: "" };
const item = (id: number, over: Partial<AutopilotData["items"][number]> = {}) => ({
  id,
  day: "2026-12-28",
  slot_at: "2026-12-28T04:30:00+00:00",
  time: "11:30",
  kind: "product" as const,
  product_id: 1,
  product_name: "Bình giữ nhiệt",
  topic: "",
  pillar: "Vẹt soi giá",
  reference_id: null,
  reason: "Hoa hồng ước tính tốt",
  status: "planned" as const,
  auto_run_id: null,
  video_id: null,
  error: null,
  ...over,
});
const data: AutopilotData = {
  config: cfg,
  today: "2026-12-28",
  items: [item(1), item(2, { status: "review", video_id: 5, time: "20:00", kind: "free", product_id: null, product_name: null, topic: "Mẹo ngủ trưa" })],
  digest,
};
const ui = (el: React.ReactElement) => render(<ToastProvider>{el}</ToastProvider>);

it("hiện lịch, số video cần duyệt, bỏ qua ô và tạm dừng", async () => {
  const fetch = routeFetch({
    "GET /api/autopilot": data,
    "POST /api/autopilot/items/1/skip": item(1, { status: "skipped" }),
    "POST /api/autopilot/pause": { ...cfg, paused: true },
  });
  vi.stubGlobal("fetch", fetch);
  ui(<AutopilotView />);
  expect(await screen.findByText("Bình giữ nhiệt")).toBeInTheDocument();
  expect(screen.getByText("Hôm nay")).toBeInTheDocument();
  expect(screen.getByText("2 video", { selector: "b" })).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Duyệt video" })).toHaveAttribute("href", "/queue?video=5");
  await userEvent.click(screen.getByRole("button", { name: /Bỏ qua/ }));
  expect(fetch).toHaveBeenCalledWith("/api/autopilot/items/1/skip", expect.objectContaining({ method: "POST" }));
  await userEvent.click(screen.getByRole("button", { name: /Tạm dừng/ }));
  const call = fetch.mock.calls.find(([u]) => String(u) === "/api/autopilot/pause");
  expect(JSON.parse(String(call?.[1]?.body))).toEqual({ paused: true });
});

it("thẻ trang chủ: hôm nay cần duyệt N video", async () => {
  vi.stubGlobal("fetch", routeFetch({ "GET /api/autopilot/digest": digest }));
  ui(<AutopilotDigestCard />);
  expect(await screen.findByText("2 video")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "Duyệt ngay" })).toHaveAttribute("href", "/queue#review");
});
