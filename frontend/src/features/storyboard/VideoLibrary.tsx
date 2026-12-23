"use client";

import { Clapperboard, Download, Play, Plus, Sparkles, X } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Card } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/Feedback";
import { LoadError, PageSkeleton } from "@/components/ui/PageState";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { api } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import type { Video } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const pill = "inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-3 py-1.5 text-sm hover:brightness-125";

/** Danh sách video: trạng thái, xem và tải video cuối. */
export function VideoLibrary({ load = api.videos }: { load?: () => Promise<Video[]> }) {
  const { data, error, loading, reload } = useApi(load);
  const [playing, setPlaying] = useState<Video | null>(null);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-end gap-2">
        <Link href="/videos/free" className="inline-flex items-center gap-2 rounded-full bg-surface-2 px-4 py-2 text-sm font-semibold text-primary hover:brightness-125">
          <Sparkles size={16} /> Tạo video tự do
        </Link>
        <Link href="/videos/new" className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-accent hover:brightness-95">
          <Plus size={16} /> Tạo video sản phẩm
        </Link>
      </div>

      {playing?.render_url && (
        <Card className="animate-pop">
          <div className="flex flex-wrap items-start gap-4">
            <video
              key={playing.id}
              src={playing.render_url}
              controls
              autoPlay
              className="max-h-[70vh] w-full max-w-sm rounded-2xl bg-black"
              aria-label={`Video ${playing.title}`}
            />
            <div className="min-w-0 flex-1 space-y-2">
              <p className="font-semibold">{playing.title}</p>
              <StatusBadge status={playing.status} />
              <div className="flex flex-wrap gap-2 pt-2">
                {playing.download_url && (
                  <a href={playing.download_url} download className={pill}>
                    <Download size={15} /> Tải xuống
                  </a>
                )}
                <Link href={`/videos/${playing.id}`} className={pill}>
                  Mở phân cảnh
                </Link>
                <button type="button" onClick={() => setPlaying(null)} className={pill} aria-label="Đóng trình phát">
                  <X size={15} /> Đóng
                </button>
              </div>
            </div>
          </div>
        </Card>
      )}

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
                {
                  key: "title",
                  header: "Tiêu đề",
                  render: (v) => (
                    <Link href={`/videos/${v.id}`} className="font-medium hover:text-primary hover:underline">
                      {v.title}
                    </Link>
                  ),
                },
                { key: "product", header: "Sản phẩm", render: (v) => v.product_name || <span className="text-xs text-lilac">Nội dung tự do</span> },
                { key: "created", header: "Tạo lúc", render: (v) => formatDateTime(v.created_at) },
                { key: "status", header: "Trạng thái", render: (v) => <StatusBadge status={v.status} /> },
                {
                  key: "file",
                  header: "Video cuối",
                  render: (v) =>
                    v.render_url ? (
                      <div className="flex gap-2">
                        <button type="button" className={pill} onClick={() => setPlaying(v)} aria-label={`Xem ${v.title}`}>
                          <Play size={15} /> Xem
                        </button>
                        {v.download_url && (
                          <a href={v.download_url} download className={pill} aria-label={`Tải ${v.title}`}>
                            <Download size={15} />
                          </a>
                        )}
                      </div>
                    ) : (
                      <span className="text-xs text-muted">Chưa dựng</span>
                    ),
                },
              ]}
            />
          )}
        </Card>
      )}
    </div>
  );
}
