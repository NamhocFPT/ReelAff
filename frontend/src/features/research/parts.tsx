"use client";

import { BookOpenCheck, Bot, ExternalLink, Loader2, Repeat2, Wand2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { api, ApiError } from "@/lib/api";
import type { ResearchMeta, ResearchVideo } from "@/lib/types";
import { createFromRef } from "@/features/create/flow";

export const num = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(".", ",")} tr` : n >= 1e3 ? `${Math.round(n / 1e3)} N` : String(Math.round(n)));
export const ago = (iso: string) => {
  const h = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 3.6e6));
  return h < 24 ? `${h} giờ trước` : `${Math.round(h / 24)} ngày trước`;
};
export const dur = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
export const errText = (e: unknown) => (e instanceof ApiError ? e.message : String(e));

export const field = "w-full rounded-full bg-surface-2 px-4 py-2 text-sm text-text outline-none focus-visible:ring-2 focus-visible:ring-primary";
export const selectCls = "rounded-full bg-surface-2 px-3 py-2 text-sm text-text";

/** Dòng nhỏ dưới kết quả: tốn bao nhiêu đơn vị / lấy từ bộ nhớ đệm. */
export function MetaLine({ meta, onRefresh, busy }: { meta: ResearchMeta; onRefresh?: () => void; busy?: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
      <span>{meta.cached ? "Kết quả đã lưu, không tốn hạn mức" : `Tốn ${meta.units_used} đơn vị`} · đã lưu vào Lịch sử</span>
      {onRefresh && (
        <button type="button" disabled={busy} onClick={onRefresh} className="whitespace-nowrap rounded-full bg-surface-2 px-3 py-1.5 text-text hover:text-primary disabled:opacity-50">
          Lấy mới
        </button>
      )}
    </div>
  );
}

/** Ghi giá trước trên nút: "· 102 đơn vị". */
export function Cost({ units }: { units: number }) {
  return <span className="text-xs font-normal opacity-80">· {units} đơn vị</span>;
}

type Analysis = { state: "busy" } | { state: "done"; refId: number } | { state: "need"; message: string } | { state: "error"; message: string };

/** Phân tích bằng Gemini → Video mẫu → Xoay mới cho Vẹt / Áp dụng cho sản phẩm. */
export function RemixActions({ url, title }: { url: string; title: string }) {
  const [a, setA] = useState<Analysis | null>(null);
  async function analyze() {
    setA({ state: "busy" });
    try {
      const r = await api.referenceFromLink(url);
      setA(r.needs_transcript ? { state: "need", message: r.message } : { state: "done", refId: r.id });
    } catch (e) {
      setA({ state: "error", message: errText(e) });
    }
  }
  if (!a || a.state === "error")
    return (
      <div className="space-y-1">
        <div className="flex gap-2">
          <Button variant="primary" className="flex-1 justify-center whitespace-nowrap" onClick={() => void analyze()} aria-label={`Phân tích ${title}`}>
            <BookOpenCheck size={15} aria-hidden /> Phân tích
          </Button>
          <a href={url} target="_blank" rel="noopener noreferrer" aria-label={`Mở ${title} trên YouTube`} className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 text-muted hover:text-primary">
            <ExternalLink size={15} aria-hidden />
          </a>
        </div>
        {a?.state === "error" && <p className="text-xs text-danger">{a.message}</p>}
      </div>
    );
  if (a.state === "busy")
    return (
      <p className="inline-flex items-center gap-2 text-xs text-muted">
        <Loader2 size={14} className="animate-spin" aria-hidden /> Gemini đang xem video…
      </p>
    );
  if (a.state === "need")
    return (
      <p className="text-xs text-amber">
        {a.message}{" "}
        <Link href="/references" className="underline">
          Dán lời thoại ở Video mẫu
        </Link>
      </p>
    );
  return (
    <div className="grid grid-cols-2 gap-2">
      <Link href={createFromRef(a.refId)} className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-primary px-3 py-2 text-xs font-semibold text-on-accent">
        <Repeat2 size={14} aria-hidden /> Làm video từ mẫu
      </Link>
      <Link href={`/references?ref=${a.refId}&mode=structure`} className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-surface-2 px-3 py-2 text-xs hover:text-primary">
        <Wand2 size={14} aria-hidden /> Xem phân tích
      </Link>
    </div>
  );
}

/** Lưu chủ đề thành Ý tưởng → Lái tự động lấy làm đề tài. */
export function AddIdeas({ topics, source, label = "Thêm vào Lái tự động" }: { topics: string[]; source: string; label?: string }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  if (!topics.length) return null;
  return (
    <Button
      disabled={busy || done}
      className="whitespace-nowrap"
      onClick={async () => {
        setBusy(true);
        try {
          const r = await api.researchIdeas(topics, source);
          setDone(true);
          toast({ kind: "success", title: r.added.length ? `Đã thêm ${r.added.length} ý tưởng` : "Các ý tưởng này đã có sẵn", body: "Lái tự động sẽ lấy ý tưởng mới làm chủ đề video. Xem ở trang Ý tưởng." });
        } catch (e) {
          toast({ kind: "error", title: "Chưa thêm được", body: errText(e) });
        } finally {
          setBusy(false);
        }
      }}
    >
      <Bot size={15} aria-hidden /> {done ? "Đã thêm" : label}
    </Button>
  );
}

export function VideoCard({ v, rank, extra }: { v: ResearchVideo; rank?: number; extra?: React.ReactNode }) {
  return (
    <li className="flex min-w-0 flex-col overflow-hidden rounded-3xl border border-border bg-surface">
      <a href={v.url} target="_blank" rel="noopener noreferrer" className="relative block aspect-video bg-black">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {v.thumb_url ? <img src={v.thumb_url} alt="" loading="lazy" className="size-full object-cover" /> : null}
        {rank !== undefined && <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white">#{rank}</span>}
        <span className="absolute bottom-2 right-2 rounded bg-black/75 px-1.5 text-[11px] text-white">{dur(v.duration_s)}</span>
      </a>
      <div className="flex min-w-0 flex-1 flex-col gap-2 p-3">
        <p className="line-clamp-2 text-sm font-semibold" title={v.title}>
          {v.title}
        </p>
        <p className="truncate text-xs text-muted">
          {v.channel} · {ago(v.published_at)}
        </p>
        <dl className="grid grid-cols-3 gap-1 text-center text-[11px]">
          <Stat label="Lượt xem" value={num(v.views)} />
          <Stat label="Xem/giờ" value={num(v.views_per_hour)} accent />
          <Stat label="Tương tác" value={`${v.engagement.toLocaleString("vi-VN")}%`} />
        </dl>
        {extra}
        <div className="mt-auto pt-1">
          <RemixActions url={v.url} title={v.title} />
        </div>
      </div>
    </li>
  );
}

export function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div className={`min-w-0 rounded-xl px-1 py-1.5 ${accent ? "bg-primary/10" : "bg-surface-2/60"}`}>
      <dt className="truncate text-muted">{label}</dt>
      <dd className={`truncate font-semibold ${accent ? "text-primary" : ""}`}>{value}</dd>
    </div>
  );
}

export const grid = "grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4";

/** Biểu đồ cột nhỏ (giờ đăng / ngày đăng). */
export function Bars({ values, labels, label, highlight = [] }: { values: number[]; labels: string[]; label: string; highlight?: number[] }) {
  const max = Math.max(1, ...values);
  return (
    <figure className="min-w-0">
      <figcaption className="mb-1 text-xs text-muted">{label}</figcaption>
      <div className="flex h-20 items-end gap-[2px]" role="img" aria-label={`${label}: ${values.map((v, i) => `${labels[i]} ${v}`).join(", ")}`}>
        {values.map((v, i) => (
          <div key={i} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end" title={`${labels[i]}: ${v} video`}>
            <div className={`w-full rounded-t ${highlight.includes(i) ? "bg-primary" : "bg-primary/35"}`} style={{ height: `${(v / max) * 100}%`, minHeight: v ? 2 : 0 }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-[2px] text-[9px] text-muted">
        {labels.map((l, i) => (
          <span key={i} className="min-w-0 flex-1 truncate text-center">
            {values.length > 12 ? (i % 3 === 0 ? l : "") : l}
          </span>
        ))}
      </div>
    </figure>
  );
}
