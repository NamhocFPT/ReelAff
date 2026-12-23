import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import { mockFetch } from "@/test/fixtures";

import { BrandKitCard, DEFAULT_BRAND, validateBrand } from "./BrandKitCard";

afterEach(() => vi.unstubAllGlobals());

describe("Bộ nhận diện", () => {
  it("kiểm tra tên và mã màu", () => {
    expect(validateBrand(DEFAULT_BRAND)).toBeNull();
    expect(validateBrand({ ...DEFAULT_BRAND, mascot_name: "  " })).toMatch(/đặt tên/);
    expect(validateBrand({ ...DEFAULT_BRAND, color: "vàng" })).toMatch(/#RRGGBB/);
  });

  it("tải bộ nhận diện, xem trước vẹt và lưu", async () => {
    const fetch = mockFetch(
      { body: { ...DEFAULT_BRAND, mascot_name: "Vẹt Vàng", saved: false } },
      { body: { ...DEFAULT_BRAND, mascot_name: "Vẹt Xanh", color: "#5DD39E", accent: "#F5A623", saved: true } },
    );
    render(
      <ToastProvider>
        <BrandKitCard />
      </ToastProvider>,
    );
    expect(await screen.findByRole("img", { name: "Linh vật vẹt" })).toBeInTheDocument();
    const name = screen.getByLabelText("Tên linh vật");
    await userEvent.clear(name);
    await userEvent.type(name, "Vẹt Xanh");
    await userEvent.click(screen.getByRole("button", { name: /Xanh lá/ }));
    await userEvent.click(screen.getByRole("button", { name: "Lưu bộ nhận diện" }));
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    const [url, init] = fetch.mock.calls[1];
    expect(String(url)).toBe("/api/brand");
    expect(JSON.parse(String(init?.body))).toEqual({
      mascot_name: "Vẹt Xanh",
      color: "#5DD39E",
      accent: "#F5A623",
      show_mascot: true,
    });
    expect(await screen.findByText("Đã lưu bộ nhận diện")).toBeInTheDocument();
  });

  it("báo lỗi khi tên trống, không gửi lên máy chủ", async () => {
    const fetch = mockFetch({ body: DEFAULT_BRAND });
    render(
      <ToastProvider>
        <BrandKitCard />
      </ToastProvider>,
    );
    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(1));
    await userEvent.clear(screen.getByLabelText("Tên linh vật"));
    await userEvent.click(screen.getByRole("button", { name: "Lưu bộ nhận diện" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("đặt tên");
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
