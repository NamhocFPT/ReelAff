import { render, screen } from "@testing-library/react";
import { vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/review" }));

import { Sidebar } from "./Sidebar";

describe("Sidebar", () => {
  it("có đủ 8 mục menu tiếng Việt và đánh dấu trang đang mở", () => {
    render(<Sidebar />);
    for (const label of [
      "Tổng quan",
      "Sản phẩm",
      "Ý tưởng",
      "Video",
      "Thư viện cảnh",
      "Hàng chờ duyệt",
      "Lịch đăng",
      "Báo cáo",
      "Cài đặt",
    ]) {
      expect(screen.getByRole("link", { name: label })).toBeInTheDocument();
    }
    expect(screen.getByRole("link", { name: "Hàng chờ duyệt" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Tổng quan" })).not.toHaveAttribute("aria-current");
  });
});
