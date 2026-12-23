import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/review" }));

import { MobileNav, SIDEBAR_KEY, Sidebar } from "./Sidebar";

afterEach(() => window.localStorage.clear());

describe("Sidebar", () => {
  it("có đủ mục menu tiếng Việt và đánh dấu trang đang mở", () => {
    render(<Sidebar />);
    for (const label of [
      "Tổng quan",
      "Sản phẩm",
      "Ý tưởng",
      "Video",
      "Video tự do",
      "Thư viện cảnh",
      "Hàng chờ duyệt",
      "Lịch đăng",
      "Báo cáo",
      "Cài đặt",
    ]) {
      expect(screen.getByRole("link", { name: label })).toBeInTheDocument();
    }
    expect(screen.getByRole("link", { name: "Hàng chờ duyệt" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Tổng quan" })).not.toHaveAttribute("aria-current");
  });

  it("chia nhóm Nội dung / Bán hàng, Cài đặt nằm ngoài danh sách cuộn", () => {
    render(<Sidebar />);
    const content = screen.getByRole("group", { name: "Nội dung" });
    expect(within(content).getAllByRole("link").map((a) => a.getAttribute("aria-label"))).toEqual([
      "Ý tưởng",
      "Video",
      "Video tự do",
      "Thư viện cảnh",
    ]);
    const sales = screen.getByRole("group", { name: "Bán hàng" });
    expect(within(sales).getByRole("link", { name: "Báo cáo" })).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "Điều hướng chính" });
    expect(within(nav).queryByRole("link", { name: "Cài đặt" })).not.toBeInTheDocument();
  });

  it("mặc định chỉ icon; nút mở rộng hiện tên mục và nhớ lựa chọn", async () => {
    const { unmount } = render(<Sidebar />);
    expect(screen.queryByText("Sản phẩm")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sản phẩm" })).toHaveAttribute("title", "Sản phẩm");
    await userEvent.click(screen.getByRole("button", { name: "Mở rộng menu" }));
    expect(screen.getByText("Sản phẩm")).toBeInTheDocument();
    expect(window.localStorage.getItem(SIDEBAR_KEY)).toBe("expanded");
    unmount();
    render(<Sidebar />);
    expect(screen.getByText("Sản phẩm")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Thu gọn menu" }));
    expect(screen.queryByText("Sản phẩm")).not.toBeInTheDocument();
    expect(window.localStorage.getItem(SIDEBAR_KEY)).toBe("collapsed");
  });
});

describe("MobileNav", () => {
  it("mở dạng ngăn kéo, đóng khi chọn mục hoặc bấm Esc", async () => {
    const onClose = vi.fn();
    const { rerender } = render(<MobileNav open={false} onClose={onClose} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    rerender(<MobileNav open onClose={onClose} />);
    const dialog = screen.getByRole("dialog", { name: "Menu" });
    expect(within(dialog).getByText("Video tự do")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("link", { name: "Báo cáo" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
