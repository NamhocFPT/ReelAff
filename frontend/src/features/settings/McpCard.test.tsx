import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { ToastProvider } from "@/components/ui/Toast";
import type { McpState } from "@/lib/types";
import { routeFetch } from "@/test/fixtures";
import { McpCard } from "./McpCard";

afterEach(() => vi.unstubAllGlobals());

const S: McpState = { tokens: [], server: { command: "C:\\py\\python.exe", args: ["-m", "reelaff.mcp_server"], url: "http://127.0.0.1:8000" }, tools: ["Xem video"], blocked: "Không đăng." };
const T = { id: 1, name: "Claude Desktop", prefix: "ra_abcd", created_at: "2026-12-28T00:00:00Z", last_used_at: null };

it("tạo mã: hiện cấu hình một lần, ẩn được, thu hồi", async () => {
  const fetch = routeFetch({ "GET /api/claude-desktop": S, "POST /api/claude-desktop/tokens": { ...S, tokens: [T], created: { ...T, token: "ra_abcdSECRET" } }, "DELETE /api/claude-desktop/tokens/1": S });
  render(
    <ToastProvider>
      <McpCard />
    </ToastProvider>,
  );
  await userEvent.click(await screen.findByRole("button", { name: /Tạo mã cho Claude Desktop/ }));
  const cfg = await screen.findByLabelText("Cấu hình Claude Desktop");
  expect(JSON.parse(cfg.textContent ?? "{}").mcpServers.reelaff).toMatchObject({ args: ["-m", "reelaff.mcp_server"], env: { REELAFF_TOKEN: "ra_abcdSECRET" } });
  await userEvent.click(screen.getByRole("button", { name: /ẩn mã/ }));
  expect(screen.queryByText(/ra_abcdSECRET/)).toBeNull();
  expect(screen.getByText("ra_abcd…")).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Thu hồi" }));
  await waitFor(() => expect(fetch.mock.calls.some(([u, i]) => String(u).endsWith("/api/claude-desktop/tokens/1") && i?.method === "DELETE")).toBe(true));
});
