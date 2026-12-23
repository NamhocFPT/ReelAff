import { render, screen } from "@testing-library/react";

import { GuideView } from "./GuideView";

describe("GuideView", () => {
  it("có cài đặt ban đầu, đủ 8 bước với Bạn làm / Tự động, và luật đăng", () => {
    render(<GuideView />);
    for (let i = 1; i <= 8; i++) expect(screen.getByRole("heading", { name: new RegExp(`^Bước ${i}\\.`) })).toBeInTheDocument();
    expect(screen.getAllByText("Bạn làm").length).toBeGreaterThanOrEqual(8);
    expect(screen.getByRole("link", { name: /Kết nối Fanpage/ })).toHaveAttribute("href", "/settings?tab=connections#facebook");
    expect(screen.getByText(/Link tiếp thị chỉ nằm ở bình luận đầu tiên/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Hiện lại danh sách/ })).toBeInTheDocument();
  });
});
