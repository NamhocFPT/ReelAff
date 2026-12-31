import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

const nav = vi.hoisted(() => ({ path: "/queue", query: "" }));
vi.mock("next/navigation", () => ({ usePathname: () => nav.path, useSearchParams: () => new URLSearchParams(nav.query) }));

import { MobileNav, SIDEBAR_KEY, Sidebar } from "./Sidebar";

afterEach(() => {
  window.localStorage.clear();
  Object.assign(nav, { path: "/queue", query: "" });
});

describe("Sidebar", () => {
  it("menu chia theo mục đích; trang con sáng đúng mục", () => {
    render(<Sidebar />);
    const groups = screen.getAllByRole("group").map((g) => [g.getAttribute("aria-label"), within(g).getAllByRole("link").map((a) => a.getAttribute("aria-label"))]);
    expect(groups).toEqual([
      ["Chung", ["Tổng quan"]],
      ["Bán hàng", ["Review sản phẩm", "Sản phẩm"]],
      ["Kể chuyện", ["Video lẻ", "Làm lại từ video mẫu"]],
      ["Sáng tạo nhanh", ["Từ ý tưởng", "Bắt trend"]],
      ["Quản lý", ["Xưởng sản xuất", "Báo cáo"]],
      ["Thư viện", ["Nhân vật & chuỗi", "Giọng đọc", "Nhạc nền", "Video mẫu", "Cảnh & phong cách", "Kho tài nguyên"]],
    ]);
    // /queue nằm trong Xưởng sản xuất
    expect(screen.getByRole("link", { name: "Xưởng sản xuất" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Tổng quan" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "Tạo video mới" })).toHaveAttribute("href", "/create");
    const navEl = screen.getByRole("navigation", { name: "Điều hướng chính" });
    expect(within(navEl).queryByRole("link", { name: "Cài đặt" })).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Hướng dẫn" })).toHaveAttribute("href", "/guide");
  });

  it("mỗi lối tắt chỉ mở cùng quy trình Tạo video với nguồn chọn sẵn", () => {
    render(<Sidebar />);
    const href = (n: string) => screen.getByRole("link", { name: n }).getAttribute("href");
    expect(href("Review sản phẩm")).toBe("/create?source=product");
    expect(href("Video lẻ")).toBe("/create?source=topic");
    // Truyện nhiều tập đã gộp vào Chuỗi video (Nhân vật & chuỗi)
    expect(screen.queryByRole("link", { name: "Truyện nhiều tập" })).not.toBeInTheDocument();
    expect(href("Làm lại từ video mẫu")).toBe("/create?source=reference");
    expect(href("Từ ý tưởng")).toBe("/create?source=idea");
  });

  it("đang ở Tạo video: lối tắt đúng nguồn sáng lên, các lối khác không", () => {
    Object.assign(nav, { path: "/create", query: "source=topic" });
    render(<Sidebar />);
    expect(screen.getByRole("link", { name: "Video lẻ" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Làm lại từ video mẫu" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("link", { name: "Review sản phẩm" })).not.toHaveAttribute("aria-current");
  });

  it("đường dẫn cũ thuộc đúng mục", async () => {
    const { hubOf, pageTitle } = await import("./Sidebar");
    const hub = (p: string) => hubOf(p)?.label;
    expect(hub("/trends")).toBe("Bắt trend");
    expect(hub("/research")).toBe("Bắt trend");
    expect(hub("/references")).toBe("Video mẫu");
    expect(hub("/ideas")).toBe("Xưởng sản xuất");
    expect(hub("/videos/12")).toBe("Xưởng sản xuất");
    expect(hub("/autopilot")).toBe("Xưởng sản xuất");
    expect(hub("/review")).toBe("Xưởng sản xuất");
    expect(hub("/characters")).toBe("Nhân vật & chuỗi");
    expect(hub("/voices")).toBe("Giọng đọc");
    expect(hub("/music")).toBe("Nhạc nền");
    expect(hub("/assets")).toBe("Kho tài nguyên");
    expect(hub("/library")).toBe("Cảnh & phong cách");
    expect(hub("/products/3")).toBe("Sản phẩm");
    expect(hub("/reports")).toBe("Báo cáo");
    expect(hub("/")).toBe("Tổng quan");
    expect(pageTitle("/trends")).toBe("Xu hướng");
    expect(pageTitle("/create")).toBe("Tạo video");
    expect(pageTitle("/videos/12/edit")).toBe("Chỉnh sửa video");
  });

  it("mặc định mở rộng (có tên mục); nút thu gọn còn icon và nhớ lựa chọn", async () => {
    const { unmount } = render(<Sidebar />);
    expect(screen.getByText("Kho tài nguyên")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Thu gọn menu" }));
    expect(screen.queryByText("Kho tài nguyên")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Kho tài nguyên" })).toHaveAttribute("title", "Kho tài nguyên");
    expect(window.localStorage.getItem(SIDEBAR_KEY)).toBe("collapsed");
    unmount();
    render(<Sidebar />);
    expect(screen.queryByText("Kho tài nguyên")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Mở rộng menu" }));
    expect(screen.getByText("Kho tài nguyên")).toBeInTheDocument();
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
    expect(within(dialog).getByText("Kho tài nguyên")).toBeInTheDocument();
    await userEvent.click(within(dialog).getByRole("link", { name: "Báo cáo" }));
    expect(onClose).toHaveBeenCalledTimes(1);
    await userEvent.keyboard("{Escape}");
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
