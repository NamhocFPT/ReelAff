import { Card, PageHeader } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/DataTable";
import { api } from "@/lib/api";
import type { Idea } from "@/lib/types";

export default async function IdeasPage() {
  const ideas = await api.ideas();
  return (
    <>
      <PageHeader title="Ý tưởng" description="Hook và góc tiếp cận do Claude gợi ý cho từng sản phẩm" />
      <Card>
        <DataTable<Idea>
          rows={ideas}
          rowKey={(i) => i.id}
          columns={[
            { key: "hook", header: "Hook", render: (i) => <span className="font-medium">{i.hook}</span> },
            { key: "product", header: "Sản phẩm", render: (i) => i.productName },
            { key: "angle", header: "Góc", render: (i) => i.angle },
            { key: "date", header: "Ngày tạo", render: (i) => i.createdAt },
          ]}
        />
      </Card>
    </>
  );
}
