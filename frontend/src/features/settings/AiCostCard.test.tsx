import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/Toast";
import type { AiUsage } from "@/lib/types";
import { routeFetch } from "@/test/fixtures";
import { AiCostCard } from "./AiCostCard";

afterEach(() => vi.unstubAllGlobals());

const USAGE: AiUsage = {
  month: "2026-12",
  spent_vnd: 17000,
  requests: 4,
  tokens: 52000,
  failed: 1,
  cap_vnd: 20000,
  warn_percent: 80,
  hard_stop: false,
  warning: true,
  over: false,
  by_provider: [{ key: "gemini", label: "Gemini", requests: 4, tokens: 52000, vnd: 17000 }],
  by_feature: [{ key: "Chia cảnh", label: "Chia cảnh", requests: 3, tokens: 40000, vnd: 15000 }],
  by_day: [],
  recent: [{ id: 1, at: "2026-12-28T04:00:00Z", provider: "Gemini", feature: "Chia cảnh", input_tokens: 1000, output_tokens: 200, vnd: 5000, ok: true }],
};

it("hiện đã dùng / ngân sách, cảnh báo và lưu ngân sách mới", async () => {
  const fetch = routeFetch({ "GET /api/ai/usage": USAGE, "PUT /api/ai/budget": { ...USAGE, cap_vnd: 50000, warning: false, hard_stop: true } });
  render(
    <ToastProvider>
      <AiCostCard />
    </ToastProvider>,
  );
  expect((await screen.findAllByText(/17\.000đ/)).length).toBeGreaterThan(0);
  expect(screen.getByText(/Đã dùng hơn 80%/)).toBeInTheDocument();
  expect(screen.getByText("Chia cảnh", { selector: "span" })).toBeInTheDocument();
  expect(screen.getByText(/1 lần lỗi/)).toBeInTheDocument();
  const cap = screen.getByLabelText("Ngân sách mỗi tháng");
  await userEvent.clear(cap);
  await userEvent.type(cap, "50.000");
  await userEvent.click(screen.getByRole("checkbox"));
  await userEvent.click(screen.getByRole("button", { name: "Lưu ngân sách" }));
  await waitFor(() => expect(fetch.mock.calls.some(([, i]) => i?.method === "PUT")).toBe(true));
  const put = fetch.mock.calls.find(([, i]) => i?.method === "PUT");
  expect(JSON.parse(String(put?.[1]?.body))).toEqual({ monthly_vnd: 50000, warn_percent: 80, hard_stop: true });
  await waitFor(() => expect(screen.queryByText(/Đã dùng hơn/)).toBeNull());
});
