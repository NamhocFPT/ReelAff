import { render, screen } from "@testing-library/react";

import { sampleDashboard } from "@/lib/sample-data";

import { DashboardView } from "./DashboardView";

describe("DashboardView", () => {
  it("hiển thị tiêu đề, 4 KPI, bảng Sub ID và số video chờ duyệt", () => {
    render(<DashboardView data={sampleDashboard} />);

    expect(screen.getByRole("heading", { level: 1, name: "Tổng quan" })).toBeInTheDocument();
    expect(screen.getAllByTestId("kpi-card")).toHaveLength(4);
    expect(screen.getByText("Hoa hồng tháng này")).toBeInTheDocument();
    expect(screen.getByText("reel_001")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "2 video chờ duyệt" })).toHaveAttribute("href", "/review");
  });
});
