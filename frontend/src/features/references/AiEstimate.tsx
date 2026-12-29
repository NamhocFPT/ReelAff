"use client";

import { Coins } from "lucide-react";

import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";

/** Dòng nhỏ cạnh nút: việc này gọi AI tối đa bao nhiêu lần, tốn tối đa bao nhiêu (ước tính). */
export function AiEstimate({ refIds, count = 1 }: { refIds: number[]; count?: number }) {
  const first = refIds[0];
  const est = useApi(() => (first ? api.referenceEstimate(first, Math.max(count, refIds.length)) : Promise.resolve(null)), [first, count, refIds.length]);
  const e = est.data;
  if (!e) return null;
  if (!e.has_key) return <p className="text-xs text-muted">Chưa có khoá AI: dùng cách viết dự phòng, không tốn tiền.</p>;
  return (
    <p className="inline-flex items-center gap-1.5 text-xs text-muted">
      <Coins size={13} aria-hidden /> Tối đa {e.calls_max} lần gọi AI, không quá ~{e.vnd_max.toLocaleString("vi-VN")}đ (ước tính).
    </p>
  );
}
