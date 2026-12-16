import { afterEach, vi } from "vitest";

import { mockFetch } from "@/test/fixtures";

import { api, parseError, setUnauthorizedHandler } from "./api";

afterEach(() => vi.unstubAllGlobals());

describe("parseError", () => {
  it("đọc chuỗi, đối tượng có mã và lỗi 422", () => {
    expect(parseError(409, { detail: "Email này đã được đăng ký" }).message).toBe("Email này đã được đăng ký");
    const e = parseError(409, { detail: { code: "shopee_not_connected", message: "Chưa kết nối" } });
    expect(e.code).toBe("shopee_not_connected");
    expect(
      parseError(422, { detail: [{ loc: ["body", "password"], msg: "Value error, Mật khẩu cần có cả chữ và số" }] })
        .message,
    ).toBe("Mật khẩu cần có cả chữ và số");
    expect(parseError(422, { detail: [{ loc: ["body", "email"], msg: "not a valid email", type: "value_error" }] }).message).toBe(
      "Email không hợp lệ",
    );
    expect(parseError(500, null).message).toMatch(/Máy chủ/);
  });
});

describe("api", () => {
  it("gọi đường dẫn tương đối kèm cookie cùng origin", async () => {
    const f = mockFetch({ body: [] });
    await api.products();
    expect(f).toHaveBeenCalledWith("/api/products", expect.objectContaining({ credentials: "same-origin" }));
  });

  it("phiên hết hạn (401) thì gọi handler chuyển về đăng nhập", async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    mockFetch({ status: 401, body: { detail: "Bạn cần đăng nhập" } });
    await expect(api.dashboard()).rejects.toThrow("Bạn cần đăng nhập");
    expect(handler).toHaveBeenCalled();
  });

  it("đăng nhập sai không chuyển trang mà báo lỗi", async () => {
    const handler = vi.fn();
    setUnauthorizedHandler(handler);
    mockFetch({ status: 401, body: { detail: "Email hoặc mật khẩu không đúng" } });
    await expect(api.login("a@b.com", "x")).rejects.toThrow("Email hoặc mật khẩu không đúng");
    expect(handler).not.toHaveBeenCalled();
  });
});
