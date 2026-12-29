import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { routeFetch } from "@/test/fixtures";

import { CreateWizard } from "./CreateWizard";
import { bodyFor, flowQuery, parseFlow, presetFor } from "./flow";

const replace = vi.fn();
let search = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace, push: vi.fn() }),
  useSearchParams: () => search,
  usePathname: () => "/create",
}));

const from = (q: string) => parseFlow((k) => new URLSearchParams(q).get(k));

describe("luồng Tạo video", () => {
  it("đọc lựa chọn từ URL, hàng loạt luôn tự động, video mẫu / bản nháp chỉ làm từng bước", () => {
    expect(from("")).toMatchObject({ source: null, step: 1 });
    expect(from("source=topic&step=2")).toMatchObject({ source: "topic", mode: "manual", count: "one", step: 2 });
    expect(from("source=product&count=batch&mode=manual&step=2")).toMatchObject({ mode: "auto", count: "batch" });
    expect(from("source=reference&mode=auto&count=batch&step=2")).toMatchObject({ mode: "manual", count: "one" });
    expect(from("run=5&step=2")).toMatchObject({ source: "product", mode: "auto", run: 5, step: 2 });
    expect(from("step=2")).toMatchObject({ step: 1 }); // chưa chọn nguồn thì chưa sang bước 2
  });

  it("chọn đúng phần cho bước 2 và tạo URL gọn", () => {
    expect(bodyFor(from("source=product&step=2"))).toBe("product");
    expect(bodyFor(from("source=topic&mode=auto&step=2"))).toBe("auto");
    expect(bodyFor(from("source=topic&count=batch&step=2"))).toBe("batch");
    expect(bodyFor(from("source=reference&step=2"))).toBe("reference");
    expect(bodyFor(from("source=draft&step=2"))).toBe("draft");
    expect(flowQuery({ source: "product", mode: "manual", count: "one", step: 2, product: 3 })).toBe("/create?source=product&mode=manual&count=one&step=2&product=3");
  });
});

describe("phong cách Người que", () => {
  it("đọc phong cách từ URL, bản nháp không đổi phong cách, gửi đúng mẫu lên máy chủ", async () => {
    expect(from("source=topic&style=stickman")).toMatchObject({ style: "stickman" });
    expect(from("source=draft&style=stickman")).toMatchObject({ style: "default" });
    expect(from("source=topic")).toMatchObject({ style: "auto" });
    expect(presetFor(from("source=topic&style=stickman"))).toBe("stickman_story");
    expect(presetFor(from("source=topic"))).toBe("auto"); // mặc định: tự chọn theo nội dung
    expect(presetFor(from("source=topic&style=default"))).toBe("");
    expect(flowQuery({ source: "topic", mode: "auto", count: "one", style: "stickman" })).toBe("/create?source=topic&mode=auto&count=one&style=stickman");
    replace.mockReset();
    search = new URLSearchParams("source=topic&mode=manual&count=one");
    routeFetch({});
    render(<CreateWizard />);
    await userEvent.click(screen.getByRole("radio", { name: /Người que kể chuyện/ }));
    expect(replace).toHaveBeenLastCalledWith("/create?source=topic&mode=manual&count=one&style=stickman", { scroll: false });
  });
});

describe("CreateWizard", () => {
  beforeEach(() => {
    replace.mockReset();
    search = new URLSearchParams();
  });

  it("bước 1: chọn nguồn, cách làm, số lượng rồi Tiếp tục; nguồn video mẫu khoá tự động / hàng loạt", async () => {
    routeFetch({});
    const { rerender } = render(<CreateWizard />);
    expect(screen.getByRole("button", { name: /Tiếp tục/ })).toBeDisabled();
    await userEvent.click(screen.getByRole("radio", { name: /Chủ đề tự do/ }));
    expect(replace).toHaveBeenLastCalledWith("/create?source=topic&mode=manual&count=one", { scroll: false });

    search = new URLSearchParams("source=topic&mode=manual&count=one");
    rerender(<CreateWizard />);
    await userEvent.click(screen.getByRole("radio", { name: /Hàng loạt/ }));
    expect(replace).toHaveBeenLastCalledWith("/create?source=topic&mode=auto&count=batch", { scroll: false });
    await userEvent.click(screen.getByRole("button", { name: /Tiếp tục/ }));
    expect(replace).toHaveBeenLastCalledWith("/create?source=topic&mode=manual&count=one&step=2", { scroll: false });

    search = new URLSearchParams("source=reference");
    rerender(<CreateWizard />);
    expect(screen.getByRole("radio", { name: /Tự động 1 bấm/ })).toBeDisabled();
    expect(screen.getByRole("radio", { name: /Hàng loạt/ })).toBeDisabled();
  });

  it("bước 2: hiện lựa chọn đã chọn và nút Sửa quay về bước 1", async () => {
    routeFetch({ "GET /api/videos": [] });
    search = new URLSearchParams("source=draft&step=2");
    render(<CreateWizard />);
    expect(screen.getByText("Tiếp tục bản nháp")).toBeInTheDocument();
    expect(await screen.findByText("Không có video nào đang dở")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Sửa lựa chọn/ }));
    expect(replace).toHaveBeenLastCalledWith("/create?source=draft&mode=manual&count=one", { scroll: false });
  });
});
