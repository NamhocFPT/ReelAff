import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import { resetTasks } from "@/lib/tasks";
import { routeFetch } from "@/test/fixtures";

import { TaskTray } from "./TaskTray";

afterEach(() => {
  vi.unstubAllGlobals();
  resetTasks();
});

const task = (id: number, status: string, over: object = {}) => ({
  id, key: "", label: "Phân tích video mẫu", link: "/references", status, error: status === "failed" ? "Gemini lỗi" : null,
  error_status: null, created_at: "2026-12-28T08:00:00Z", finished_at: status === "running" ? null : "2026-12-28T08:01:00Z", ...over,
}); // prettier-ignore

it("mỗi dòng dẫn thẳng tới kết quả, có tên mục và bước tiếp theo", async () => {
  const f = routeFetch({
    "GET /api/tasks": [
      task(3, "running", { label: "Xoay mới nội dung" }),
      task(2, "done", { target: { href: "/references?ref=42", action: "Xem phân tích", subject: "Mẹo gấp áo 10 giây" } }),
      task(1, "failed", { label: "Chia lại cảnh", target: { href: "/videos/7", action: "Mở để thử lại", subject: "Video chảo" } }),
    ],
    "POST /api/tasks/clear-finished": { cleared: 2 },
  });
  render(<TaskTray />);
  await userEvent.click(await screen.findByRole("button", { name: /1 tác vụ đang chạy/ }));
  const dialog = screen.getByRole("dialog", { name: "Tác vụ chạy nền" });
  const done = within(dialog).getByRole("link", { name: "Xem phân tích: Mẹo gấp áo 10 giây" });
  expect(done).toHaveAttribute("href", "/references?ref=42&from=task");
  expect(within(done).getByText("Mẹo gấp áo 10 giây")).toBeInTheDocument();
  expect(within(dialog).getByRole("link", { name: "Mở để thử lại: Video chảo" })).toHaveAttribute("href", "/videos/7?from=task");
  expect(within(dialog).queryByRole("link", { name: /Xoay mới/ })).toBeNull(); // đang chạy: chưa có link
  await userEvent.click(within(dialog).getByRole("button", { name: "Xoá các mục đã xong" }));
  await waitFor(() => expect(within(dialog).queryByText("Mẹo gấp áo 10 giây")).toBeNull());
  expect(within(dialog).getByText("Xoay mới nội dung")).toBeInTheDocument();
  expect(f.mock.calls.some(([u]) => String(u).includes("/api/tasks/clear-finished"))).toBe(true);
});

it("tác vụ cũ chưa có đích: dùng trang đã mở lúc bắt đầu", async () => {
  routeFetch({ "GET /api/tasks": [task(5, "done", { link: "/ideas?product=3" })] });
  render(<TaskTray />);
  await userEvent.click(await screen.findByRole("button", { name: /Tác vụ gần đây/ }));
  expect(screen.getByRole("link", { name: /Mở trang kết quả/ })).toHaveAttribute("href", "/ideas?product=3&from=task");
});
