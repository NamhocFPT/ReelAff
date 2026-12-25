import { render, screen } from "@testing-library/react";
import { afterEach, vi } from "vitest";

import { routeFetch, video } from "@/test/fixtures";

import { QuickStart, unfinished } from "./QuickStart";

afterEach(() => vi.unstubAllGlobals());

describe("QuickStart", () => {
  it("3 việc chính, video dở mở trình chỉnh sửa, đếm video chờ duyệt", async () => {
    routeFetch({
      "GET /api/videos": [
        { ...video(1, "draft", "Nháp cũ"), created_at: "2026-12-20T00:00:00Z" },
        { ...video(2, "failed", "Bị lỗi"), created_at: "2026-12-23T00:00:00Z" },
        video(3, "pending_review", "Chờ duyệt"),
        video(4, "published", "Đã đăng"),
        { ...video(5, "draft", "Đã cất"), archived: true },
      ],
    });
    render(<QuickStart />);
    expect(screen.getByRole("link", { name: /Tạo 1 video/ })).toHaveAttribute("href", "/create");
    expect(screen.getByRole("link", { name: /Tạo hàng loạt/ })).toHaveAttribute("href", "/create?source=product&mode=auto&count=batch&step=2");
    const items = await screen.findAllByRole("listitem");
    expect(items.map((li) => li.textContent)).toEqual([expect.stringMatching(/^Bị lỗi/), expect.stringMatching(/^Nháp cũ/)]);
    expect(screen.getByRole("link", { name: "Nháp cũ" })).toHaveAttribute("href", "/videos/1/edit");
    expect(screen.getByRole("link", { name: /1 video chờ bạn duyệt/ })).toHaveAttribute("href", "/queue");
    expect(screen.queryByText("Đã cất")).not.toBeInTheDocument();
  });

  it("lọc video dở", () => {
    expect(unfinished([video(1, "published", "a"), video(2, "rendering", "b")]).map((v) => v.id)).toEqual([2]);
  });
});
