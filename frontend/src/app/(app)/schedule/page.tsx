"use client";

import { CalendarClock } from "lucide-react";

import { Calendar } from "@/components/ui/Calendar";
import { Card, PageHeader } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/Feedback";
import { LoadError, PageSkeleton } from "@/components/ui/PageState";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import type { Video } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const dayKey = (iso: string) => {
  const d = new Date(iso.endsWith("Z") || iso.includes("+") ? iso : `${iso}Z`);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

export default function SchedulePage() {
  const { data, error, loading, reload } = useApi(api.videos);
  const now = new Date();
  const rows = (data ?? []).filter((v) => v.status === "scheduled" || v.status === "published");
  const marked = rows.flatMap((v) => [v.scheduled_at, v.published_at]).filter(Boolean).map((t) => dayKey(t!));

  return (
    <>
      <PageHeader title="Lịch đăng" description="Tối đa 2–3 Reels/ngày. Link affiliate được đăng ở bình luận đầu tiên." />
      {error ? (
        <LoadError error={error} onRetry={reload} />
      ) : loading || !data ? (
        <PageSkeleton />
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[360px_1fr]">
          <Card title="Tháng này" className="animate-fade-up">
            <Calendar year={now.getFullYear()} month={now.getMonth()} today={now.getDate()} marked={marked} />
          </Card>
          <Card title="Reels đã lên lịch / đã đăng" className="animate-fade-up">
            {rows.length === 0 ? (
              <EmptyState
                icon={CalendarClock}
                title="Chưa có Reel nào được lên lịch"
                description="Video phải được duyệt ở Hàng chờ duyệt trước khi lên lịch."
                action={{ href: "/review", label: "Mở Hàng chờ duyệt" }}
              />
            ) : (
              <DataTable<Video>
                rows={rows}
                rowKey={(v) => v.id}
                columns={[
                  { key: "time", header: "Thời gian", render: (v) => formatDateTime(v.scheduled_at ?? v.published_at) },
                  { key: "title", header: "Video", render: (v) => v.title },
                  { key: "status", header: "Trạng thái", render: (v) => <StatusBadge status={v.status} /> },
                ]}
              />
            )}
          </Card>
        </div>
      )}
    </>
  );
}
