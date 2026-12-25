import { render, screen, within } from "@testing-library/react";
import { vi } from "vitest";

import { emptyDashboard, video } from "@/test/fixtures";

vi.mock("@/components/charts/LazyCharts", () => ({
  SalesLineChart: () => <div data-testid="chart-monthly" />,
  WeeklyBarChart: () => <div data-testid="chart-weekly" />,
  StatusPie: () => <div data-testid="chart-pie" />,
  OutputChart: () => <div data-testid="chart-output" />,
}));

vi.mock("@/features/home/QuickStart", () => ({ QuickStart: () => <div data-testid="quick-start" /> }));

import { DashboardView } from "./DashboardView";

const NOW = new Date(2026, 11, 16);

describe("DashboardView", () => {
  it("tài khoản mới: lời chào, 4 KPI = 0, nhắc kết nối và trạng thái trống (không bịa số)", () => {
    render(<DashboardView data={emptyDashboard} now={NOW} />);
    expect(screen.getByRole("heading", { name: /Xin chào, An/ })).toBeInTheDocument();
    expect(screen.getAllByTestId("kpi-card")).toHaveLength(4);
    expect(screen.queryByTitle("So với 30 ngày trước")).not.toBeInTheDocument();
    expect(screen.getByText("Chưa có video nào trong 14 ngày qua")).toBeInTheDocument();
    expect(screen.getByText("Chưa có sản phẩm nào có video")).toBeInTheDocument();
    expect(screen.getByText(/Chưa có video nào được xếp lịch/)).toBeInTheDocument();
    expect(screen.getByText("Chưa kết nối đủ tài khoản")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Kết nối trong Cài đặt" })).toHaveAttribute("href", "/settings?tab=connections");
    expect(screen.getByText("Chưa có đơn hàng")).toBeInTheDocument();
    expect(screen.getByText("Tuần này chưa đăng Reel nào")).toBeInTheDocument();
    expect(screen.getByText(/Chưa có video nào. Lưu sản phẩm/)).toBeInTheDocument();
    expect(screen.queryByTestId("chart-monthly")).not.toBeInTheDocument();
  });

  it("có dữ liệu: hiện biểu đồ, bảng bài đăng, trạng thái đơn và tiến độ", () => {
    const v = video(7, "pending_review", "Bình giữ nhiệt có đáng tiền?");
    render(
      <DashboardView
        now={NOW}
        data={{
          ...emptyDashboard,
          connections: { facebook: true, shopee: true },
          monthly: emptyDashboard.monthly.map((m, i) => ({ ...m, commission: i * 1000, orders: i })),
          weekly: emptyDashboard.weekly.map((w, i) => ({ ...w, reels: i % 2 })),
          posts: [{ id: v.id, title: v.title, product: "Bình", date: "16/12/2026", commission: 15900, status: v.status }],
          order_status: [{ status: "COMPLETED", count: 3 }],
          progress: [{ label: "Reels đăng hôm nay", value: 1, target: 2 }],
        }}
      />,
    );
    expect(screen.queryByText("Chưa kết nối đủ tài khoản")).not.toBeInTheDocument();
    expect(screen.getByTestId("chart-monthly")).toBeInTheDocument();
    expect(screen.getByTestId("chart-weekly")).toBeInTheDocument();
    expect(screen.getByTestId("quick-start")).toBeInTheDocument();
    expect(screen.queryByTestId("chart-output")).not.toBeInTheDocument();
    const table = screen.getByRole("table");
    expect(within(table).getByRole("link", { name: "Bình giữ nhiệt có đáng tiền?" })).toHaveAttribute("href", `/videos/${v.id}`);
    expect(within(table).getByText("Chờ duyệt")).toBeInTheDocument();
    const panel = screen.getByRole("complementary", { name: "Thống kê nhanh" });
    expect(within(panel).getByText("Hoàn thành")).toBeInTheDocument();
    expect(within(panel).getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
  });

  it("sản lượng video, xu hướng KPI, sản phẩm nổi bật (ảnh thật) và lịch sắp đăng", () => {
    render(
      <DashboardView
        now={NOW}
        data={{
          ...emptyDashboard,
          kpis: emptyDashboard.kpis.map((k, i) => (i === 3 ? { ...k, value: 5, trend: 25 } : k)),
          output: emptyDashboard.output.map((o, i) => ({ ...o, created: i % 3 })),
          top_products: [{ id: 3, name: "Nồi chiên không dầu", price: 990000, image: "/api/products/3/images/a.jpg", videos: 2, commission: 32000 }],
          upcoming: [{ id: 9, title: "Review nồi chiên", product: "Nồi chiên không dầu", at: "20:00 · 26/12" }],
        }}
      />,
    );
    expect(screen.getByTestId("chart-output")).toBeInTheDocument();
    expect(screen.getByTitle("So với 30 ngày trước")).toHaveTextContent("+25%");
    const list = screen.getByRole("list", { name: "Sản phẩm nổi bật" });
    expect(within(list).getByText("Nồi chiên không dầu")).toBeInTheDocument();
    expect(list.querySelector("img")).toHaveAttribute("src", "/api/products/3/images/a.jpg");
    const soon = screen.getByRole("list", { name: "Sắp đăng" });
    expect(within(soon).getByRole("link", { name: "Review nồi chiên" })).toHaveAttribute("href", "/videos/9");
  });
});
