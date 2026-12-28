import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/queue" }));

import { MobileNav, SIDEBAR_KEY, Sidebar } from "./Sidebar";

afterEach(() => window.localStorage.clear());

describe("Sidebar", () => {
  it("có đủ mục menu tiếng Việt và đánh dấu trang đang mở", () => {
    render(<Sidebar />);
    for (const label of [
      "Tổng quan",
      "Ý tưởng",
      "Tạo video",
      "Video mẫu",
      "Thư viện cảnh",
      "Kho video",
      "Hàng đợi đăng",
      "Sản phẩm",
      "Báo cáo",
      "Hướng dẫn",
      "Cài đặt",
    ]) {
      expect(screen.getByRole("link", { name: label })).toBeInTheDocument();
    }
    expect(screen.getByRole("link", { name: "Hàng đợi đăng" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Tổng quan" })).not.toHaveAttribute("aria-current");
    expect(screen.queryByRole("link", { name: "Hàng chờ duyệt" })).not.toBeInTheDocument();
  });

  it("chia nhóm Tạo video / Kho & đăng / Tài nguyên; nút Tạo video mới; Hướng dẫn, Cài đặt nằm ngoài danh sách cuộn", () => {
    render(<Sidebar />);
    const names = (group: string) =>
      within(screen.getByRole("group", { name: group }))
        .getAllByRole("link")
        .map((a) => a.getAttribute("aria-label"));
    expect(names("Tạo video")).toEqual(["Xưởng sản xuất", "Tạo video", "Lái tự động", "Xu hướng", "Nghiên cứu", "Ý tưởng", "Video mẫu"]);
    expect(names("Kho & đăng")).toEqual(["Kho video", "Hàng đợi đăng", "Báo cáo"]);
    expect(names("Tài nguyên")).toEqual(["Sản phẩm", "Nhân vật & chuỗi", "Kho tài nguyên", "Thư viện cảnh"]);
    expect(screen.getByRole("link", { name: "Tạo video mới" })).toHaveAttribute("href", "/create");
    const nav = screen.getByRole("navigation", { name: "Điều hướng chính" });
    expect(within(nav).queryByRole("link", { name: "Cài đặt" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Hướng dẫn" })).toHaveAttribute("href", "/guide");
  });

  it("mặc định mở rộng (có tên mục); nút thu gọn còn icon và nhớ lựa chọn", async () => {
    const { unmount } = render(<Sidebar />);
    expect(screen.getByText("Sản phẩm")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Thu gọn menu" }));
    expect(screen.queryByText("Sản phẩm")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sản phẩm" })).toHaveAttribute("title", "Sản phẩm");
    expect(window.localStorage.getItem(SIDEBAR_KEY)).toBe("collapsed");
    unmount();
    render(<Sidebar />);
    expect(screen.queryByText("Sản phẩm")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Mở rộng menu" }));
    expect(screen.getByText("Sản phẩm")).toBeInTheDocument();
    expect(window.localStorage.getItem(SIDEBAR_KEY)).toBe("expanded");
  });
});

describe("MobileNav", () => {
  it("mở dạng ngăn kéo, đóng khi chọn mục hoặc bấm Esc", async () => {
    const onClose = vi.fn();
    const { rerender } = render(<MobileNav open={false} onClose={onClose} />);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    rerender(<MobileNav open onClose={onClose} />);
    const dialog = screen.getByRole("dialog", { name: "Menu" });
    expect(within(dialog).getByText("Video mẫu")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("link", { name: "Báo cáo" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
