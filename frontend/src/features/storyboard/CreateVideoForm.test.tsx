import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

import { mockFetch, scene, storyboard } from "@/test/fixtures";

import { CreateVideoForm, scriptOutline } from "./CreateVideoForm";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
afterEach(() => vi.unstubAllGlobals());

const PRODUCTS = [
  { id: 1, name: "Bình giữ nhiệt" },
  { id: 2, name: "Quạt mini" },
];

describe("CreateVideoForm", () => {
  it("không cho chia cảnh khi khung gợi ý chưa được điền", async () => {
    mockFetch({ body: PRODUCTS }, { body: ["Thùy Dung"] });
    render(<CreateVideoForm productId={2} />);
    expect(await screen.findByLabelText("Sản phẩm")).toHaveValue("2");
    await userEvent.click(screen.getByRole("button", { name: "Dùng khung gợi ý" }));
    expect(screen.getByLabelText("Kịch bản")).toHaveValue(scriptOutline("Quạt mini"));
    await userEvent.click(screen.getByRole("button", { name: "Chia cảnh" }));
    expect(await screen.findByText(/ngoặc vuông/)).toBeInTheDocument();
  });

  it("gửi kịch bản rồi chuyển sang trang phân cảnh", async () => {
    const f = mockFetch({ body: PRODUCTS }, { body: ["Thùy Dung"] }, { status: 201, body: storyboard([scene(1)]) });
    render(<CreateVideoForm />);
    await userEvent.type(await screen.findByLabelText("Kịch bản"), "Quạt này mát lắm. Pin dùng cả ngày. Link ở bình luận nhé!");
    await userEvent.click(screen.getByRole("radio", { name: /1:1/ }));
    await userEvent.click(screen.getByRole("button", { name: "Chia cảnh" }));
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/videos/7"));
    const [, init] = f.mock.calls.find(([u]) => String(u) === "/api/videos")!;
    expect(JSON.parse(String(init!.body))).toMatchObject({ product_id: 1, aspect: "1:1" });
  });
});
