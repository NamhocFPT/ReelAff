import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

import { DEFAULT_CHANNEL } from "@/features/brand/ChannelProfileCard";
import { mockFetch, routeFetch, scene, storyboard } from "@/test/fixtures";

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
    expect(screen.getByRole("button", { name: "Chia cảnh" })).toBeDisabled();
    expect(screen.getByTestId("slots")).toHaveTextContent("Còn 3 chỗ");
    await userEvent.click(screen.getByRole("button", { name: "Bỏ các chỗ trống" }));
    expect(screen.getByLabelText("Kịch bản")).toHaveValue(
      "Bạn đã biết tới Quạt mini chưa?\nLink sản phẩm mình để ở bình luận đầu tiên nhé!",
    );
    expect(screen.getByRole("button", { name: "Chia cảnh" })).toBeEnabled();
  });

  it("Gợi ý kịch bản theo chủ đề của kênh, gửi kèm caption nháp", async () => {
    const f = routeFetch({
      "GET /api/products": PRODUCTS,
      "GET /api/voices": ["Thùy Dung"],
      "GET /api/brand/channel": { ...DEFAULT_CHANNEL },
      "POST /api/products/1/script-suggestions": {
        source: "rules",
        source_label: "Mẫu có sẵn (chưa dùng AI)",
        ai_error: null,
        variants: [
          { title: "Bản 1", lines: [], script: "Vẹt biết hết nè!\nĐừng mua nếu bạn ít đi xa.\nLink Vẹt để ở bình luận đầu tiên nha!", caption: "Nói thật nè", hashtags: ["#VẹtBiếtHết"], slots: [] },
          { title: "Bản 2", lines: [], script: "Hỏi thật nè\n[ĐIỀN TRẢI NGHIỆM THẬT: ai không hợp?]\nLink Vẹt để ở bình luận đầu tiên nha!", caption: "", hashtags: [], slots: ["x"] },
        ],
      },
      "POST /api/videos": { video: { id: 9 } },
    });
    render(<CreateVideoForm />);
    await userEvent.selectOptions(await screen.findByLabelText("Chủ đề"), "Đừng mua nếu…");
    await userEvent.click(screen.getByRole("button", { name: "Gợi ý kịch bản" }));
    await vi.waitFor(() =>
      expect((screen.getByLabelText("Kịch bản") as HTMLTextAreaElement).value).toContain("Đừng mua nếu bạn ít đi xa."),
    );
    const req = f.mock.calls.find(([u]) => String(u).includes("script-suggestions"))!;
    expect(JSON.parse(String(req[1]!.body))).toEqual({ pillar: "Đừng mua nếu…" });
    expect(screen.getByRole("status")).toHaveTextContent("Mẫu có sẵn (chưa dùng AI)");
    await userEvent.click(screen.getByRole("radio", { name: "Bản 2" }));
    expect(screen.getByRole("button", { name: "Chia cảnh" })).toBeDisabled();
    await userEvent.click(screen.getByRole("radio", { name: "Bản 1" }));
    await userEvent.click(screen.getByRole("button", { name: "Chia cảnh" }));
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/videos/9"));
    const [, init] = f.mock.calls.find(([u, i]) => String(u) === "/api/videos" && i?.method === "POST")!;
    expect(JSON.parse(String(init!.body))).toMatchObject({ caption: "Nói thật nè\n\n#VẹtBiếtHết" });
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
