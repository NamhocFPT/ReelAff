import { render, screen } from "@testing-library/react";
import { vi } from "vitest";

vi.mock("next/navigation", () => ({ usePathname: () => "/schedule" }));

import { Topbar } from "./Topbar";

describe("Topbar", () => {
  it("hiện ô tìm kiếm dạng pill và tiêu đề trang ở giữa", () => {
    render(<Topbar />);
    expect(screen.getByPlaceholderText("Tìm kiếm...")).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Lịch đăng" })).toBeInTheDocument();
  });
});
