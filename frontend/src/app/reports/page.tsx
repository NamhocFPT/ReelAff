import { CommissionChart } from "@/components/charts/Charts";
import { Card, PageHeader } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/DataTable";
import { api } from "@/lib/api";
import { formatNumber, formatVnd } from "@/lib/format";
import type { SubIdRow } from "@/lib/types";

export default async function ReportsPage() {
  const [rows, dash] = await Promise.all([api.subIdReport(), api.dashboard()]);
  return (
    <div className="space-y-6">
      <PageHeader title="Báo cáo" description="Chuyển đổi theo Sub ID (Shopee Affiliate Open API)" />
      <Card title="Hoa hồng theo ngày">
        <CommissionChart data={dash.daily} />
      </Card>
      <Card title="Theo Sub ID">
        <DataTable<SubIdRow>
          rows={rows}
          rowKey={(r) => r.subId}
          columns={[
            { key: "sub", header: "Sub ID", render: (r) => <code>{r.subId}</code> },
            { key: "video", header: "Video", render: (r) => r.videoTitle },
            { key: "clicks", header: "Click", align: "right", render: (r) => formatNumber(r.clicks) },
            { key: "orders", header: "Đơn", align: "right", render: (r) => formatNumber(r.orders) },
            {
              key: "cr",
              header: "Tỉ lệ chuyển đổi",
              align: "right",
              render: (r) => `${((r.orders / Math.max(r.clicks, 1)) * 100).toFixed(1)}%`,
            },
            { key: "com", header: "Hoa hồng", align: "right", render: (r) => formatVnd(r.commission) },
          ]}
        />
      </Card>
    </div>
  );
}
