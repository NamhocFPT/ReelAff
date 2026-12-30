import { fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import { mockFetch, product, routeFetch, scene, storyboard } from "@/test/fixtures";

import { StoryboardView } from "./StoryboardView";

// Nháp bài đăng có test riêng; ở đây bỏ qua để không lấy mất phản hồi giả của fetch.
vi.mock("./PostDraftCard", () => ({ PostDraftCard: () => null }));
// Thanh tiến trình có test riêng (features/workflow).
vi.mock("@/features/workflow/VideoStepper", () => ({ VideoStepper: () => null }));

afterEach(() => vi.unstubAllGlobals());

const view = () =>
  render(
    <ToastProvider>
      <StoryboardView videoId={7} pollMs={20} />
    </ToastProvider>,
  );

const callsTo = (f: ReturnType<typeof mockFetch>, url: string) =>
  f.mock.calls.filter(([u]) => String(u) === url).map(([, init]) => init as RequestInit);

describe("StoryboardView", () => {
  it("hiện từng cảnh, tổng thời lượng, cảnh báo và tiến độ", async () => {
    mockFetch({
      body: storyboard([scene(1), scene(2, { status: "done", approved: true }), scene(3)], {
        warnings: ["Video hơi ngắn (12 giây), nên từ 15 giây."],
      }),
    });
    view();
    expect(await screen.findAllByRole("article")).toHaveLength(3);
    expect(screen.getByTestId("progress")).toHaveTextContent("1/3 cảnh xong");
    expect(screen.getByTestId("total-duration")).toHaveTextContent("Tổng 12.0 giây · 3 cảnh");
    expect(screen.getByText(/Video hơi ngắn/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Duyệt tất cả \(2\)/ })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Dựng video cuối" })).toBeDisabled();
  });

  it("sửa lời đọc khi rời ô, chỉ gửi khi nội dung đổi", async () => {
    const f = mockFetch({ body: storyboard([scene(1), scene(2)]) });
    view();
    const card = within((await screen.findAllByRole("article"))[0]);
    const box = card.getByLabelText("Lời đọc");
    fireEvent.blur(box);
    expect(callsTo(f, "/api/scenes/1")).toHaveLength(0);
    await userEvent.clear(box);
    await userEvent.type(box, "Lời mới");
    fireEvent.blur(box);
    await vi.waitFor(() => expect(callsTo(f, "/api/scenes/1")).toHaveLength(1));
    const init = callsTo(f, "/api/scenes/1")[0];
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(String(init.body))).toEqual({ narration: "Lời mới" });
  });

  it("đổi thứ tự gửi danh sách id mới", async () => {
    const f = mockFetch({ body: storyboard([scene(1), scene(2), scene(3)]) });
    view();
    await userEvent.click(await screen.findByRole("button", { name: "Đưa cảnh 3 lên" }));
    await vi.waitFor(() => expect(callsTo(f, "/api/videos/7/reorder")).toHaveLength(1));
    expect(JSON.parse(String(callsTo(f, "/api/videos/7/reorder")[0].body))).toEqual({ scene_ids: [1, 3, 2] });
    expect(screen.getByRole("button", { name: "Đưa cảnh 1 lên" })).toBeDisabled();
  });

  it("nhãn trạng thái, lỗi tiếng Việt và nút Thử lại chỉ ở cảnh lỗi", async () => {
    const f = mockFetch({
      body: storyboard([
        scene(1, { status: "generating_voice", approved: true, elapsed_seconds: 3 }),
        scene(2, { status: "failed", approved: true, attempts: 1, error: "Tạo giọng đọc thất bại: chưa cài VieNeu-TTS" }),
        scene(3, { status: "done", approved: true, audio_url: "/api/videos/7/media/a.wav", preview_url: "/api/videos/7/media/a.png" }),
      ]),
    });
    view();
    expect(await screen.findByTestId("status-1")).toHaveTextContent("Đang tạo giọng(1/3)");
    expect(screen.getByTestId("status-2")).toHaveTextContent("Lỗi");
    expect(screen.getByTestId("status-3")).toHaveTextContent("Xong");
    expect(screen.getByRole("alert")).toHaveTextContent("chưa cài VieNeu-TTS");
    expect(screen.getAllByRole("button", { name: /Thử lại/ })).toHaveLength(1);
    expect(screen.getByRole("img", { name: "Xem trước cảnh 3" })).toBeInTheDocument();
    // Đang có cảnh chạy: khoá sửa cấu trúc nhưng vẫn thử lại được cảnh lỗi
    expect(screen.getByRole("button", { name: "Xoá cảnh 2" })).toBeDisabled();
    await userEvent.click(screen.getByRole("button", { name: /Thử lại/ }));
    await vi.waitFor(() => expect(callsTo(f, "/api/scenes/2/retry")).toHaveLength(1));
    expect(callsTo(f, "/api/scenes/2/retry")[0].method).toBe("POST");
  });

  it("tạo lại riêng một cảnh đã xong", async () => {
    const f = mockFetch({ body: storyboard([scene(1, { status: "done", approved: true }), scene(2, { status: "done", approved: true })]) });
    view();
    await userEvent.click((await screen.findAllByRole("button", { name: /Tạo lại cảnh này/ }))[1]);
    await vi.waitFor(() => expect(callsTo(f, "/api/scenes/2/regenerate")).toHaveLength(1));
    expect(callsTo(f, "/api/scenes/1/regenerate")).toHaveLength(0);
    expect(screen.getByRole("button", { name: "Dựng video cuối" })).toBeEnabled();
  });

  it("tự hỏi lại tiến độ khi còn cảnh đang chạy", async () => {
    const f = mockFetch(
      { body: storyboard([scene(1, { status: "queued", approved: true })]) },
      { body: storyboard([scene(1, { status: "rendering", approved: true })]) },
      { body: storyboard([scene(1, { status: "done", approved: true })]) },
    );
    view();
    expect(await screen.findByTestId("status-1")).toHaveTextContent("Đang chờ");
    expect(await screen.findByText("1/1 cảnh xong")).toBeInTheDocument();
    const n = callsTo(f, "/api/videos/7/storyboard").length;
    await new Promise((r) => setTimeout(r, 80));
    expect(callsTo(f, "/api/videos/7/storyboard").length).toBe(n); // xong rồi thì dừng hỏi
  });

  it("báo lỗi khi tạo video mà còn cảnh chưa duyệt", async () => {
    mockFetch({ body: storyboard([scene(1)]) }, { status: 409, body: { detail: "Còn 1 cảnh chưa duyệt. Bấm “Duyệt tất cả” trước." } }, { body: storyboard([scene(1)]) });
    view();
    await userEvent.click(await screen.findByRole("button", { name: /Tạo video/ }));
    expect(await screen.findByText(/Còn 1 cảnh chưa duyệt/)).toBeInTheDocument();
  });
});

describe("StoryboardView ảnh và tải xuống", () => {
  const imgs = [
    { name: "img-aaaaaaaaaaaa.png", url: "/api/products/1/images/img-aaaaaaaaaaaa.png" },
    { name: "img-bbbbbbbbbbbb.jpg", url: "/api/products/1/images/img-bbbbbbbbbbbb.jpg" },
  ];

  it("chọn ảnh riêng cho cảnh gửi tên ảnh", async () => {
    const f = mockFetch({ body: storyboard([scene(1), scene(2, { asset: "icon", icon: "😩" })], {}, { product_images: imgs }) });
    view();
    const group = await screen.findByRole("radiogroup", { name: "Ảnh cho cảnh 1" });
    expect(screen.queryByRole("radiogroup", { name: "Ảnh cho cảnh 2" })).not.toBeInTheDocument();
    await userEvent.click(within(group).getByRole("radio", { name: "Ảnh 2" }));
    await vi.waitFor(() => expect(callsTo(f, "/api/scenes/1")).toHaveLength(1));
    expect(JSON.parse(String(callsTo(f, "/api/scenes/1")[0].body))).toEqual({ image: "img-bbbbbbbbbbbb.jpg" });
  });

  it("có nút tải video khi đã dựng", async () => {
    mockFetch({
      body: storyboard([scene(1, { status: "done", approved: true })], {}, { status: "pending_review", render_url: "/api/videos/7/media/final-v1.mp4", download_url: "/api/videos/7/download" }),
    });
    view();
    expect(await screen.findByRole("link", { name: /Tải video xuống/ })).toHaveAttribute("href", "/api/videos/7/download");
  });
});

describe("StoryboardView video nội dung tự do", () => {
  it("không có dòng công khai, đổi bối cảnh, gắn sản phẩm", async () => {
    const free = storyboard([scene(1, { template: "talk", pose: "wave" }), scene(2, { template: "dialogue", speaker: "friend" })], {}, {
      kind: "free",
      affiliate: false,
      product_id: null,
      product_name: "",
      topic: "Ngủ trưa",
      use_friend: true,
    });
    const attached = storyboard([scene(1)], {}, { affiliate: true, product_name: "Sản phẩm 3" });
    const f = routeFetch({
      "GET /api/videos/7/storyboard": free,
      "GET /api/products": [product(3)],
      "PATCH /api/videos/7": (init?: RequestInit) => (String(init?.body).includes("product_id") ? attached : free),
    });
    view();
    expect(await screen.findByText(/Nội dung tự do · Ngủ trưa/)).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Bối cảnh và nhân vật" })).toHaveTextContent("không có dòng công khai");
    expect(screen.getByLabelText("Người nói cảnh 2")).toHaveValue("friend");
    await userEvent.selectOptions(screen.getByLabelText("Bối cảnh"), "living_room");
    await vi.waitFor(() => expect(callsTo(f, "/api/videos/7").length).toBe(1));
    expect(JSON.parse(String(callsTo(f, "/api/videos/7")[0].body))).toEqual({ setting: "living_room" });
    await userEvent.selectOptions(await screen.findByLabelText("Gắn sản phẩm"), "3");
    expect(await screen.findByText(/Video tiếp thị: có dòng công khai/)).toBeInTheDocument();
  });
});

describe("StoryboardView tự chọn cảnh nền", () => {
  it("nút cho tất cả cảnh gọi API và báo kết quả", async () => {
    const sb = storyboard([scene(1), scene(2)]);
    const fetch = routeFetch({
      "GET /api/videos/7/storyboard": sb,
      "GET /api/products": [],
      "POST /api/videos/7/auto-backgrounds": { ...sb, auto_background: { picked: 2, skipped: 0, note: "Cảnh nền: 2 cảnh (Pixabay)" } },
    });
    view();
    await userEvent.click(await screen.findByRole("button", { name: /Tự chọn cảnh nền cho tất cả cảnh/ }));
    expect(await screen.findByText("Cảnh nền: 2 cảnh (Pixabay)")).toBeInTheDocument();
    const [init] = callsTo(fetch, "/api/videos/7/auto-backgrounds");
    expect(JSON.parse(String(init.body))).toEqual({ provider: "auto", replace: false });
  });

  it("video Người que: hiện đúng nhân vật Que, nhãn Người que nói và cho đổi người dẫn", async () => {
    const stick = {
      ...storyboard(
        [
          scene(1, { template: "talk", asset: "mascot", pose: "wave" }),
          scene(2, { template: "dialogue", asset: "mascot", speaker: "mascot" }),
        ],
        {},
        {
          kind: "free",
          affiliate: false,
          use_friend: true,
          friend_name: "Mây",
          look: "whiteboard",
          host_id: 11,
          host_name: "Que",
          host_species: "stickman",
          host_rig: { name: "Que", color: "#1F2937", accent: "#E63946", species: "stickman", hair: "short", show: true },
        },
      ),
      hosts: [
        { id: 3, name: "Vẹt Vàng", species: "parrot" as const, species_label: "Vẹt" },
        { id: 11, name: "Que", species: "stickman" as const, species_label: "Người que" },
      ],
    };
    const f = routeFetch({
      "GET /api/videos/7/storyboard": stick,
      "GET /api/products": [],
      "PATCH /api/videos/7": stick,
    });
    view();
    expect(await screen.findByLabelText("Người dẫn")).toHaveValue("11");
    expect(screen.getAllByTestId("host-avatar-stickman").length).toBeGreaterThanOrEqual(3);
    expect(screen.getAllByText("Người que nói").length).toBeGreaterThan(0);
    expect(screen.queryByText("Vẹt nói")).not.toBeInTheDocument();
    expect(screen.queryByText("Vẹt")).not.toBeInTheDocument();
    expect(screen.getAllByRole("option", { name: "Vẫy tay chào" }).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByRole("option", { name: "Que" }).length).toBeGreaterThanOrEqual(1);

    await userEvent.selectOptions(screen.getByLabelText("Người dẫn"), "3");
    await vi.waitFor(() => expect(callsTo(f, "/api/videos/7").length).toBe(1));
    expect(JSON.parse(String(callsTo(f, "/api/videos/7")[0].body))).toEqual({ host_id: 3 });
  });
});
