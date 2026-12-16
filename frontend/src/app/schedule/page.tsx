import { Card, PageHeader } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/DataTable";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { api } from "@/lib/api";
import type { Video } from "@/lib/types";

export default async function SchedulePage() {
  const videos = (await api.videos()).filter((v) => v.status === "scheduled" || v.status === "published");
  return (
    <>
      <PageHeader
        title="Lịch đăng"
        description="Tối đa 2–3 Reels/ngày. Link affiliate được đăng ở bình luận đầu tiên."
      />
      <Card>
        <DataTable<Video>
          rows={videos}
          rowKey={(v) => v.id}
          columns={[
            { key: "time", header: "Thời gian", render: (v) => v.scheduledAt ?? v.publishedAt ?? "—" },
            { key: "title", header: "Video", render: (v) => v.title },
            { key: "status", header: "Trạng thái", render: (v) => <StatusBadge status={v.status} /> },
          ]}
        />
      </Card>
    </>
  );
}
