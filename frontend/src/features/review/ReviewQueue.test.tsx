import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

import { sampleVideos } from "@/lib/sample-data";

import { ReviewQueue } from "./ReviewQueue";

describe("ReviewQueue", () => {
  it("chỉ hiện video chờ duyệt", () => {
    render(<ReviewQueue initial={sampleVideos} />);
    expect(screen.getAllByRole("button", { name: "Duyệt" })).toHaveLength(2);
    expect(screen.queryByText("Bàn phím bẩn hơn bồn cầu?")).not.toBeInTheDocument();
  });

  it("duyệt xong thì video rời khỏi hàng chờ", async () => {
    render(<ReviewQueue initial={sampleVideos} />);
    await userEvent.click(screen.getAllByRole("button", { name: "Duyệt" })[0]);
    expect(screen.getAllByRole("button", { name: "Duyệt" })).toHaveLength(1);
    await userEvent.click(screen.getByRole("button", { name: "Từ chối" }));
    expect(screen.getByText(/Không còn video nào chờ duyệt/)).toBeInTheDocument();
  });
});
