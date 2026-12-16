import { Card, PageHeader } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/DataTable";
import { api } from "@/lib/api";
import { formatNumber, formatPercent, formatVnd } from "@/lib/format";
import type { Product } from "@/lib/types";

export default async function ProductsPage() {
  const products = await api.products();
  return (
    <>
      <PageHeader
        title="Sản phẩm"
        description="Nguồn: Shopee Affiliate Open API (đang dùng dữ liệu mẫu tới khi được cấp quyền)"
      />
      <Card>
        <DataTable<Product>
          rows={products}
          rowKey={(p) => p.id}
          columns={[
            { key: "name", header: "Sản phẩm", render: (p) => p.name },
            { key: "price", header: "Giá", align: "right", render: (p) => formatVnd(p.price) },
            { key: "rate", header: "Hoa hồng", align: "right", render: (p) => formatPercent(p.commissionRate) },
            { key: "sold", header: "Bán 30 ngày", align: "right", render: (p) => formatNumber(p.sold30d) },
            { key: "sub", header: "Sub ID", render: (p) => <code>{p.subId}</code> },
          ]}
        />
      </Card>
    </>
  );
}
