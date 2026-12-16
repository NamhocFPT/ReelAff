"use client";

import { Clapperboard } from "lucide-react";

import { Card, PageHeader } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/Feedback";
import { LoadError, PageSkeleton } from "@/components/ui/PageState";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import type { Video } from "@/lib/types";
import { useApi } from "@/lib/useApi";

export default function VideosPage() {
  const { data, error, loading, reload } = useApi(api.videos);
  return (
    <>
      <PageHeader title="Video" description="Reels 9:16 dựng bằng Remotion (template ReviewNhanh)" />
      {error ? (
        <LoadError error={error} onRetry={reload} />
      ) : loading || !data ? (
        <PageSkeleton cards={1} />
      ) : (
        <Card className="animate-fade-up">
          {data.length === 0 ? (
            <EmptyState icon={Clapperboard} title="Chưa có video nào" description="Video được dựng từ ý tưởng của sản phẩm đã lưu." />
          ) : (
            <DataTable<Video>
              rows={data}
              rowKey={(v) => v.id}
              columns={[
                { key: "title", header: "Tiêu đề", render: (v) => <span className="font-medium">{v.title}</span> },
                { key: "product", header: "Sản phẩm", render: (v) => v.product_name },
                { key: "voice", header: "Giọng", render: (v) => v.voice ?? "—" },
                { key: "created", header: "Tạo lúc", render: (v) => formatDateTime(v.created_at) },
                { key: "status", header: "Trạng thái", render: (v) => <StatusBadge status={v.status} /> },
              ]}
            />
          )}
        </Card>
      )}
    </>
  );
}
