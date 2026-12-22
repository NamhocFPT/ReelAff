import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { video } from "@/test/fixtures";

import { VideoLibrary } from "./VideoLibrary";

describe("VideoLibrary", () => {
  it("xem và tải video đã dựng, video chưa dựng thì báo", async () => {
    const done = { ...video(1, "pending_review", "Review quạt"), render_url: "/api/videos/1/media/final-v1.mp4", download_url: "/api/videos/1/download" };
    render(<VideoLibrary load={async () => [done, video(2, "draft", "Nháp")]} />);
    expect(await screen.findByText("Chưa dựng")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Tải Review quạt" })).toHaveAttribute("href", "/api/videos/1/download");
    await userEvent.click(screen.getByRole("button", { name: "Xem Review quạt" }));
    expect(screen.getByLabelText("Video Review quạt")).toHaveAttribute("src", "/api/videos/1/media/final-v1.mp4");
    await userEvent.click(screen.getByRole("button", { name: "Đóng trình phát" }));
    expect(screen.queryByLabelText("Video Review quạt")).not.toBeInTheDocument();
  });
});
