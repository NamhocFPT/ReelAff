import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import type { TrendOptions, TrendResult } from "@/lib/types";
import { routeFetch } from "@/test/fixtures";

import { TrendsView } from "./TrendsView";

afterEach(() => vi.unstubAllGlobals());

const options = (connected = true): TrendOptions => ({
  connected,
  categories: [
    { id: "", label: "Tất cả" },
    { id: "26", label: "Mẹo & phong cách" },
  ],
  units_today: 120,
  daily_quota: 10000,
  cost: { popular: 1, search: 101 },
  cache_hours: 6,
});

const result: TrendResult = {
  items: [
    { video_id: "p2", title: "Mẹo gấp áo 10 giây", channel: "Kênh A", published_at: new Date().toISOString(), views: 52000, likes: 900, comments: 10, duration_s: 35, views_per_hour: 4300, thumb_url: "https://i.ytimg.com/vi/p2/mqdefault.jpg", url: "https://www.youtube.com/shorts/p2", is_short: true },
  ],
  cached: false,
  fetched_at: new Date().toISOString(),
  units_used: 1,
  units_today: 121,
  daily_quota: 10000,
};

it("chưa có khoá: chỉ đường tới Cài đặt", async () => {
  routeFetch({ "GET /api/trends/youtube/options": options(false) });
  render(<TrendsView />);
  expect(await screen.findByText(/Thêm khoá YouTube Data API/)).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Mở Cài đặt/ })).toHaveAttribute("href", "/settings#youtube");
});

it("xem thịnh hành theo danh mục, phân tích rồi mở Xoay mới cho Vẹt", async () => {
  const f = routeFetch({
    "GET /api/trends/youtube/options": options(),
    "GET /api/trends/youtube": result,
    "POST /api/references/link": { id: 42, needs_transcript: false, title: "Mẹo gấp áo" },
  });
  render(<TrendsView />);
  expect(await screen.findByText(/120 \/ 10\.000 đơn vị/)).toBeInTheDocument();
  await userEvent.selectOptions(screen.getByLabelText("Danh mục"), "26");
  await userEvent.click(screen.getByRole("button", { name: /Xem xu hướng/ }));
  const list = await screen.findByRole("list", { name: "Video xu hướng" });
  expect(within(list).getByText("Mẹo gấp áo 10 giây")).toBeInTheDocument();
  expect(within(list).getByText("4 N")).toBeInTheDocument();
  const url = String(f.mock.calls.find(([u]) => String(u).includes("/api/trends/youtube?"))?.[0]);
  expect(url).toContain("mode=popular");
  expect(url).toContain("category=26");
  await userEvent.click(within(list).getByRole("button", { name: /Phân tích Mẹo gấp áo/ }));
  // vào thẳng luồng Tạo video (giữ phong cách / người dẫn đã chọn trong phiếu)
  await waitFor(() => expect(within(list).getByRole("link", { name: /Làm video từ mẫu/ })).toHaveAttribute("href", "/create?source=reference&ref=42&step=2"));
  expect(within(list).getByRole("link", { name: /Xem phân tích/ })).toHaveAttribute("href", "/references?ref=42&mode=structure");
});
