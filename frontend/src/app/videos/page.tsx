import { Card, PageHeader } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { api } from "@/lib/api";
import { formatNumber } from "@/lib/format";
import type { Video } from "@/lib/types";

export default async function VideosPage() {
  const videos = await api.videos();
  return (
    <>
      <PageHeader title="Video" description="Reels 9:16 dựng bằng Remotion (template ReviewNhanh)" />
      <Card>
        <DataTable<Video>
          rows={videos}
          rowKey={(v) => v.id}
          columns={[
            { key: "title", header: "Tiêu đề", render: (v) => v.title },
            { key: "product", header: "Sản phẩm", render: (v) => v.productName },
            { key: "voice", header: "Giọng", render: (v) => v.voice },
            { key: "dur", header: "Thời lượng", align: "right", render: (v) => `${v.durationSec}s` },
            { key: "views", header: "Lượt xem", align: "right", render: (v) => (v.views ? formatNumber(v.views) : "—") },
            { key: "status", header: "Trạng thái", render: (v) => <StatusBadge status={v.status} /> },
          ]}
        />
      </Card>
    </>
  );
}
