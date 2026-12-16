"use client";

import { Lightbulb } from "lucide-react";

import { Card, PageHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/Feedback";
import { LoadError, PageSkeleton } from "@/components/ui/PageState";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import { useApi } from "@/lib/useApi";

export default function IdeasPage() {
  const { data, error, loading, reload } = useApi(api.ideas);
  return (
    <>
      <PageHeader title="Ý tưởng" description="Hook và góc tiếp cận do Claude gợi ý cho từng sản phẩm" />
      {error ? (
        <LoadError error={error} onRetry={reload} />
      ) : loading || !data ? (
        <PageSkeleton />
      ) : data.length === 0 ? (
        <Card>
          <EmptyState
            icon={Lightbulb}
            title="Chưa có ý tưởng nào"
            description="Ý tưởng được tạo cho các sản phẩm đã lưu. Hãy lưu sản phẩm trước."
            action={{ href: "/products", label: "Chọn sản phẩm" }}
          />
        </Card>
      ) : (
        <div className="stagger grid grid-cols-1 gap-6 xl:grid-cols-2">
          {data.map((i, idx) => (
            <Card
              key={i.id}
              title={i.hook}
              subtitle={`${i.product_name} · ${i.angle} · ${formatDateTime(i.created_at)}`}
              className="lift"
            >
              <ol className="list-decimal space-y-1 pl-5 text-sm text-muted" style={{ "--i": idx } as React.CSSProperties}>
                {i.lines.map((l, n) => (
                  <li key={n}>{l}</li>
                ))}
              </ol>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
