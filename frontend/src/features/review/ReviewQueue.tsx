"use client";

import { useState } from "react";

import { Card } from "@/components/ui/Card";
import { api } from "@/lib/api";
import type { Video } from "@/lib/types";

/** Hàng chờ duyệt: KHÔNG video nào được đăng nếu chưa qua bước này. */
export function ReviewQueue({ initial }: { initial: Video[] }) {
  const [items, setItems] = useState(() => initial.filter((v) => v.status === "pending_review"));
  const [error, setError] = useState<string | null>(null);

  async function decide(id: number, approve: boolean) {
    setError(null);
    try {
      await (approve ? api.approveVideo(id) : api.rejectVideo(id));
      setItems((prev) => prev.filter((v) => v.id !== id));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (items.length === 0) return <Card>Không còn video nào chờ duyệt 🎉</Card>;

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="text-sm text-danger">{error}</p>}
      {items.map((v) => (
        <Card key={v.id} title={v.title} subtitle={`${v.productName} · giọng ${v.voice} · ${v.durationSec}s`}>
          <div className="flex gap-3">
            <button
              onClick={() => decide(v.id, true)}
              className="rounded-full bg-primary px-5 py-2 text-sm font-medium text-on-accent"
            >
              Duyệt
            </button>
            <button
              onClick={() => decide(v.id, false)}
              className="rounded-full bg-surface-2 px-5 py-2 text-sm font-medium text-danger"
            >
              Từ chối
            </button>
          </div>
        </Card>
      ))}
    </div>
  );
}
