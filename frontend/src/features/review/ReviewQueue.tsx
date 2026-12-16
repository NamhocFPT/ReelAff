"use client";

import { ClipboardCheck } from "lucide-react";
import { useState } from "react";

import { Card } from "@/components/ui/Card";
import { EmptyState, Notice } from "@/components/ui/Feedback";
import { LoadError, PageSkeleton } from "@/components/ui/PageState";
import { api } from "@/lib/api";
import type { Video } from "@/lib/types";
import { useApi } from "@/lib/useApi";

/** Hàng chờ duyệt: KHÔNG video nào được đăng nếu chưa qua bước này. */
export function ReviewQueue({ load = api.videos }: { load?: () => Promise<Video[]> }) {
  const { data, error, loading, reload, setData } = useApi(load);
  const [actionError, setActionError] = useState<string | null>(null);
  const [leaving, setLeaving] = useState<number | null>(null);

  async function decide(id: number, approve: boolean) {
    setActionError(null);
    try {
      await (approve ? api.approveVideo(id) : api.rejectVideo(id));
      setLeaving(id);
      setTimeout(() => {
        setData((prev) => prev?.filter((v) => v.id !== id));
        setLeaving(null);
      }, 200);
    } catch (e) {
      setActionError((e as Error).message);
    }
  }

  if (error) return <LoadError error={error} onRetry={reload} />;
  if (loading || !data) return <PageSkeleton />;
  const items = data.filter((v) => v.status === "pending_review");
  if (items.length === 0)
    return (
      <Card>
        <EmptyState icon={ClipboardCheck} title="Không còn video nào chờ duyệt 🎉" />
      </Card>
    );

  return (
    <div className="stagger space-y-4">
      {actionError && <Notice kind="error">{actionError}</Notice>}
      {items.map((v, i) => (
        <div
          key={v.id}
          style={{ "--i": i } as React.CSSProperties}
          className={`transition-all duration-200 ${leaving === v.id ? "translate-x-4 opacity-0" : ""}`}
        >
          <Card title={v.title} subtitle={`${v.product_name} · giọng ${v.voice ?? "—"}`}>
            {v.caption && <p className="mb-4 text-sm text-muted">{v.caption}</p>}
            <div className="flex gap-3">
              <button
                onClick={() => void decide(v.id, true)}
                className="rounded-full bg-primary px-5 py-2 text-sm font-medium text-on-accent transition hover:brightness-95"
              >
                Duyệt
              </button>
              <button
                onClick={() => void decide(v.id, false)}
                className="rounded-full bg-surface-2 px-5 py-2 text-sm font-medium text-danger transition hover:brightness-125"
              >
                Từ chối
              </button>
            </div>
          </Card>
        </div>
      ))}
    </div>
  );
}
