import Link from "next/link";

import { ClicksOrdersChart, CommissionChart } from "@/components/charts/Charts";
import { Card, PageHeader } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/DataTable";
import { KpiCard } from "@/components/ui/KpiCard";
import { formatNumber, formatVnd } from "@/lib/format";
import type { DashboardData, SubIdRow } from "@/lib/types";

export function DashboardView({ data }: { data: DashboardData }) {
  return (
    <div className="space-y-6">
      <PageHeader title="Tổng quan" description="Hiệu quả Reels affiliate 7 ngày gần nhất" />

      <Card
        title="Chỉ số chính"
        subtitle="Tổng hợp từ báo cáo Sub ID"
        action={
          <Link href="/review" className="rounded-lg bg-primary px-4 py-2 text-sm text-white">
            {data.pendingReview} video chờ duyệt
          </Link>
        }
      >
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
          {data.kpis.map((k) => (
            <KpiCard key={k.label} kpi={k} />
          ))}
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        <Card title="Click & đơn hàng">
          <ClicksOrdersChart data={data.daily} />
        </Card>
        <Card title="Hoa hồng theo ngày">
          <CommissionChart data={data.daily} />
        </Card>
      </div>

      <Card title="Top Sub ID" subtitle="Mỗi Reel một Sub ID để đo chính xác">
        <DataTable<SubIdRow>
          rows={data.topSubIds}
          rowKey={(r) => r.subId}
          columns={[
            { key: "sub", header: "Sub ID", render: (r) => <code>{r.subId}</code> },
            { key: "video", header: "Video", render: (r) => r.videoTitle },
            { key: "clicks", header: "Click", align: "right", render: (r) => formatNumber(r.clicks) },
            { key: "orders", header: "Đơn", align: "right", render: (r) => formatNumber(r.orders) },
            { key: "com", header: "Hoa hồng", align: "right", render: (r) => formatVnd(r.commission) },
          ]}
        />
      </Card>
    </div>
  );
}
