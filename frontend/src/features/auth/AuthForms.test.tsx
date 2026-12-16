import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

import { mockFetch } from "@/test/fixtures";

const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, refresh: vi.fn(), push: vi.fn() }),
  useSearchParams: () => new URLSearchParams("next=/reports"),
}));

import { LoginForm, RegisterForm, safeNext, validatePassword } from "./AuthForms";

afterEach(() => {
  vi.unstubAllGlobals();
  replace.mockReset();
});

describe("safeNext / validatePassword", () => {
  it("chỉ cho chuyển hướng nội bộ", () => {
    expect(safeNext("/reports")).toBe("/reports");
    expect(safeNext("//evil.com")).toBe("/");
    expect(safeNext("https://evil.com")).toBe("/");
    expect(safeNext(null)).toBe("/");
  });
  it("mật khẩu cần 8 ký tự gồm chữ và số", () => {
    expect(validatePassword("abc")).toMatch(/8 ký tự/);
    expect(validatePassword("abcdefgh")).toMatch(/chữ và số/);
    expect(validatePassword("matkhau123")).toBeNull();
  });
});

describe("LoginForm", () => {
  it("hiện lỗi từ máy chủ khi sai mật khẩu", async () => {
    mockFetch({ status: 401, body: { detail: "Email hoặc mật khẩu không đúng" } });
    render(<LoginForm />);
    await userEvent.type(screen.getByLabelText("Email"), "an@example.com");
    await userEvent.type(screen.getByLabelText("Mật khẩu"), "sai12345");
    await userEvent.click(screen.getByRole("button", { name: "Đăng nhập" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Email hoặc mật khẩu không đúng");
    expect(replace).not.toHaveBeenCalled();
  });

  it("đăng nhập đúng thì quay về trang trước đó", async () => {
    const f = mockFetch({ body: { id: 1, email: "an@example.com", name: "An", created_at: "" } });
    render(<LoginForm />);
    await userEvent.type(screen.getByLabelText("Email"), "an@example.com");
    await userEvent.type(screen.getByLabelText("Mật khẩu"), "matkhau123");
    await userEvent.click(screen.getByRole("button", { name: "Đăng nhập" }));
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/reports"));
    expect(f).toHaveBeenCalledWith("/api/auth/login", expect.objectContaining({ method: "POST" }));
  });
});

describe("RegisterForm", () => {
  async function fill(pw: string, confirm: string) {
    await userEvent.type(screen.getByLabelText("Tên hiển thị"), "An");
    await userEvent.type(screen.getByLabelText("Email"), "an@example.com");
    await userEvent.type(screen.getByLabelText("Mật khẩu"), pw);
    await userEvent.type(screen.getByLabelText("Nhập lại mật khẩu"), confirm);
    await userEvent.click(screen.getByRole("button", { name: "Đăng ký" }));
  }

  it("kiểm tra mật khẩu trước khi gửi", async () => {
    const f = mockFetch({ body: {} });
    render(<RegisterForm />);
    await fill("matkhau123", "khac12345");
    expect(screen.getByRole("alert")).toHaveTextContent("không khớp");
    expect(f).not.toHaveBeenCalled();
  });

  it("đăng ký xong chuyển tới Cài đặt để gắn API", async () => {
    mockFetch({ status: 201, body: { id: 1, email: "an@example.com", name: "An", created_at: "" } });
    render(<RegisterForm />);
    await fill("matkhau123", "matkhau123");
    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith("/settings?welcome=1"));
  });
});
