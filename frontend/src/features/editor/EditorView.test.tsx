import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { forwardRef } from "react";
import { afterEach, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import { routeFetch, scene, storyboard } from "@/test/fixtures";

import { EditorView } from "./EditorView";
import { applyDrafts, withOrigin } from "./props";

// Trình phát Remotion cần canvas/video thật: thay bằng bản ghi props để kiểm tra
const played: Record<string, unknown>[] = [];
vi.mock("@remotion/player", () => ({
  Player: forwardRef(function FakePlayer(p: { inputProps: Record<string, unknown> }) {
    played.push(p.inputProps);
    return <div data-testid="player" />;
  }),
}));

afterEach(() => {
  vi.unstubAllGlobals();
  played.length = 0;
  localStorage.clear();
});

const props = (n = 2) => ({
  productName: "Bình giữ nhiệt",
  productImage: "/api/products/1/images/img-aaaaaaaaaaaa.png",
  scenes: Array.from({ length: n }, (_, i) => ({ narration: `Lời ${i + 1}`, caption: `Chữ ${i + 1}`, duration: 4, audio: `/api/videos/7/media/s${i + 1}.wav`, stickers: null })),
  music: null,
});

const view = () =>
  render(
    <ToastProvider>
      <EditorView videoId={7} pollMs={20} />
    </ToastProvider>,
  );

const lastScenes = () => (played[played.length - 1].scenes as { caption: string; stickers?: { text: string }[] | null }[]);
const bodyOf = (f: ReturnType<typeof routeFetch>, method: string, url: string) =>
  f.mock.calls.filter(([u, i]) => String(u) === url && (i?.method ?? "GET") === method).map(([, i]) => JSON.parse(String(i?.body ?? "null")));

describe("EditorView", () => {
  it("hướng dẫn nhanh: tự mở lần đầu, bỏ qua thì không mở lại, nút ? mở lại; Nâng cao gấp được", async () => {
    const sb = storyboard([scene(1, { status: "done" }), scene(2, { status: "done" })], {}, { status: "pending_review", render_url: "/x.mp4" });
    routeFetch({ "GET /api/videos/7/storyboard": sb, "GET /api/videos/7/editor-props": props() });
    const v = view();
    const tour = await screen.findByRole("dialog", { name: /Hướng dẫn nhanh/ });
    expect(tour).toHaveTextContent("Bước 1/6");
    await userEvent.click(screen.getByRole("button", { name: "Tiếp" }));
    expect(tour).toHaveTextContent("Bước 2/6");
    await userEvent.click(screen.getByRole("button", { name: "Bỏ qua" }));
    expect(screen.queryByRole("dialog", { name: /Hướng dẫn nhanh/ })).toBeNull();
    v.unmount();
    view();
    await screen.findByRole("button", { name: /Cảnh 1:/ });
    expect(screen.queryByRole("dialog", { name: /Hướng dẫn nhanh/ })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Hướng dẫn nhanh" }));
    expect(await screen.findByRole("dialog", { name: /Hướng dẫn nhanh/ })).toHaveTextContent("Bước 1/6");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog", { name: /Hướng dẫn nhanh/ })).toBeNull();
    // Công cụ ít dùng ẩn trong "Nâng cao" cho tới khi mở
    expect(screen.queryByLabelText("Cỡ chữ phụ đề")).toBeNull();
    const adv = screen.getByRole("button", { name: /Nâng cao/ });
    expect(adv).toHaveAttribute("aria-expanded", "false");
    await userEvent.click(adv);
    expect(screen.getByLabelText("Cỡ chữ phụ đề")).toBeInTheDocument();
    expect(localStorage.getItem("reelaff.editor.advanced")).toBe("1");
  });


  it("sửa chữ hiện ngay trên xem trước, chỉ lưu khi rời ô", async () => {
    const sb = storyboard([scene(1, { status: "done" }), scene(2, { status: "done" })], {}, { status: "pending_review", render_url: "/x.mp4" });
    const f = routeFetch({ "GET /api/videos/7/storyboard": sb, "GET /api/videos/7/editor-props": props(), "PATCH /api/scenes/1": sb });
    view();
    expect(await screen.findByRole("button", { name: /Cảnh 1:/ })).toBeInTheDocument();
    await waitFor(() => expect(played.length).toBeGreaterThan(0));
    expect(String((played.at(-1) as { productImage: string }).productImage)).toMatch(/^http:\/\/localhost.*\/api\/products/);
    const box = screen.getByLabelText("Chữ trên màn hình");
    await userEvent.clear(box);
    await userEvent.type(box, "Mới toanh");
    expect(lastScenes()[0].caption).toBe("Mới toanh");
    expect(bodyOf(f, "PATCH", "/api/scenes/1")).toHaveLength(0);
    fireEvent.blur(box);
    await waitFor(() => expect(bodyOf(f, "PATCH", "/api/scenes/1")).toEqual([{ caption: "Mới toanh" }]));
    // Chưa đổi gì sau lần dựng trước -> nút dựng lại tắt
    expect(screen.getByRole("button", { name: /Lưu & dựng lại/ })).toBeDisabled();
  });

  it("thêm nhãn dán và dựng lại phần đã đổi", async () => {
    const sb = storyboard([scene(1), scene(2)]);
    // Như máy chủ thật: sau khi bấm dựng lại, hỏi tiến độ vẫn thấy "đang tạo lại". Trước đây GET
    // luôn trả bản chưa dựng lại, nên vòng hỏi tiến độ (20 ms) có thể xoá dòng tiến độ trước khi
    // test kịp đọc khi máy đang bận -> test lỗi ngẫu nhiên.
    const rebuilding = storyboard([scene(1, { status: "queued" }), scene(2, { status: "done" })], {}, { rebuild_pending: true });
    let rebuilt = false;
    const f = routeFetch({
      "GET /api/videos/7/storyboard": () => (rebuilt ? rebuilding : sb),
      "GET /api/videos/7/editor-props": props(),
      "PATCH /api/scenes/1": sb,
      "POST /api/videos/7/rebuild": () => {
        rebuilt = true;
        return rebuilding;
      },
    });
    view();
    await userEvent.click(await screen.findByRole("button", { name: "🔥 Hot" }));
    await waitFor(() => expect(bodyOf(f, "PATCH", "/api/scenes/1")).toEqual([{ stickers: [{ text: "🔥 Hot", x: 50, y: 40, size: 1 }] }]));
    await waitFor(() => expect(screen.getByRole("button", { name: /Lưu & dựng lại/ })).toBeEnabled());
    await userEvent.click(screen.getByRole("button", { name: /Lưu & dựng lại/ }));
    expect(await screen.findByText(/Đang tạo lại cảnh đã đổi \(1\/2 cảnh xong\)/)).toBeInTheDocument();
  });

  it("phím tắt: Ctrl+D nhân bản, Delete hỏi trước khi xoá", async () => {
    const sb = storyboard([scene(1), scene(2)]);
    const f = routeFetch({
      "GET /api/videos/7/storyboard": sb,
      "GET /api/videos/7/editor-props": props(),
      "POST /api/scenes/1/duplicate": storyboard([scene(1), scene(3), scene(2)]),
      "DELETE /api/scenes/1": storyboard([scene(2)]),
    });
    view();
    await screen.findByRole("button", { name: /Cảnh 1:/ });
    fireEvent.keyDown(window, { key: "d", ctrlKey: true });
    await waitFor(() => expect(f.mock.calls.some(([u]) => String(u) === "/api/scenes/1/duplicate")).toBe(true));
    expect(await screen.findAllByRole("button", { name: /Cảnh \d:/ })).toHaveLength(3);
    fireEvent.keyDown(window, { key: "Delete" });
    expect(await screen.findByRole("alertdialog")).toHaveTextContent(/Xoá cảnh 1/);
    await userEvent.click(screen.getByRole("button", { name: "Xoá cảnh" }));
    await waitFor(() => expect(f.mock.calls.some(([u, i]) => String(u) === "/api/scenes/1" && i?.method === "DELETE")).toBe(true));
  });

  it("click chọn chữ trên hình, chỉnh tốc độ CapCut và hiện đủ tư thế Người que", async () => {
    const stick = storyboard(
      [
        scene(1, {
          template: "talk",
          asset: "mascot",
          pose: "wave",
          stickers: [{ text: "🔥 Hot", x: 50, y: 40, size: 1 }],
        }),
      ],
      {},
      {
        kind: "free",
        affiliate: false,
        look: "whiteboard",
        speech_rate: 1,
        host_id: 11,
        host_name: "Que",
        host_species: "stickman",
        host_rig: { name: "Que", color: "#1F2937", accent: "#E63946", species: "stickman", hair: "short", show: true },
      },
    );
    const f = routeFetch({
      "GET /api/videos/7/storyboard": stick,
      "GET /api/videos/7/editor-props": props(1),
      "PATCH /api/scenes/1": stick,
      "PATCH /api/videos/7": { ...stick, video: { ...stick.video, speech_rate: 1.5 } },
    });
    view();
    // Click trực tiếp chữ trên khung hình -> focus vào ô sửa chữ trên màn hình
    await userEvent.click(await screen.findByRole("button", { name: "Chọn chữ trên màn hình" }));
    expect(screen.getByLabelText("Chữ trên màn hình")).toHaveFocus();
    expect(screen.getByText(/Đang chọn:/)).toHaveTextContent("Chữ trên màn hình");

    // Click nhãn dán trên khung hình -> focus vào ô sửa nhãn dán đó
    await userEvent.click(screen.getByRole("button", { name: /Chọn nhãn dán 1/ }));
    expect(screen.getByLabelText("Chữ nhãn 1")).toHaveFocus();

    // Chỉ hiện nhãn & tư thế Người que (không còn "Vẹt nói" hay "Vẫy cánh chào")
    expect(screen.queryByRole("option", { name: "Vẹt nói" })).toBeNull();
    expect(screen.getByRole("option", { name: "Người que nói" })).toBeInTheDocument();
    expect(screen.queryByRole("option", { name: "Vẫy cánh chào" })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Chống nạnh tự tin" }));
    await waitFor(() => expect(bodyOf(f, "PATCH", "/api/scenes/1")).toContainEqual({ pose: "hands_hips" }));

    // Tốc độ video kiểu CapCut -> bấm 1.5x rồi Áp dụng
    await userEvent.click(screen.getByRole("button", { name: "1.5x" }));
    await userEvent.click(screen.getByRole("button", { name: "Áp dụng 1.5x" }));
    await waitFor(() => expect(bodyOf(f, "PATCH", "/api/videos/7")).toEqual([{ speech_rate: 1.5 }]));
  });
});

describe("props xem trước", () => {
  it("đổi /api/ thành URL đầy đủ và ghép bản nháp", () => {
    const p = withOrigin({ ...props(1), music: "/api/videos/7/media/music-1.mp3" }, "http://h");
    expect(p.productImage).toBe("http://h/api/products/1/images/img-aaaaaaaaaaaa.png");
    expect(p.music).toBe("http://h/api/videos/7/media/music-1.mp3");
    expect(p.scenes?.[0].audio).toBe("http://h/api/videos/7/media/s1.wav");
    const d = applyDrafts(p, [11], { 11: { caption: "X", stickers: [{ text: "⭐", x: 1, y: 2, size: 1 }], narration: "  " } });
    expect(d.scenes?.[0]).toMatchObject({ caption: "X", narration: "Lời 1", stickers: [{ text: "⭐" }] });
  });
});
