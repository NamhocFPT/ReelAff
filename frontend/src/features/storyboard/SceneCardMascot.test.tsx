import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { StockItem } from "@/lib/types";
import { mockFetch, scene } from "@/test/fixtures";

import { SceneCard, type SceneActions } from "./SceneCard";

afterEach(() => vi.unstubAllGlobals());

const actions = (): SceneActions => ({
  edit: vi.fn(),
  move: vi.fn(),
  split: vi.fn(),
  mergeNext: vi.fn(),
  remove: vi.fn(),
  retry: vi.fn(),
  regenerate: vi.fn(),
  pickBackground: vi.fn(async () => undefined),
  clearBackground: vi.fn(),
});

const item = (over: Partial<StockItem> = {}): StockItem => ({
  provider: "pexels",
  id: "777",
  kind: "video",
  thumb: "https://images.pexels.com/777.jpg",
  width: 1080,
  height: 1920,
  duration: 9,
  author: "Lan Anh",
  author_url: "",
  page_url: "",
  license: "Pexels License",
  portrait: true,
  ...over,
});

function renderCard(s = scene(2), a = actions()) {
  render(<SceneCard scene={s} index={1} count={4} productImage={null} locked={false} actions={a} />);
  return a;
}

describe("Cảnh: mẫu, tư thế, gạch đầu dòng", () => {
  it("chọn mẫu cảnh từ danh sách có ảnh thu nhỏ", async () => {
    const a = renderCard();
    expect(screen.getByRole("article")).toHaveTextContent("Sản phẩm");
    await userEvent.click(screen.getByRole("button", { name: "Mẫu cảnh 2: Sản phẩm" }));
    const list = screen.getByRole("listbox", { name: "Mẫu cảnh 2" });
    expect(within(list).getAllByRole("option")).toHaveLength(13);
    await userEvent.click(within(list).getByRole("button", { name: /So sánh/ }));
    expect(a.edit).toHaveBeenCalledWith(2, { template: "so_sanh" });
    expect(screen.queryByRole("listbox")).not.toBeInTheDocument();
  });

  it("video tự do: chỉ hiện mẫu không cần sản phẩm, chọn được ai nói", async () => {
    const a = actions();
    render(
      <SceneCard
        scene={scene(2, { template: "story", pose: "idle" })}
        index={1}
        count={4}
        productImage={null}
        locked={false}
        actions={a}
        templates={["talk", "dialogue", "list_tips", "fact_card", "qanda", "story"]}
        friendName="Mây"
      />,
    );
    await userEvent.click(screen.getByRole("button", { name: "Mẫu cảnh 2: Kể chuyện" }));
    const list = screen.getByRole("listbox", { name: "Mẫu cảnh 2" });
    expect(within(list).getAllByRole("option")).toHaveLength(6);
    expect(within(list).queryByRole("button", { name: /Sản phẩm/ })).not.toBeInTheDocument();
    await userEvent.click(within(list).getByRole("button", { name: /Thoại/ }));
    expect(a.edit).toHaveBeenCalledWith(2, { template: "dialogue" });
    await userEvent.selectOptions(screen.getByLabelText("Người nói cảnh 2"), "friend");
    expect(a.edit).toHaveBeenCalledWith(2, { speaker: "friend" });
  });

  it("đổi tư thế linh vật hoặc về mặc định", async () => {
    const a = renderCard(scene(2, { pose: "wave", pose_is_default: false }));
    const select = screen.getByLabelText("Tư thế linh vật cảnh 2");
    expect(select).toHaveValue("wave");
    expect(screen.getByRole("option", { name: "Theo mẫu (chỉ sang trái)" })).toBeInTheDocument();
    await userEvent.selectOptions(select, "thinking");
    expect(a.edit).toHaveBeenLastCalledWith(2, { pose: "thinking" });
    await userEvent.selectOptions(select, "");
    expect(a.edit).toHaveBeenLastCalledWith(2, { pose: null });
  });

  it("so sánh có 2 ô Trước/Sau, lưu khi rời ô", async () => {
    const a = renderCard(scene(2, { template: "so_sanh", pose: "point_right", bullets: ["Nóng", "Lạnh"] }));
    expect(screen.queryByLabelText("Ý 3")).not.toBeInTheDocument();
    const after = screen.getByLabelText("Sau");
    await userEvent.clear(after);
    await userEvent.type(after, "Còn đá");
    await userEvent.tab();
    expect(a.edit).toHaveBeenCalledWith(2, { bullets: ["Nóng", "Còn đá"] });
  });

  it("điểm nổi bật có 3 ô", () => {
    renderCard(scene(2, { template: "diem_noi_bat", bullets: ["A"] }));
    expect(screen.getByLabelText("Ý 1")).toHaveValue("A");
    expect(screen.getByLabelText("Ý 3")).toHaveValue("");
  });
});

describe("Cảnh nền", () => {
  it("chưa có khoá: hướng dẫn vào Cài đặt", async () => {
    mockFetch(
      { body: [{ provider: "pexels", connected: false }, { provider: "pixabay", connected: false }] },
      { body: { keywords: ["ice cubes"], source: "rules" } },
    );
    renderCard();
    await userEvent.click(screen.getByRole("button", { name: /Chọn cảnh nền/ }));
    expect(await screen.findByRole("link", { name: /Cài đặt → Video/ })).toHaveAttribute("href", "/settings?tab=video#pexels");
  });

  it("tự tìm theo từ khoá gợi ý rồi chọn một video", async () => {
    const fetch = mockFetch(
      { body: [{ provider: "pexels", connected: true }, { provider: "pixabay", connected: false }] },
      { body: { keywords: ["ice cubes", "summer"], source: "rules" } },
      { body: { items: [item(), item({ id: "8", author: "Minh", portrait: false })], page: 1 } },
    );
    const a = renderCard();
    await userEvent.click(screen.getByRole("button", { name: /Chọn cảnh nền/ }));
    const results = await screen.findByRole("list", { name: "Kết quả cảnh nền" });
    expect(String(fetch.mock.calls[2][0])).toContain("q=ice+cubes");
    expect(within(results).getByText("ngang")).toBeInTheDocument();
    expect(screen.getByLabelText("Từ khoá (tiếng Anh)")).toHaveValue("ice cubes");
    await userEvent.click(screen.getByRole("button", { name: "Chọn video của Lan Anh" }));
    await waitFor(() => expect(a.pickBackground).toHaveBeenCalledWith(2, expect.objectContaining({ id: "777" }), "ice cubes"));
    await waitFor(() => expect(screen.queryByRole("region", { name: "Chọn cảnh nền" })).not.toBeInTheDocument());
  });

  it("lỗi khi chọn hiện ngay trong khung", async () => {
    mockFetch(
      { body: [{ provider: "pexels", connected: true }] },
      { body: { keywords: ["ice"], source: "rules" } },
      { body: { items: [item()], page: 1 } },
    );
    const a = actions();
    a.pickBackground = vi.fn(async () => {
      throw new Error("File quá lớn (trên 25 MB), chọn mục khác");
    });
    renderCard(scene(2), a);
    await userEvent.click(screen.getByRole("button", { name: /Chọn cảnh nền/ }));
    await userEvent.click(await screen.findByRole("button", { name: "Chọn video của Lan Anh" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("File quá lớn");
  });

  it("hiện tác giả cảnh nền và cho bỏ", async () => {
    const a = renderCard(
      scene(2, {
        background: { id: 1, provider: "pexels", kind: "video", url: "/api/stock/files/x.mp4", author: "Lan Anh", author_url: "", page_url: "", license: "" },
      }),
    );
    expect(screen.getByTestId("bg-2")).toHaveTextContent("Lan Anh / Pexels");
    await userEvent.click(screen.getByRole("button", { name: "Bỏ cảnh nền" }));
    expect(a.clearBackground).toHaveBeenCalledWith(2);
  });
});

describe("Khớp nội dung", () => {
  it("cảnh có hình lời không gọi tên: hiện Cần sửa kèm thẻ và lý do, chỉ ở cảnh đó", () => {
    renderCard({ ...scene(2), visual_flags: ['Bối cảnh "courtroom" (courtroom): lời cảnh này (và các câu trước) không nói tới nơi này'] });
    const note = screen.getByRole("note", { name: "Cần sửa cảnh 2" });
    expect(within(note).getByText(/courtroom/)).toBeInTheDocument();
  });

  it("không có lỗi: không hiện gì", () => {
    renderCard({ ...scene(2), visual_flags: [] });
    expect(screen.queryByRole("note", { name: /Cần sửa cảnh/ })).not.toBeInTheDocument();
  });
});
