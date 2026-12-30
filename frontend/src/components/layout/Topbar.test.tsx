import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { vi } from "vitest";

const push = vi.fn();
const logout = vi.fn();
vi.mock("next/navigation", () => ({ usePathname: () => "/queue", useRouter: () => ({ push }), useSearchParams: () => new URLSearchParams() }));
vi.mock("@/features/auth/AuthProvider", () => ({
  useAuth: () => ({ user: { id: 1, name: "An Nguyễn", email: "an@example.com" }, loading: false, logout }),
}));

import { Topbar } from "./Topbar";

describe("Topbar", () => {
  it("hiện tiêu đề trang, người dùng thật và menu đăng xuất", async () => {
    render(<Topbar />);
    expect(screen.getByRole("heading", { level: 1, name: "Hàng đợi đăng" })).toBeInTheDocument();
    expect(screen.getByText("An Nguyễn")).toBeInTheDocument();
    expect(screen.getByText("an@example.com")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Tài khoản" }));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Tài khoản" }));
    await userEvent.click(screen.getByRole("menuitem", { name: /Đăng xuất/ }));
    expect(logout).toHaveBeenCalled();
  });

  it("ô tìm kiếm chuyển tới trang Sản phẩm với từ khoá", async () => {
    render(<Topbar />);
    await userEvent.type(screen.getByLabelText("Tìm sản phẩm Shopee"), "bình giữ nhiệt{Enter}");
    expect(push).toHaveBeenCalledWith("/products?q=b%C3%ACnh%20gi%E1%BB%AF%20nhi%E1%BB%87t");
  });
});

it("màn hình nhỏ: nút Mở menu mở ngăn kéo điều hướng", async () => {
  render(<Topbar />);
  await userEvent.click(screen.getByRole("button", { name: "Mở menu" }));
  expect(screen.getByRole("dialog", { name: "Menu" })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: "Đóng" }));
  expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
});

it("nút đổi giao diện sáng/tối đặt data-theme và nhớ lựa chọn", async () => {
  window.localStorage.clear();
  render(<Topbar />);
  await userEvent.click(screen.getByRole("button", { name: "Chuyển sang giao diện sáng" }));
  expect(document.documentElement.dataset.theme).toBe("light");
  expect(window.localStorage.getItem("reelaff.theme")).toBe("light");
  await userEvent.click(screen.getByRole("button", { name: "Chuyển sang giao diện tối" }));
  expect(document.documentElement.dataset.theme).toBeUndefined();
  expect(window.localStorage.getItem("reelaff.theme")).toBe("dark");
});
