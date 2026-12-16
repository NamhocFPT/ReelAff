import { Download, Filter } from "lucide-react";

import { ChannelPie, SalesLineChart, WeeklyBarChart } from "@/components/charts/Charts";
import { Calendar } from "@/components/ui/Calendar";
import { Button, Card, Select } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/DataTable";
import { KpiCard } from "@/components/ui/KpiCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatNumber, formatVnd } from "@/lib/format";
import type { DashboardData, PostRow } from "@/lib/types";

// Ngày đang xem của dữ liệu mẫu; khi nối backend sẽ lấy theo ngày hiện tại.
const VIEW = { year: 2026, month: 11, today: 16 };

export function DashboardView({ data }: { data: DashboardData }) {
  return (
    <div className="grid grid-cols-1 gap-6 2xl:grid-cols-[1fr_340px]">
      <div className="min-w-0 space-y-6">
        <h2 className="text-3xl font-semibold">Xin chào, {data.greetingName} 👋</h2>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {data.kpis.map((k) => (
            <KpiCard key={k.label} kpi={k} />
          ))}
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_340px]">
          <Card
            title="Doanh số & lượt xem"
            action={
              <>
                <Select label="Chọn năm" options={["2026", "2025"]} />
                <Button variant="primary">
                  <Download size={16} /> Tải xuống
                </Button>
              </>
            }
          >
            <SalesLineChart data={data.monthly} />
          </Card>
          <Card title="Lịch đăng">
            <Calendar {...VIEW} marked={data.scheduledDays} />
          </Card>
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[340px_1fr]">
          <Card title="Reel theo ngày" subtitle="Tối đa 2–3 Reels/ngày">
            <WeeklyBarChart data={data.weekly} />
          </Card>
          <Card
            title="Chi tiết bài đăng"
            action={
              <>
                <Button>
                  <Filter size={16} /> Lọc
                </Button>
                <Button variant="primary">
                  <Download size={16} /> Tải xuống
                </Button>
              </>
            }
          >
            <DataTable<PostRow>
              rows={data.posts}
              rowKey={(r) => r.id}
              columns={[
                { key: "id", header: "Mã", render: (r) => <span className="text-muted">{r.id}</span> },
                { key: "product", header: "Sản phẩm", render: (r) => r.product },
                { key: "date", header: "Ngày", render: (r) => r.date },
                {
                  key: "com",
                  header: "Hoa hồng",
                  align: "right",
                  render: (r) => (r.commission ? formatVnd(r.commission) : "—"),
                },
                { key: "status", header: "Trạng thái", render: (r) => <StatusBadge status={r.status} /> },
              ]}
            />
          </Card>
        </div>
      </div>

      <aside aria-label="Thống kê nhanh" className="space-y-6 rounded-[24px] bg-surface p-6">
        <div>
          <h2 className="text-lg font-semibold">Nguồn click</h2>
          <ChannelPie data={data.channels} />
          <ul className="space-y-2 text-sm">
            {data.channels.map((c) => (
              <li key={c.name} className="flex justify-between">
                <span className="text-muted">{c.name}</span>
                <span className="font-medium">{c.value}%</span>
              </li>
            ))}
          </ul>
        </div>

        <Select label="Khoảng thời gian" options={["7 ngày qua", "30 ngày qua", "Tháng này"]} />

        <ul className="space-y-4" aria-label="Chỉ số">
          {data.stats.map((s) => (
            <li key={s.label} className="flex items-center justify-between rounded-2xl bg-surface-2 px-4 py-3">
              <span className="text-sm text-muted">{s.label}</span>
              <span className="text-lg font-semibold">{s.value}</span>
            </li>
          ))}
        </ul>

        <div className="space-y-4">
          {data.progress.map((p) => {
            const pct = Math.min(100, Math.round((p.value / p.target) * 100));
            return (
              <div key={p.label}>
                <div className="mb-2 flex justify-between text-sm">
                  <span>{p.label}</span>
                  <span className="text-muted">
                    {formatNumber(p.value)} / {formatNumber(p.target)}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label={p.label}
                  aria-valuenow={pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-2 rounded-full bg-surface-2"
                >
                  <div className="h-2 rounded-full bg-primary" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </aside>
    </div>
  );
}
