import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/queue" }));

import { MobileNav, SIDEBAR_KEY, Sidebar } from "./Sidebar";

afterEach(() => window.localStorage.clear());

describe("Sidebar", () => {
  it("5 mục chính + Hướng dẫn, Cài đặt; trang con sáng đúng mục chính", () => {
    render(<Sidebar />);
    const names = within(screen.getByRole("group", { name: "Chung" }))
      .getAllByRole("link")
      .map((a) => a.getAttribute("aria-label"));
    expect(names).toEqual(["Tổng quan", "Tạo video", "Xưởng sản xuất", "Tài nguyên", "Báo cáo"]);
    // /queue nằm trong Xưởng sản xuất
    expect(screen.getByRole("link", { name: "Xưởng sản xuất" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Tổng quan" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "Tạo video mới" })).toHaveAttribute("href", "/create");
    const nav = screen.getByRole("navigation", { name: "Điều hướng chính" });
    expect(within(nav).queryByRole("link", { name: "Cài đặt" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Hướng dẫn" })).toHaveAttribute("href", "/guide");
  });

  it("đường dẫn cũ thuộc đúng mục chính", async () => {
    const { hubOf, pageTitle } = await import("./Sidebar");
    const hub = (p: string) => hubOf(p)?.label;
    expect(hub("/trends")).toBe("Tạo video");
    expect(hub("/references")).toBe("Tạo video");
    expect(hub("/videos/free")).toBe("Tạo video");
    expect(hub("/videos/12")).toBe("Xưởng sản xuất");
    expect(hub("/autopilot")).toBe("Xưởng sản xuất");
    expect(hub("/review")).toBe("Xưởng sản xuất");
    expect(hub("/characters")).toBe("Tài nguyên");
    expect(hub("/assets")).toBe("Tài nguyên");
    expect(hub("/reports")).toBe("Báo cáo");
    expect(hub("/")).toBe("Tổng quan");
    expect(pageTitle("/trends")).toBe("Xu hướng");
    expect(pageTitle("/videos/12/edit")).toBe("Chỉnh sửa video");
  });

  it("mặc định mở rộng (có tên mục); nút thu gọn còn icon và nhớ lựa chọn", async () => {
    const { unmount } = render(<Sidebar />);
    expect(screen.getByText("Tài nguyên")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Thu gọn menu" }));
    expect(screen.queryByText("Tài nguyên")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Tài nguyên" })).toHaveAttribute("title", "Tài nguyên");
    expect(window.localStorage.getItem(SIDEBAR_KEY)).toBe("collapsed");
    unmount();
    render(<Sidebar />);
    expect(screen.queryByText("Tài nguyên")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Mở rộng menu" }));
    expect(screen.getByText("Tài nguyên")).toBeInTheDocument();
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
    expect(within(dialog).getByText("Tài nguyên")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("link", { name: "Báo cáo" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
