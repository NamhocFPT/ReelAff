import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

import { ToastProvider } from "@/components/ui/Toast";
import type { Video } from "@/lib/types";
import { routeFetch, video } from "@/test/fixtures";

import { applyFilter, EMPTY_FILTER, formatDuration, tabCounts } from "./filters";
import { VideoLibrary } from "./VideoLibrary";

afterEach(() => vi.unstubAllGlobals());

const v = (id: number, status: Video["status"], over: Partial<Video> = {}): Video => ({ ...video(id, status), kind: "product", ...over });

const LIST: Video[] = [
  v(1, "draft", { title: "Quạt mini cầm tay", created_at: "2026-12-20T03:00:00", pillar: "Mẹo" }),
  v(2, "pending_review", { title: "Bình giữ nhiệt", created_at: "2026-12-21T03:00:00" }),
  v(3, "scheduled", { title: "Ngủ trưa", kind: "free", product_id: null, product_name: "", topic: "Sức khoẻ", scheduled_at: "2026-12-24T13:00:00Z", created_at: "2026-12-22T03:00:00" }),
  v(4, "published", { title: "Đèn ngủ", published_at: "2026-12-19T13:00:00Z", created_at: "2026-12-18T03:00:00", render_url: "/m.mp4", download_url: "/d" }),
  v(5, "failed", { title: "Lỗi đăng", created_at: "2026-12-17T03:00:00" }),
  v(6, "draft", { title: "Cũ đã cất", archived: true, created_at: "2026-12-01T03:00:00" }),
];

describe("bộ lọc kho video", () => {
  it("đếm theo tab, lưu trữ tách riêng", () => {
    expect(tabCounts(LIST)).toEqual({ all: 5, draft: 1, rendering: 0, review: 1, scheduled: 1, published: 1, failed: 1, archived: 1 });
  });

  it("tìm không dấu, lọc loại / chủ đề / ngày, sắp xếp", () => {
    expect(applyFilter(LIST, { ...EMPTY_FILTER, q: "quat" }).map((x) => x.id)).toEqual([1]);
    expect(applyFilter(LIST, { ...EMPTY_FILTER, kind: "free" }).map((x) => x.id)).toEqual([3]);
    expect(applyFilter(LIST, { ...EMPTY_FILTER, pillar: "Mẹo" }).map((x) => x.id)).toEqual([1]);
    expect(applyFilter(LIST, { ...EMPTY_FILTER, from: "2026-12-20", to: "2026-12-21" }).map((x) => x.id)).toEqual([2, 1]);
    expect(applyFilter(LIST, { ...EMPTY_FILTER, sort: "oldest" }).map((x) => x.id)).toEqual([5, 4, 1, 2, 3]);
    expect(applyFilter(LIST, { ...EMPTY_FILTER, tab: "archived" }).map((x) => x.id)).toEqual([6]);
  });

  it("định dạng thời lượng", () => {
    expect(formatDuration(undefined)).toBe("–");
    expect(formatDuration(24.4)).toBe("24 giây");
    expect(formatDuration(75)).toBe("1:15");
  });
});

const view = (load = async () => LIST) =>
  render(
    <ToastProvider>
      <VideoLibrary load={load} />
    </ToastProvider>,
  );

describe("VideoLibrary", () => {
  it("chuyển tab theo trạng thái và tìm kiếm", async () => {
    view();
    expect(await screen.findAllByRole("listitem")).toHaveLength(5);
    await userEvent.click(screen.getByRole("tab", { name: /Đã lên lịch 1/ }));
    expect(screen.getAllByRole("listitem")).toHaveLength(1);
    expect(screen.getByText(/Đăng lúc/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("tab", { name: /Tất cả/ }));
    await userEvent.type(screen.getByRole("searchbox", { name: "Tìm video" }), "không có");
    expect(screen.getByText("Không có video khớp")).toBeInTheDocument();
  });

  it("xoá video đã đăng: báo rõ chỉ gỡ khỏi ReelAff, bài Facebook vẫn còn", async () => {
    const f = routeFetch({ "DELETE /api/videos/4": { __status: 204, body: null } });
    view();
    const published = within(await screen.findByTestId("video-4"));
    await userEvent.click(published.getByRole("button", { name: "Xoá Đèn ngủ" }));
    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toHaveTextContent("bài đăng trên Facebook vẫn còn");
    expect(f).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Xoá khỏi ReelAff" }));
    await vi.waitFor(() => expect(screen.queryByTestId("video-4")).not.toBeInTheDocument());
  });

  it("xoá video chưa đăng phải xác nhận", async () => {
    const f = routeFetch({ "DELETE /api/videos/1": { __status: 204, body: null } });
    view();
    await userEvent.click(await screen.findByRole("button", { name: "Xoá Quạt mini cầm tay" }));
    const dialog = screen.getByRole("alertdialog");
    expect(dialog).toHaveTextContent("không khôi phục được");
    expect(f).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole("button", { name: "Xoá hẳn" }));
    await vi.waitFor(() => expect(screen.queryByTestId("video-1")).not.toBeInTheDocument());
    expect(f.mock.calls[0][1]?.method).toBe("DELETE");
  });

  it("chọn nhiều rồi xoá, báo video nào không xoá được", async () => {
    routeFetch({
      "POST /api/videos/bulk-delete": { deleted: [1], failed: [{ id: 2, reason: "Video đang dựng. Đợi dựng xong (hoặc lỗi) rồi xoá." }] },
    });
    view();
    await userEvent.click(await screen.findByRole("button", { name: "Chọn nhiều" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Chọn Quạt mini cầm tay" }));
    await userEvent.click(screen.getByRole("checkbox", { name: "Chọn Bình giữ nhiệt" }));
    expect(screen.getByText("Đã chọn 2")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /Xoá 2 video/ }));
    await userEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Xoá 2 video" }));
    await vi.waitFor(() => expect(screen.queryByTestId("video-1")).not.toBeInTheDocument());
    expect(screen.getByTestId("video-2")).toBeInTheDocument();
    expect(await screen.findByText(/còn 1 video không xoá được/)).toBeInTheDocument();
    expect(screen.getByText("Đã chọn 1")).toBeInTheDocument();
  });

  it("nhân bản và lưu trữ", async () => {
    routeFetch({
      "POST /api/videos/2/duplicate": { ...LIST[1], id: 9, title: "Bình giữ nhiệt (bản mới)", status: "draft", parent_id: 2 },
      "POST /api/videos/2/archive": { ...LIST[1], archived: true },
    });
    view();
    await userEvent.click(await screen.findByRole("button", { name: "Tạo bản mới từ Bình giữ nhiệt" }));
    expect(await screen.findByText("Bình giữ nhiệt (bản mới)")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Lưu trữ Bình giữ nhiệt" }));
    await vi.waitFor(() => expect(screen.queryByTestId("video-2")).not.toBeInTheDocument());
    expect(screen.getByRole("tab", { name: /Lưu trữ 2/ })).toBeInTheDocument();
  });
});
