"use client";

import { Clapperboard, Plus } from "lucide-react";
import Link from "next/link";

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
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader title="Video" description="Reels dựng bằng Remotion (template ReviewNhanh), chia theo từng cảnh" />
        <Link href="/videos/new" className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-accent hover:brightness-95">
          <Plus size={16} /> Tạo video
        </Link>
      </div>
      {error ? (
        <LoadError error={error} onRetry={reload} />
      ) : loading || !data ? (
        <PageSkeleton cards={1} />
      ) : (
        <Card className="animate-fade-up">
          {data.length === 0 ? (
            <EmptyState icon={Clapperboard} title="Chưa có video nào" description="Bấm “Tạo video”, viết kịch bản cho một sản phẩm đã lưu, hệ thống sẽ tự chia cảnh." />
          ) : (
            <DataTable<Video>
              rows={data}
              rowKey={(v) => v.id}
              columns={[
                { key: "title", header: "Tiêu đề", render: (v) => (
                    <Link href={`/videos/${v.id}`} className="font-medium hover:text-primary hover:underline">
                      {v.title}
                    </Link>
                  ),
                },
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
