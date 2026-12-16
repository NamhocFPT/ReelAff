import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, vi } from "vitest";

import { mockFetch, video } from "@/test/fixtures";

import { ReviewQueue } from "./ReviewQueue";

afterEach(() => vi.unstubAllGlobals());

const VIDEOS = [video(1, "pending_review"), video(2, "pending_review"), video(3, "published", "Đã đăng rồi")];

describe("ReviewQueue", () => {
  it("chỉ hiện video chờ duyệt", async () => {
    render(<ReviewQueue load={async () => VIDEOS} />);
    expect(await screen.findAllByRole("button", { name: "Duyệt" })).toHaveLength(2);
    expect(screen.queryByText("Đã đăng rồi")).not.toBeInTheDocument();
  });

  it("duyệt / từ chối xong thì video rời khỏi hàng chờ", async () => {
    const f = mockFetch({ body: video(1, "approved") });
    render(<ReviewQueue load={async () => VIDEOS} />);
    await userEvent.click((await screen.findAllByRole("button", { name: "Duyệt" }))[0]);
    await vi.waitFor(() => expect(screen.getAllByRole("button", { name: "Duyệt" })).toHaveLength(1));
    expect(f).toHaveBeenCalledWith("/api/videos/1/approve", expect.objectContaining({ method: "POST" }));
    await userEvent.click(screen.getByRole("button", { name: "Từ chối" }));
    expect(await screen.findByText(/Không còn video nào chờ duyệt/)).toBeInTheDocument();
  });

  it("hàng chờ trống", async () => {
    render(<ReviewQueue load={async () => []} />);
    expect(await screen.findByText(/Không còn video nào chờ duyệt/)).toBeInTheDocument();
  });
});
