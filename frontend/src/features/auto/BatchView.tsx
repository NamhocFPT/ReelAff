"use client";

import { AiEstimate } from "@/features/references/AiEstimate";
import { Ban, CalendarCheck, CheckCheck, Layers, Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState, type FormEvent } from "react";

import { Button, Card } from "@/components/ui/Card";
import { EmptyState, Skeleton } from "@/components/ui/Feedback";
import { LoadError } from "@/components/ui/PageState";
import { useToast } from "@/components/ui/Toast";
import { vnSlotLabel } from "@/features/queue/time";
import { api } from "@/lib/api";
import type { AutoBatch, Preset, Rewrite } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { ACTIVE, hasPhoto, STATUS_LABEL, type CastInit } from "./AutoView";
import { LengthSelect } from "./LengthSelect";
import { StockModeSelect } from "./StockModeSelect";
import type { ContentLength, StockMode } from "@/lib/types";

export const MAX_BATCH = 20;
const fieldCls = "w-full rounded-2xl bg-surface-2 px-4 py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary";

/** Mỗi dòng một chủ đề; bỏ dòng trống và dòng trùng. */
export function parseTopics(text: string): string[] {
  return [...new Set(text.split("\n").map((t) => t.trim()).filter(Boolean))];
}

export interface BatchRefs {
  items: { id: number; title: string }[];
  rewrite: Rewrite;
}

function BatchForm({ onStarted, preset = "", cast, refs, ideas }: { onStarted: (b: AutoBatch) => void; preset?: Preset; cast?: CastInit; refs?: BatchRefs; ideas?: BatchRefs["items"] }) {
  const toast = useToast();
  const products = useApi(api.products);
  const series = useApi(api.series);
  const [picked, setPicked] = useState<number[]>([]);
  const [topicText, setTopicText] = useState("");
  const [seriesId, setSeriesId] = useState<number | null>(cast?.series_id ?? null);
  const [stockMode, setStockMode] = useState<StockMode | null>(null);
  const [length, setLength] = useState<ContentLength>(cast?.length ?? "medium");
  const [refIds, setRefIds] = useState<number[]>(() => (refs?.items ?? []).map((r) => r.id));
  const [ideaIds, setIdeaIds] = useState<number[]>(() => (ideas ?? []).map((r) => r.id));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const topics = parseTopics(topicText);
  const total = picked.length + topics.length + refIds.length + ideaIds.length;
  const withPhoto = useMemo(() => (products.data ?? []).filter(hasPhoto), [products.data]);
  const without = (products.data ?? []).length - withPhoto.length;

  const toggle = (id: number) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!total || total > MAX_BATCH) return;
    setBusy(true);
    setError(null);
    try {
      const b = await api.startBatch({
        product_ids: picked,
        topics,
        series_id: seriesId,
        host_id: seriesId ? null : (cast?.host_id ?? null),
        stock_mode: stockMode,
        length,
        ...(refIds.length ? { reference_ids: refIds, rewrite: refs?.rewrite ?? "close" } : {}),
        ...(ideaIds.length ? { idea_ids: ideaIds } : {}),
        ...(cast?.voice ? { voice: cast.voice } : {}),
        ...(cast?.next_part ? { next_part: cast.next_part } : {}),
        ...(preset ? { preset } : {}),
      });
      onStarted(b);
      setPicked([]);
      setTopicText("");
      setRefIds([]);
      setIdeaIds([]);
      toast({
        kind: "success",
        title: `Đã xếp ${b.total} video vào hàng tạo`,
        body: b.skipped?.length ? `Bỏ qua ${b.skipped.length} mục: ${[...new Set(b.skipped.map((s) => s.reason))].join("; ")}` : undefined,
      });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Tạo hàng loạt" subtitle={`Chọn tối đa ${MAX_BATCH} sản phẩm và/hoặc chủ đề. Máy tạo lần lượt từng video, xong video nào chờ duyệt video đó.`}>
      <form onSubmit={submit} className="space-y-5" noValidate>
        {refs && refs.items.length > 0 && (
          <fieldset className="space-y-2">
            <legend className="text-sm text-muted">Video mẫu (xoay mới từng mẫu thành một video)</legend>
            <ul className="space-y-1">
              {refs.items.map((r) => (
                <li key={r.id}>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" className="size-4 accent-[var(--color-primary)]" checked={refIds.includes(r.id)} onChange={() => setRefIds((x) => (x.includes(r.id) ? x.filter((y) => y !== r.id) : [...x, r.id]))} />
                    <span className="min-w-0 truncate">{r.title}</span>
                  </label>
                </li>
              ))}
            </ul>
            {refIds.length > 0 && <AiEstimate refIds={refIds} />}
          </fieldset>
        )}
        {ideas && ideas.length > 0 && (
          <fieldset className="space-y-2">
            <legend className="text-sm text-muted">Ý tưởng (mỗi ý tưởng thành một video, giữ kịch bản của ý tưởng)</legend>
            <ul className="space-y-1">
              {ideas.map((r) => (
                <li key={r.id}>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="checkbox" className="size-4 accent-[var(--color-primary)]" checked={ideaIds.includes(r.id)} onChange={() => setIdeaIds((x) => (x.includes(r.id) ? x.filter((y) => y !== r.id) : [...x, r.id]))} />
                    <span className="min-w-0 truncate">{r.title}</span>
                  </label>
                </li>
              ))}
            </ul>
          </fieldset>
        )}
        <fieldset className="space-y-2">
          <legend className="flex w-full items-center justify-between text-sm text-muted">
            <span>Sản phẩm có ảnh thật</span>
            {withPhoto.length > 0 && (
              <button type="button" className="text-xs text-primary underline" onClick={() => setPicked(picked.length === withPhoto.length ? [] : withPhoto.slice(0, MAX_BATCH).map((p) => p.id))}>
                {picked.length === withPhoto.length ? "Bỏ chọn tất cả" : "Chọn tất cả"}
              </button>
            )}
          </legend>
          {products.error && !products.data ? (
            <LoadError error={products.error} onRetry={products.reload} />
          ) : !products.data ? (
            <Skeleton className="h-24" />
          ) : withPhoto.length === 0 ? (
            <p className="text-sm text-muted">
              Chưa có sản phẩm nào có ảnh. <Link href="/products" className="text-primary underline">Thêm ảnh ở trang Sản phẩm</Link>.
            </p>
          ) : (
            <ul className="max-h-64 space-y-1 overflow-y-auto rounded-2xl bg-surface-2/40 p-2" aria-label="Sản phẩm">
              {withPhoto.map((p) => (
                <li key={p.id}>
                  <label className="flex cursor-pointer items-center gap-3 rounded-xl px-2 py-2 hover:bg-surface-2">
                    <input type="checkbox" checked={picked.includes(p.id)} onChange={() => toggle(p.id)} className="size-4 accent-[var(--color-primary)]" />
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={p.image_url ?? p.images[0]?.url} alt="" className="size-9 shrink-0 rounded-lg object-cover" />
                    <span className="min-w-0 flex-1 truncate text-sm">{p.name}</span>
                  </label>
                </li>
              ))}
            </ul>
          )}
          {without > 0 && <p className="text-xs text-muted">{without} sản phẩm chưa có ảnh thật nên không hiện ở đây.</p>}
        </fieldset>

        <label className="block space-y-2">
          <span className="text-sm text-muted">Chủ đề không bán hàng (mỗi dòng một chủ đề)</span>
          <textarea aria-label="Chủ đề, mỗi dòng một chủ đề" rows={4} className={fieldCls} value={topicText} onChange={(e) => setTopicText(e.target.value)} placeholder={"Mẹo ngủ trưa cho dân văn phòng\n3 lỗi khi pha cà phê phin"} />
        </label>

        <label className="block space-y-2">
          <span className="text-sm text-muted">Chuỗi video (tuỳ chọn, cả lô dùng chung)</span>
          <select aria-label="Chuỗi video cho cả lô" className={fieldCls} value={seriesId ?? ""} onChange={(e) => setSeriesId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">Không thuộc chuỗi · người dẫn mặc định</option>
            {(series.data ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </label>

        <StockModeSelect value={stockMode} onChange={setStockMode} inherit={seriesId ? "Theo chuỗi" : "Tự động (kho nào có khoá)"} />
        <LengthSelect value={length} onChange={setLength} />

        {total > MAX_BATCH && (
          <p role="alert" className="text-sm text-danger">
            Đang chọn {total} mục, tối đa {MAX_BATCH} mỗi lô.
          </p>
        )}
        {error && (
          <p role="alert" className="rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}
        <button type="submit" disabled={!total || total > MAX_BATCH || busy} className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-on-accent disabled:cursor-not-allowed disabled:opacity-50">
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Layers size={16} aria-hidden />}
          {total ? `Tạo ${total} video` : "Tạo hàng loạt"}
        </button>
      </form>
    </Card>
  );
}

function BatchCard({ batch, onChange }: { batch: AutoBatch; onChange: (b: AutoBatch) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [result, setResult] = useState<AutoBatch | null>(null);

  async function run(fn: () => Promise<AutoBatch>, done: (b: AutoBatch) => string) {
    setBusy(true);
    try {
      const b = await fn();
      onChange(b);
      setResult(b);
      toast({ kind: "success", title: done(b) });
    } catch (e) {
      toast({ kind: "error", title: (e as Error).message });
    } finally {
      setBusy(false);
      setConfirm(false);
    }
  }

  return (
    <article className="space-y-3 rounded-2xl bg-surface-2/40 p-4" aria-label={`Lô ${batch.total} video`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-semibold">
          Lô {batch.total} video · {vnSlotLabel(batch.created_at)}
        </p>
        <p className="text-xs text-muted">
          {batch.done} xong · {batch.active} đang làm{batch.failed ? ` · ${batch.failed} lỗi` : ""}{batch.needs_fix ? ` · ${batch.needs_fix} cần sửa kịch bản` : ""}
          {batch.cancelled ? ` · ${batch.cancelled} huỷ` : ""}
        </p>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label="Tiến độ lô" aria-valuenow={batch.progress} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${batch.progress}%` }} />
      </div>
      <ul className="divide-y divide-border text-sm">
        {batch.runs.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 py-2">
            <Link href={`/create?source=product&mode=auto&count=one&step=2&run=${r.id}`} className="min-w-0 flex-1 truncate hover:underline">
              {r.product_name ?? r.topic}
            </Link>
            <span className={`shrink-0 text-xs ${r.status === "failed" ? "text-danger" : r.status === "done" ? "text-green" : "text-muted"}`}>
              {r.status === "done" && r.video_status !== "pending_review" ? "Đã duyệt" : STATUS_LABEL[r.status]}
              {ACTIVE.has(r.status) ? ` · ${r.progress}%` : ""}
            </span>
          </li>
        ))}
      </ul>
      {result?.scheduled && result.scheduled.length > 0 && (
        <div className="rounded-2xl bg-green/10 p-3 text-sm" role="status">
          <p className="font-semibold">Đã xếp lịch {result.scheduled.length} video:</p>
          <ul className="mt-1 space-y-0.5">
            {result.scheduled.map((s) => (
              <li key={s.video_id}>
                {vnSlotLabel(s.at)} — {s.title}
              </li>
            ))}
          </ul>
        </div>
      )}
      {result?.skipped && result.skipped.length > 0 && result.approved && (
        <ul className="rounded-2xl bg-amber/10 p-3 text-sm" aria-label="Chưa xếp lịch được">
          {result.skipped.map((s) => (
            <li key={s.video_id}>
              <b>{s.title}</b>: {s.reason}
            </li>
          ))}
        </ul>
      )}
      {confirm ? (
        <div className="space-y-2 rounded-2xl bg-surface-2 p-3 text-sm" role="dialog" aria-label="Xác nhận duyệt cả lô">
          <p>
            Duyệt {batch.ready_for_review} video đang chờ và xếp vào các khung giờ vàng còn trống (theo giới hạn Reel/ngày và khoảng cách trong Cài đặt). Tới giờ hệ thống mới đăng;
            bạn vẫn đổi giờ hoặc rút khỏi lịch được ở Hàng đợi đăng.
          </p>
          <div className="flex gap-2">
            <Button variant="primary" disabled={busy} onClick={() => run(() => api.approveBatch(batch.id, true), (b) => `Đã duyệt ${b.approved?.length ?? 0}, xếp lịch ${b.scheduled?.length ?? 0} video`)}>
              Duyệt & xếp lịch
            </Button>
            <Button onClick={() => setConfirm(false)}>Thôi</Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap gap-2">
          {batch.ready_for_review > 0 && (
            <>
              <Link href="/queue" className="inline-flex items-center gap-2 rounded-full bg-surface-2 px-4 py-2 text-sm">
                Xem từng video
              </Link>
              <Button disabled={busy} onClick={() => run(() => api.approveBatch(batch.id, false), (b) => `Đã duyệt ${b.approved?.length ?? 0} video`)}>
                <CheckCheck size={15} aria-hidden /> Duyệt tất cả ({batch.ready_for_review})
              </Button>
              <Button variant="primary" disabled={busy} onClick={() => setConfirm(true)}>
                <CalendarCheck size={15} aria-hidden /> Duyệt & xếp lịch
              </Button>
            </>
          )}
          {batch.active > 0 && (
            <Button disabled={busy} onClick={() => run(() => api.cancelBatch(batch.id), () => "Đã huỷ các video chưa làm")}>
              <Ban size={15} aria-hidden /> Huỷ phần chưa xong
            </Button>
          )}
        </div>
      )}
    </article>
  );
}

export function BatchView({ preset = "", cast, refs, ideas }: { preset?: Preset; cast?: CastInit; refs?: BatchRefs; ideas?: BatchRefs["items"] } = {}) {
  const { data, error, reload, setData } = useApi(api.autoBatches);
  const anyActive = (data ?? []).some((b) => b.active > 0);
  useEffect(() => {
    if (!anyActive) return;
    const id = window.setInterval(() => void reload(), 4000);
    return () => window.clearInterval(id);
  }, [anyActive, reload]);
  const upsert = (b: AutoBatch) => setData((prev) => [b, ...(prev ?? []).filter((x) => x.id !== b.id)]);

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <BatchForm onStarted={upsert} preset={preset} cast={cast} refs={refs} ideas={ideas} />
      <Card title="Các lô" subtitle="Tự cập nhật. Duyệt là bước của bạn — không có video nào tự đăng khi chưa duyệt.">
        {error && !data ? (
          <LoadError error={error} onRetry={reload} />
        ) : !data ? (
          <Skeleton className="h-48" />
        ) : data.length === 0 ? (
          <EmptyState icon={Layers} title="Chưa có lô nào" description="Chọn nhiều sản phẩm hoặc gõ nhiều chủ đề rồi bấm Tạo." />
        ) : (
          <div className="space-y-4">
            {data.map((b) => (
              <BatchCard key={b.id} batch={b} onChange={upsert} />
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
