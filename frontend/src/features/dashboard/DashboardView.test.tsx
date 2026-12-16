import { render, screen, within } from "@testing-library/react";

import { sampleDashboard } from "@/lib/sample-data";

import { DashboardView } from "./DashboardView";

describe("DashboardView (bố cục Figma)", () => {
  it("có lời chào và 3 thẻ KPI kèm link Xem danh sách", () => {
    render(<DashboardView data={sampleDashboard} />);
    expect(screen.getByRole("heading", { name: /Xin chào, Fanpage Review Nhanh/ })).toBeInTheDocument();
    const cards = screen.getAllByTestId("kpi-card");
    expect(cards).toHaveLength(3);
    expect(within(cards[1]).getByText("Reel chờ duyệt")).toBeInTheDocument();
    expect(within(cards[1]).getByRole("link", { name: "Xem danh sách" })).toHaveAttribute("href", "/review");
  });

  it("có các card biểu đồ, lịch đăng và bảng chi tiết bài đăng", () => {
    render(<DashboardView data={sampleDashboard} />);
    for (const title of ["Doanh số & lượt xem", "Lịch đăng", "Reel theo ngày", "Chi tiết bài đăng"]) {
      expect(screen.getByRole("heading", { name: title })).toBeInTheDocument();
    }
    expect(screen.getAllByRole("button", { name: /Tải xuống/ })).toHaveLength(2);
    expect(screen.getByRole("button", { name: /Lọc/ })).toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getAllByRole("row")).toHaveLength(1 + sampleDashboard.posts.length);
    expect(within(table).getAllByText("Chờ duyệt")).toHaveLength(2);
  });

  it("có cột phải: nguồn click, chỉ số, 2 thanh tiến độ", () => {
    render(<DashboardView data={sampleDashboard} />);
    const panel = screen.getByRole("complementary", { name: "Thống kê nhanh" });
    expect(within(panel).getByText("Facebook Reels")).toBeInTheDocument();
    expect(within(panel).getByText("Tổng click")).toBeInTheDocument();
    const bars = within(panel).getAllByRole("progressbar");
    expect(bars).toHaveLength(2);
    expect(bars[0]).toHaveAttribute("aria-valuenow", "68");
  });
});
