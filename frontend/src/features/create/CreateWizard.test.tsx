import { render, screen, waitFor } from "@testing-library/react";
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
  it("đọc lựa chọn từ URL, hàng loạt luôn tự động, chỉ bản nháp mới khoá từng bước", () => {
    expect(from("")).toMatchObject({ source: null, step: 1 });
    expect(from("source=topic&step=2")).toMatchObject({ source: "topic", mode: "manual", count: "one", step: 2 });
    expect(from("source=product&count=batch&mode=manual&step=2")).toMatchObject({ mode: "auto", count: "batch" });
    // video mẫu làm được tự động và hàng loạt (nhiều mẫu)
    expect(from("source=reference&mode=auto&count=batch&step=2&refs=4,5")).toMatchObject({ mode: "auto", count: "batch", refs: [4, 5] });
    expect(from("source=draft&mode=auto&count=batch&step=2")).toMatchObject({ mode: "manual", count: "one" });
    expect(from("run=5&step=2")).toMatchObject({ source: "product", mode: "auto", run: 5, step: 2 });
    expect(from("step=2")).toMatchObject({ step: 1 }); // chưa chọn nguồn thì chưa sang bước 2
  });

  it("chọn đúng phần cho bước 2 và tạo URL gọn", () => {
    expect(bodyFor(from("source=product&step=2"))).toBe("product");
    expect(bodyFor(from("source=topic&mode=auto&step=2"))).toBe("auto");
    expect(bodyFor(from("source=topic&count=batch&step=2"))).toBe("batch");
    expect(bodyFor(from("source=reference&step=2"))).toBe("reference");
    expect(bodyFor(from("source=reference&mode=auto&step=2"))).toBe("auto");
    expect(bodyFor(from("source=reference&count=batch&step=2"))).toBe("batch");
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
    expect(replace).toHaveBeenLastCalledWith("/create?source=topic&mode=manual&count=one&style=stickman&length=medium", { scroll: false });
  });
});

describe("CreateWizard", () => {
  beforeEach(() => {
    replace.mockReset();
    search = new URLSearchParams();
  });

  it("bước 1: chọn nguồn, cách làm, số lượng rồi Tiếp tục; video mẫu không bị khoá", async () => {
    routeFetch({ "GET /api/references": [{ id: 4, title: "Mẫu nghề hầu vua", source_kind: "youtube", attribution: "Kênh A" }] });
    const { rerender } = render(<CreateWizard />);
    expect(screen.getByRole("button", { name: /Tiếp tục/ })).toBeDisabled();
    await userEvent.click(screen.getByRole("radio", { name: /Chủ đề tự do/ }));
    expect(replace).toHaveBeenLastCalledWith("/create?source=topic&mode=manual&count=one&style=auto&length=medium", { scroll: false });

    search = new URLSearchParams("source=topic&mode=manual&count=one");
    rerender(<CreateWizard />);
    await userEvent.click(screen.getByRole("radio", { name: /Hàng loạt/ }));
    expect(replace).toHaveBeenLastCalledWith("/create?source=topic&mode=auto&count=batch&style=auto&length=medium", { scroll: false });
    await userEvent.click(screen.getByRole("button", { name: /Tiếp tục/ }));
    // bấm liền nhau trước khi URL kịp đổi: vẫn giữ lựa chọn Hàng loạt vừa bấm
    expect(replace).toHaveBeenLastCalledWith("/create?source=topic&mode=auto&count=batch&style=auto&step=2&length=medium", { scroll: false });

    search = new URLSearchParams("source=reference&mode=auto&count=one&style=stickman");
    rerender(<CreateWizard />);
    expect(screen.getByRole("radio", { name: /Tự động 1 bấm/ })).toBeEnabled();
    expect(screen.getByRole("radio", { name: /Hàng loạt/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: /Tiếp tục/ })).toBeDisabled(); // chưa chọn mẫu
    await userEvent.click(await screen.findByRole("radio", { name: /Mẫu nghề hầu vua/ }));
    expect(replace).toHaveBeenLastCalledWith("/create?source=reference&mode=auto&count=one&style=stickman&ref=4&rewrite=close&length=medium", { scroll: false });
  });

  it("Truyện nhiều tập đã gộp vào Chuỗi video: link cũ chuyển sang Nhân vật & chuỗi", async () => {
    routeFetch({});
    search = new URLSearchParams("source=story&step=2&story=7");
    render(<CreateWizard />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/characters?story=7"));
    expect(screen.queryByRole("radio", { name: /Truyện/ })).not.toBeInTheDocument();
    replace.mockClear();
    search = new URLSearchParams("source=story&step=2");
    render(<CreateWizard />);
    await waitFor(() => expect(replace).toHaveBeenCalledWith("/characters?series=new"));
    search = new URLSearchParams();
  });

  it("bước 2: đổi Tự làm / Tự động ngay tại chỗ, không quay lại bước 1", async () => {
    routeFetch({});
    search = new URLSearchParams("source=reference&ref=4&step=2");
    render(<CreateWizard />);
    await userEvent.click(screen.getByRole("button", { name: /Đổi sang Tự động 1 bấm/ }));
    expect(replace).toHaveBeenLastCalledWith(expect.stringMatching(/source=reference&mode=auto&count=one.*step=2.*ref=4/), { scroll: false });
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

describe("nguồn Ý tưởng đã lưu", () => {
  const IDEA = { id: 7, product_id: null, product_name: "", topic: "Chuyện xưa", kind: "free", pillar: "", hook: "Nghề lạ nhất triều đình", angle: "", why: "", templates: [], slots: [], lines: ["Câu một.", "Câu hai."], caption: "", status: "new", source: "rules", created_at: "2026-12-29T00:00:00Z" };
  beforeEach(() => replace.mockReset());

  it("đọc ý tưởng và giọng từ URL; bước 2 đúng phần", () => {
    expect(from("source=idea&idea=7&voice=Trúc Ly")).toMatchObject({ source: "idea", idea: 7, voice: "Trúc Ly" });
    expect(from("source=idea&count=batch&ideas=7,8")).toMatchObject({ ideas: [7, 8], mode: "auto" });
    expect(bodyFor(from("source=idea&idea=7&step=2"))).toBe("idea");
    expect(bodyFor(from("source=idea&idea=7&mode=auto&step=2"))).toBe("auto");
    expect(bodyFor(from("source=idea&ideas=7,8&count=batch&step=2"))).toBe("batch");
  });

  it("tự động 1 bấm từ ý tưởng gửi idea_id, giọng, phong cách đã chọn", async () => {
    const f = routeFetch({ "GET /api/ideas": [IDEA], "POST /api/auto/runs": { id: 1, status: "queued", stages: [], progress: 0 }, "GET /api/auto/runs": [] });
    search = new URLSearchParams("source=idea&mode=auto&count=one&style=stickman&idea=7&voice=Trúc Ly&step=2");
    render(<CreateWizard />);
    expect(await screen.findByText("“Nghề lạ nhất triều đình”")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Bắt đầu tự động|Tự động tạo video|Bắt đầu/ }));
    const call = f.mock.calls.find(([u, i]) => String(u) === "/api/auto/runs" && i?.method === "POST");
    expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({ idea_id: 7, voice: "Trúc Ly", preset: "stickman_story", topic: "", product_id: null });
  });

  it("hàng loạt từ nhiều ý tưởng gửi idea_ids và giọng", async () => {
    const f = routeFetch({ "GET /api/ideas": [IDEA, { ...IDEA, id: 8, hook: "Nghề quạt cho vua" }], "POST /api/auto/batches": { id: "b", created_at: "2026-12-29T09:00:00Z", total: 2, active: 2, done: 0, failed: 0, cancelled: 0, ready_for_review: 0, progress: 0, runs: [], skipped: [] }, "GET /api/auto/batches": [], "GET /api/products": [], "GET /api/series": [] });
    search = new URLSearchParams("source=idea&mode=auto&count=batch&ideas=7,8&voice=Mai Anh&step=2");
    render(<CreateWizard />);
    expect(await screen.findByText("Nghề quạt cho vua")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Tạo \d+ video|Tạo hàng loạt|Bắt đầu/ }));
    const call = f.mock.calls.find(([u, i]) => String(u) === "/api/auto/batches" && i?.method === "POST");
    expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({ idea_ids: [7, 8], voice: "Mai Anh" });
  });
});
