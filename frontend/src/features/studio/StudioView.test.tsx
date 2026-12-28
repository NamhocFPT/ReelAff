import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import type { StudioBoard, StudioCard } from "@/lib/types";
import { routeFetch } from "@/test/fixtures";

import { StudioView } from "./StudioView";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
afterEach(() => vi.unstubAllGlobals());

const card = (id: number, status: string, column: string, extra: Partial<StudioCard> = {}): StudioCard => ({
  key: `video-${id}`,
  kind: "video",
  id,
  video_id: id,
  title: `Video ${id}`,
  status,
  sub: "",
  thumb_url: null,
  render_url: `/api/videos/${id}/media/final.mp4`,
  progress: null,
  at: null,
  note: "",
  column,
  post: { caption: `Caption ${id}`, first_comment: "", affiliate: false, has_link: false },
  ...extra,
});

const boardOf = (review: StudioCard[], scheduled: StudioCard[] = []): StudioBoard => ({
  columns: [
    { key: "ideas", title: "Ý tưởng", hint: "", items: [], count: 0 },
    { key: "writing", title: "Đang viết", hint: "", items: [], count: 0 },
    { key: "rendering", title: "Đang dựng", hint: "", items: [], count: 0 },
    { key: "review", title: "Chờ duyệt", hint: "", items: review, count: review.length },
    { key: "scheduled", title: "Đã lên lịch", hint: "", items: scheduled, count: scheduled.length },
    { key: "published", title: "Đã đăng", hint: "", items: [], count: 0 },
  ],
  failed: [],
  posts_per_day: 2,
  paused: false,
});

const view = () =>
  render(
    <ToastProvider>
      <StudioView />
    </ToastProvider>,
  );

it("chọn cả cột Chờ duyệt rồi Duyệt & xếp lịch một lần", async () => {
  const two = [card(1, "pending_review", "review"), card(2, "pending_review", "review")];
  const after = boardOf([], [card(1, "scheduled", "scheduled"), card(2, "scheduled", "scheduled")]);
  const f = routeFetch({ "GET /api/studio": boardOf(two), "POST /api/studio/bulk": { done: [1, 2], scheduled: [1, 2], failed: [], board: after } });
  view();
  const review = await screen.findByRole("region", { name: /Chờ duyệt \(2\)/ });
  await userEvent.click(within(review).getByLabelText(/Chọn tất cả cột Chờ duyệt/));
  const bar = screen.getByRole("toolbar", { name: /video đã chọn/ });
  expect(bar).toHaveTextContent("Đã chọn 2");
  await userEvent.click(within(bar).getByRole("button", { name: /Duyệt & xếp lịch/ }));
  await waitFor(() => expect(screen.getByRole("region", { name: /Đã lên lịch \(2\)/ })).toBeInTheDocument());
  const body = JSON.parse(String(f.mock.calls.find(([u, i]) => String(u).endsWith("/api/studio/bulk") && i?.method === "POST")?.[1]?.body));
  expect(body).toMatchObject({ action: "approve_schedule", ids: [1, 2] });
  expect(screen.queryByRole("toolbar")).toBeNull();
});

it("duyệt nhanh bằng phím: S duyệt & xếp lịch, R bắt ghi lý do, E mở trình chỉnh sửa", async () => {
  const two = [card(1, "pending_review", "review"), card(2, "pending_review", "review")];
  let n = 0;
  const f = routeFetch({
    "GET /api/studio": boardOf(two),
    "POST /api/studio/bulk": () => {
      n += 1;
      return { done: [n], scheduled: [n], failed: [], board: boardOf(two.slice(n)) };
    },
  });
  view();
  await userEvent.click(await screen.findByRole("button", { name: /Duyệt nhanh \(2\)/ }));
  const dlg = screen.getByRole("dialog", { name: "Duyệt nhanh" });
  expect(dlg).toHaveTextContent("Caption 1");
  await userEvent.keyboard("s");
  await waitFor(() => expect(dlg).toHaveTextContent("Caption 2"));
  await userEvent.keyboard("r");
  const reason = screen.getByLabelText("Lý do trả lại");
  await userEvent.type(reason, "Câu mở yếu{Enter}");
  await waitFor(() => expect(dlg).toHaveTextContent("Hết video chờ duyệt"));
  const bodies = f.mock.calls.filter(([u, i]) => String(u).endsWith("/api/studio/bulk") && i?.method === "POST").map(([, i]) => JSON.parse(String(i?.body)));
  expect(bodies).toEqual([
    { action: "approve_schedule", ids: [1] },
    { action: "reject", ids: [2], note: "Câu mở yếu" },
  ]);
});

it("phím E mở trình chỉnh sửa của video đang xem", async () => {
  routeFetch({ "GET /api/studio": boardOf([card(5, "pending_review", "review")]) });
  view();
  await userEvent.click(await screen.findByRole("button", { name: /Duyệt nhanh \(1\)/ }));
  await userEvent.keyboard("e");
  expect(push).toHaveBeenCalledWith("/videos/5/edit");
});
