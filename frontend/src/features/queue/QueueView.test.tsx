import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import type { QueueData, QueueItem } from "@/lib/types";
import { routeFetch, video } from "@/test/fixtures";

import { QueueCalendar, QueueView } from "./QueueView";
import { fromVnInput, scheduleWarnings, toVnInput, vnDayKey, vnSlotLabel } from "./time";

afterEach(() => vi.unstubAllGlobals());

const NOW = new Date("2026-12-23T03:00:00Z"); // 10:00 giờ VN

describe("giờ Việt Nam", () => {
  it("đổi qua lại giữa ISO và ô chọn giờ", () => {
    expect(toVnInput("2026-12-23T13:00:00Z")).toBe("2026-12-23T20:00");
    expect(toVnInput("2026-12-23T13:00:00")).toBe("2026-12-23T20:00"); // không có múi giờ = UTC
    expect(fromVnInput("2026-12-23T20:00")).toBe("2026-12-23T20:00:00+07:00");
    expect(vnDayKey("2026-12-23T18:30:00Z")).toBe("2026-12-24");
    expect(vnSlotLabel("2026-12-23T13:00:00Z", NOW)).toBe("Hôm nay 20:00");
    expect(vnSlotLabel("2026-12-24T04:30:00Z", NOW)).toBe("Ngày mai 11:30");
  });

  it("cảnh báo quá khứ, đủ số Reel/ngày, quá gần nhau", () => {
    const opts = { perDay: 2, gapHours: 3, now: NOW };
    expect(scheduleWarnings("2026-12-23T09:00", [], opts)[0]).toMatch(/sau hiện tại/);
    const taken = ["2026-12-23T04:30:00Z", "2026-12-23T13:00:00Z"]; // 11:30 và 20:00
    expect(scheduleWarnings("2026-12-23T23:30", taken, opts).join()).toMatch(/đủ 2\/2/);
    expect(scheduleWarnings("2026-12-24T12:00", ["2026-12-24T04:30:00Z"], opts).join()).toMatch(/cách nhau ít nhất 3 giờ/);
    expect(scheduleWarnings("2026-12-24T20:00", taken, opts)).toEqual([]);
  });
});

const item = (id: number, status: QueueItem["status"], over: Partial<QueueItem> = {}): QueueItem => ({
  ...video(id, status, `Video ${id}`),
  render_url: `/api/videos/${id}/media/final.mp4`,
  post: { caption: `Caption ${id} #vet`, edited: false, first_comment: "👉 Link sản phẩm: https://s.shopee.vn/x", affiliate: true, has_link: true },
  ...over,
});

const queue = (over: Partial<QueueData> = {}): QueueData => ({
  paused: false,
  posts_per_day: 2,
  min_gap_hours: 3,
  hard_cap: 3,
  today: { used: 0, limit: 2 },
  facebook: { connected: false, name: "", status: null },
  timezone: "Asia/Ho_Chi_Minh",
  suggested_slots: ["2099-01-01T13:00:00+00:00", "2099-01-02T04:30:00+00:00"],
  review: [item(1, "pending_review")],
  ready: [item(2, "approved")],
  scheduled: [item(3, "scheduled", { scheduled_at: "2099-01-03T13:00:00Z", publish_error: "Chưa kết nối Fanpage: video sẽ đăng khi bạn kết nối ở Cài đặt." })],
  published: [item(4, "published", { published_at: "2026-12-20T13:00:00Z", fb_post_url: "https://www.facebook.com/reel/fb_1" })],
  failed: [],
  ...over,
});

const view = () =>
  render(
    <ToastProvider>
      <QueueView />
    </ToastProvider>,
  );

describe("QueueView", () => {
  it("báo chưa kết nối Fanpage và hiện đủ các mục", async () => {
    routeFetch({ "GET /api/queue": queue() });
    view();
    expect(await screen.findByText(/Chưa kết nối Fanpage\./)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /1\. Chờ duyệt/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /2\. Đã duyệt, chờ lên lịch/ })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: /3\. Đã lên lịch/ })).toBeInTheDocument();
    expect(screen.getByText(/video sẽ đăng khi bạn kết nối/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Xem trên Facebook/ })).toHaveAttribute("href", "https://www.facebook.com/reel/fb_1");
    expect(screen.getAllByText("👉 Link sản phẩm: https://s.shopee.vn/x").length).toBeGreaterThan(0);
  });

  it("duyệt, rồi lên lịch theo khung giờ gợi ý (gửi giờ +07:00)", async () => {
    let approved = false;
    const f = routeFetch({
      "GET /api/queue": () => (approved ? queue({ review: [] }) : queue()),
      "POST /api/videos/1/approve": () => ((approved = true), item(1, "approved")),
      "POST /api/videos/2/schedule": item(2, "scheduled"),
    });
    view();
    await userEvent.click(await screen.findByRole("button", { name: "Duyệt" }));
    await vi.waitFor(() => expect(screen.queryByRole("button", { name: "Duyệt" })).not.toBeInTheDocument());
    const ready = within(screen.getByRole("region", { name: /2\. Đã duyệt/ }));
    await userEvent.click(ready.getByRole("button", { name: /11:30/ }));
    expect(ready.getByLabelText("Giờ đăng (giờ VN)")).toHaveValue("2099-01-02T11:30");
    await userEvent.click(ready.getByRole("button", { name: "Lên lịch" }));
    await vi.waitFor(() => expect(f.mock.calls.some(([u]) => String(u) === "/api/videos/2/schedule")).toBe(true));
    const call = f.mock.calls.find(([u]) => String(u) === "/api/videos/2/schedule")!;
    expect(JSON.parse(String(call[1]?.body))).toEqual({ scheduled_at: "2099-01-02T11:30:00+07:00" });
  });

  it("từ chối cần lý do; sửa caption gửi PATCH", async () => {
    const f = routeFetch({
      "GET /api/queue": queue(),
      "POST /api/videos/1/reject": item(1, "rejected"),
      "PATCH /api/videos/2/post": item(2, "approved"),
    });
    view();
    const review = within(await screen.findByRole("region", { name: /1\. Chờ duyệt/ }));
    await userEvent.click(review.getByRole("button", { name: "Từ chối…" }));
    await userEvent.type(review.getByLabelText("Lý do từ chối"), "Sai giá");
    await userEvent.click(review.getByRole("button", { name: "Từ chối" }));
    await vi.waitFor(() => expect(f.mock.calls.some(([u]) => String(u) === "/api/videos/1/reject")).toBe(true));
    expect(JSON.parse(String(f.mock.calls.find(([u]) => String(u) === "/api/videos/1/reject")![1]?.body))).toEqual({ note: "Sai giá" });

    const ready = within(screen.getByRole("region", { name: /2\. Đã duyệt/ }));
    await userEvent.click(ready.getByRole("button", { name: "Sửa caption" }));
    const box = ready.getByLabelText("Caption Video 2");
    await userEvent.clear(box);
    await userEvent.type(box, "Caption mới");
    await userEvent.click(ready.getByRole("button", { name: "Lưu caption" }));
    await vi.waitFor(() => expect(f.mock.calls.some(([u, i]) => String(u) === "/api/videos/2/post" && i?.method === "PATCH")).toBe(true));
  });

  it("Đăng ngay phải xác nhận; tạm dừng gửi paused", async () => {
    const f = routeFetch({
      "GET /api/queue": queue({ facebook: { connected: true, name: "Vẹt Biết hết", status: "ok" } }),
      "POST /api/videos/2/publish-now": item(2, "published"),
      "PUT /api/queue/settings": { paused: true, posts_per_day: 2, min_gap_hours: 3 },
    });
    view();
    const ready = within(await screen.findByRole("region", { name: /2\. Đã duyệt/ }));
    expect(screen.queryByText(/Chưa kết nối Fanpage\./)).not.toBeInTheDocument();
    await userEvent.click(ready.getByRole("button", { name: /Đăng ngay/ }));
    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toHaveTextContent("Vẹt Biết hết");
    expect(dialog).toHaveTextContent("bình luận đầu tiên có link tiếp thị");
    expect(f.mock.calls.some(([u]) => String(u).includes("publish-now"))).toBe(false);
    await userEvent.click(within(dialog).getByRole("button", { name: "Huỷ" }));
    expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument();
    await userEvent.click(ready.getByRole("button", { name: /Đăng ngay/ }));
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Đăng ngay" }));
    await vi.waitFor(() => expect(f.mock.calls.some(([u]) => String(u).includes("publish-now"))).toBe(true));

    await userEvent.click(screen.getByRole("button", { name: /Tạm dừng/ }));
    await vi.waitFor(() => expect(f.mock.calls.some(([u]) => String(u) === "/api/queue/settings")).toBe(true));
    expect(JSON.parse(String(f.mock.calls.find(([u]) => String(u) === "/api/queue/settings")![1]?.body))).toEqual({ paused: true });
  });
});

describe("QueueCalendar", () => {
  it("đặt Reel vào đúng ngày giờ VN và đếm theo giới hạn", () => {
    const q = queue({
      scheduled: [item(3, "scheduled", { scheduled_at: "2026-12-24T04:30:00Z" }), item(5, "scheduled", { scheduled_at: "2026-12-24T13:00:00Z" })],
      published: [item(4, "published", { published_at: "2026-12-23T17:30:00Z" })], // 00:30 ngày 24 giờ VN
    });
    render(<QueueCalendar q={q} now={NOW} />);
    expect(screen.getByText("Tháng 12/2026")).toBeInTheDocument();
    const cell = screen.getAllByRole("gridcell").find((c) => c.textContent?.startsWith("24"))!;
    expect(cell).toHaveTextContent("3/2");
    expect(cell).toHaveTextContent("00:30 Video 4");
    expect(cell).toHaveTextContent("11:30 Video 3");
    expect(cell).toHaveTextContent("20:00 Video 5");
  });
});
