import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import { idea, routeFetch, scene, storyboard } from "@/test/fixtures";

import { FreeVideoForm } from "./FreeVideoForm";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
afterEach(() => {
  vi.unstubAllGlobals();
  window.localStorage.clear();
});

const OPTIONS = {
  settings: [
    { id: "studio", label: "Studio màu thương hiệu" },
    { id: "living_room", label: "Phòng khách" },
    { id: "kitchen", label: "Bếp" },
  ],
  pillars: ["Vẹt mách mẹo", "Hỏi Vẹt đáp"],
  friend: { name: "Mây", color: "#7CC6FE" },
  mascot: { name: "Vẹt", color: "#FAD85D", accent: "#2BB673" },
  soft_cta: "Theo dõi Vẹt Biết Hết để xem thêm nha!",
};
const CHECKED =
  "Vẹt biết hết nè!\nMây: Vẹt ơi, ngủ trưa bao lâu là vừa?\nVẹt: [KIỂM TRA THÔNG TIN: số phút ngủ trưa]\nTheo dõi Vẹt Biết Hết để xem thêm nha!";
const SCRIPTS = {
  variants: [
    { title: "Bản 1", lines: CHECKED.split("\n"), script: CHECKED, caption: "Ngủ trưa bao lâu?", hashtags: ["#VẹtBiếtHết"], slots: ["[KIỂM TRA THÔNG TIN: số phút ngủ trưa]"] },
    { title: "Bản 2", lines: ["a"], script: "Bản hai đủ dài để chia cảnh luôn nha.", caption: "", hashtags: [], slots: [] },
  ],
  source: "rules",
  source_label: "Mẫu có sẵn (chưa dùng AI)",
  ai_error: null,
};

describe("Tạo video tự do (không cần sản phẩm)", () => {
  it("chủ đề → ý tưởng → kịch bản → chặn khi còn [KIỂM TRA THÔNG TIN] → chia cảnh không có sản phẩm", async () => {
    const free = idea(31, { product_id: null, product_name: "", kind: "free", topic: "Ngủ trưa", pillar: "Hỏi Vẹt đáp", hook: "Hỏi Vẹt: Ngủ trưa?" });
    const f = routeFetch({
      "GET /api/freeform/options": OPTIONS,
      "GET /api/voices": ["Thùy Dung", "Mai Anh"],
      "POST /api/topics/ideas": { ideas: [free], source: "rules", source_label: "Mẫu có sẵn (chưa dùng AI)", ai_error: null, skipped_pillars: [] },
      "POST /api/ideas/31/scripts": SCRIPTS,
      "POST /api/videos": storyboard([scene(1)], {}, { id: 44, kind: "free", affiliate: false, product_id: null }),
    });
    render(<FreeVideoForm />);
    await userEvent.type(await screen.findByLabelText("Chủ đề video"), "Ngủ trưa");
    await userEvent.click(screen.getByRole("checkbox", { name: /Thêm bạn diễn “Mây”/ }));
    await userEvent.click(screen.getByRole("button", { name: "hoặc xem ý tưởng trước" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Mẫu có sẵn (chưa dùng AI)");
    const card = screen.getByRole("article", { name: "Ý tưởng: Hỏi Vẹt: Ngủ trưa?" });
    await userEvent.click(within(card).getByRole("button", { name: "Viết kịch bản" }));
    expect(await screen.findByLabelText("Kịch bản")).toHaveValue(CHECKED);
    expect(screen.getByTestId("slots")).toHaveTextContent("Còn 1 chỗ");
    expect(screen.getByRole("button", { name: "Chia cảnh" })).toBeDisabled();
    await userEvent.click(screen.getByRole("radio", { name: "Phòng khách" }));
    await userEvent.click(screen.getByRole("button", { name: "Bỏ các chỗ trống" }));
    await userEvent.selectOptions(screen.getByLabelText("Giọng bạn diễn"), "Mai Anh");
    await userEvent.click(screen.getByRole("button", { name: "Chia cảnh" }));
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/videos/44"));
    const call = f.mock.calls.find(([url, init]) => String(url).endsWith("/api/videos") && init?.method === "POST");
    const body = JSON.parse(String(call?.[1]?.body));
    expect(body).toMatchObject({ product_id: null, topic: "Ngủ trưa", setting: "living_room", use_friend: true, friend_voice: "Mai Anh", idea_id: 31 });
    expect(body.script).not.toContain("[");
    const topicCall = f.mock.calls.find(([url]) => String(url).endsWith("/api/topics/ideas"));
    expect(JSON.parse(String(topicCall?.[1]?.body))).toMatchObject({ topic: "Ngủ trưa", use_friend: true });
  });

  it("Gợi ý kịch bản ngay theo chủ đề kênh", async () => {
    const f = routeFetch({
      "GET /api/freeform/options": OPTIONS,
      "GET /api/voices": [],
      "POST /api/topics/script-suggestions": SCRIPTS,
    });
    render(<FreeVideoForm />);
    await userEvent.selectOptions(await screen.findByLabelText("Chủ đề kênh"), "Hỏi Vẹt đáp");
    await userEvent.click(screen.getByRole("button", { name: "Viết kịch bản bằng AI" }));
    await userEvent.click(await screen.findByRole("radio", { name: "Bản 2" }));
    expect(screen.getByLabelText("Kịch bản")).toHaveValue("Bản hai đủ dài để chia cảnh luôn nha.");
    expect(screen.getByRole("button", { name: "Chia cảnh" })).toBeEnabled();
    const call = f.mock.calls.find(([url]) => String(url).endsWith("/script-suggestions"));
    expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({ pillar: "Hỏi Vẹt đáp" });
  });

  it("nhập tiêu đề, nhận nội dung chi tiết từ Gemini và hiện banner Gemini + caption", async () => {
    const f = routeFetch({
      "GET /api/freeform/options": OPTIONS,
      "GET /api/voices": [],
      "POST /api/topics/script-suggestions": {
        ...SCRIPTS,
        variants: [
          {
            title: "Bản 1: Chi tiết",
            lines: ["Câu mở đầu chi tiết", "Ý một cụ thể rất dễ áp dụng cho bạn."],
            script: "Câu mở đầu chi tiết.\nÝ một cụ thể rất dễ áp dụng cho bạn.",
            caption: "Caption gợi ý từ Gemini",
            hashtags: ["#giamcan"],
            slots: [],
          },
        ],
        source: "gemini",
        source_label: "Gemini",
      },
      "POST /api/videos": storyboard([scene(1)], {}, { id: 55, kind: "free", affiliate: false, product_id: null }),
    });
    render(<FreeVideoForm />);
    await userEvent.type(await screen.findByLabelText("Chủ đề video"), "Bí quyết giảm cân");
    await userEvent.click(screen.getByRole("button", { name: "Viết kịch bản bằng AI" }));
    expect(await screen.findByText(/Do Gemini viết/)).toBeInTheDocument();
    expect(screen.getByLabelText("Caption bài đăng")).toHaveValue("Caption gợi ý từ Gemini\n\n#giamcan");
    await userEvent.click(screen.getByRole("button", { name: "Chia cảnh" }));
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/videos/55"));
    const call = f.mock.calls.find(([url, init]) => String(url).endsWith("/api/videos") && init?.method === "POST");
    expect(JSON.parse(String(call?.[1]?.body))).toMatchObject({ title: "Bí quyết giảm cân", topic: "Bí quyết giảm cân" });
  });

  it("lưu nháp trên trình duyệt và khôi phục khi mở lại", async () => {
    vi.stubGlobal("fetch", routeFetch({ "GET /api/freeform/options": OPTIONS, "GET /api/voices": [], "GET /api/ai/settings": { active: false, active_label: "Mẫu có sẵn" } }));
    const first = render(<FreeVideoForm />);
    await userEvent.type(await screen.findByRole("textbox", { name: "Chủ đề video" }), "Ngủ trưa");
    first.unmount();
    render(<FreeVideoForm />);
    expect(await screen.findByRole("textbox", { name: "Chủ đề video" })).toHaveValue("Ngủ trưa");
    await userEvent.click(screen.getByRole("button", { name: /Bỏ nháp/ }));
    expect(screen.getByRole("textbox", { name: "Chủ đề video" })).toHaveValue("");
  });

  it("đổi chủ đề sau khi đã có kịch bản: báo kịch bản viết cho chủ đề cũ, xoá được", async () => {
    window.localStorage.setItem(
      "reelaff.draft.free",
      JSON.stringify({ topic: "Tại sao tập mãi không lên cơ?", pillar: "", useFriend: false, setting: "studio", script: "Ăn thiếu protein.\nTạ quá nhẹ.", caption: "", scriptFor: "Tại sao tập mãi không lên cơ?" }),
    );
    vi.stubGlobal("fetch", routeFetch({ "GET /api/freeform/options": OPTIONS, "GET /api/voices": [], "GET /api/ai/settings": { active: false, active_label: "Mẫu có sẵn" } }));
    render(<FreeVideoForm />);
    const topic = await screen.findByRole("textbox", { name: "Chủ đề video" });
    expect(screen.queryByText(/viết cho chủ đề/)).not.toBeInTheDocument();
    await userEvent.clear(topic);
    await userEvent.type(topic, "Lịch sử công cụ gặt lúa");
    expect(screen.getByText(/viết cho chủ đề “Tại sao tập mãi không lên cơ\?”/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Xoá kịch bản cũ" }));
    expect(screen.getByRole("textbox", { name: "Kịch bản" })).toHaveValue("");
    expect(screen.queryByText(/viết cho chủ đề/)).not.toBeInTheDocument();
  });
});
