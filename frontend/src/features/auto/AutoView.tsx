"use client";

import { AiEstimate } from "@/features/references/AiEstimate";
import { Ban, Check, CircleDashed, Clock3, ImageOff, Loader2, Play, RotateCcw, Sparkles, Wand2, XCircle } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { Button, Card } from "@/components/ui/Card";
import { EmptyState, Skeleton } from "@/components/ui/Feedback";
import { LoadError } from "@/components/ui/PageState";
import { useToast } from "@/components/ui/Toast";
import { AiSourceBanner } from "@/features/ideas/AiSourceBanner";
import { api } from "@/lib/api";
import { useBgTask } from "@/lib/useBgTask";
import type { AutoInput, AutoRun, AutoStage, ContentLength, NextPart, Product, Rewrite, ScriptsResult, Preset } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { NeedsFix } from "@/features/rules/RulesPanel";

import { LengthSelect } from "./LengthSelect";
import { StockModeSelect } from "./StockModeSelect";

const fieldCls = "w-full rounded-2xl bg-surface-2 px-4 py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary";
export const ACTIVE = new Set(["queued", "running", "waiting"]);

export const STATUS_LABEL: Record<AutoRun["status"], string> = {
  queued: "Đang chờ",
  running: "AI đang làm",
  waiting: "Đang dựng",
  done: "Chờ bạn duyệt",
  failed: "Lỗi",
  cancelled: "Đã huỷ",
  needs_fix: "Cần sửa",
};

/** Sản phẩm có ảnh thật (ảnh Shopee hoặc ảnh tải lên) mới được tự động tạo video. */
export const hasPhoto = (p: Product) => !!p.image_url || p.images.length > 0;

const WHO: Record<AutoStage["who"], string> = { ai: "AI", auto: "Tự động", you: "Bạn" };

function StageIcon({ s }: { s: AutoStage["status"] }) {
  if (s === "done") return <Check size={16} className="text-green" aria-hidden />;
  if (s === "running") return <Loader2 size={16} className="animate-spin text-primary" aria-hidden />;
  if (s === "failed") return <XCircle size={16} className="text-danger" aria-hidden />;
  if (s === "waiting") return <Clock3 size={16} className="text-amber" aria-hidden />;
  if (s === "cancelled") return <Ban size={16} className="text-muted" aria-hidden />;
  return <CircleDashed size={16} className="text-muted" aria-hidden />;
}

export function RunProgress({ run, onChange }: { run: AutoRun; onChange: (r: AutoRun) => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  async function act(fn: (id: number) => Promise<AutoRun>, msg: string) {
    setBusy(true);
    try {
      onChange(await fn(run.id));
      toast({ kind: "success", title: msg });
    } catch (e) {
      toast({ kind: "error", title: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  const canCancel = ACTIVE.has(run.status) && !(run.stage === "render" && run.stages.find((s) => s.key === "render")?.status === "running");
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-lg font-semibold">{run.title || run.product_name || run.topic}</p>
          <p className="text-sm text-muted">
            {run.product_name ? `Sản phẩm: ${run.product_name}` : `Chủ đề: ${run.topic}`}
            {run.source ? ` · ${run.source === "rules" ? "mẫu có sẵn" : run.source === "gemini" ? "Gemini" : run.source === "claude" ? "Claude" : run.source}` : ""}
          </p>
        </div>
        <span className="rounded-full bg-surface-2 px-3 py-1 text-xs font-semibold">{STATUS_LABEL[run.status]}</span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label="Tiến độ" aria-valuenow={run.progress} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-primary transition-all" style={{ width: `${run.progress}%` }} />
      </div>
      <ol className="space-y-2" aria-label="Các giai đoạn">
        {run.stages.map((s) => {
          const isWarn = s.detail.startsWith("AI lỗi") || s.detail.startsWith("Đã chạm giới hạn");
          return (
            <li key={s.key} className="flex items-start gap-3 rounded-2xl bg-surface-2/50 px-3 py-2">
              <span className="mt-0.5">
                <StageIcon s={s.status} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="text-sm font-medium">{s.label}</span>
                <span className="ml-2 text-[11px] uppercase tracking-wide text-muted">{WHO[s.who]}</span>
                {s.detail && <span className={`block text-xs ${isWarn ? "text-amber" : "text-muted"}`}>{s.detail}</span>}
              </span>
            </li>
          );
        })}
      </ol>
      {run.pick_reason && (
        <p className="text-sm">
          <b>AI chọn ý tưởng:</b> {run.idea?.hook} <span className="text-muted">— {run.pick_reason}</span>
        </p>
      )}
      {run.script && (
        <div className="space-y-1.5 rounded-2xl bg-surface-2/60 p-3 text-sm">
          {run.main_points && run.main_points.length > 0 && (
            <>
              <p className="text-xs font-semibold text-muted">Ý chính ({run.main_points.length})</p>
              <ol className="list-decimal space-y-0.5 pl-5" aria-label="Ý chính">
                {run.main_points.map((p, i) => (
                  <li key={i}>
                    <b>{p.title}</b>: {p.detail}
                  </li>
                ))}
              </ol>
            </>
          )}
          <p className="text-xs font-semibold text-muted">Nội dung kịch bản đã tạo</p>
          <p className="whitespace-pre-line text-sm leading-relaxed">{run.script}</p>
        </div>
      )}
      {run.status === "needs_fix" ? (
        <NeedsFix key={run.updated_at} run={run} onChange={onChange} />
      ) : (
        run.error && (
          <p role="alert" className="rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger">
            {run.error}
          </p>
        )
      )}
      {run.status !== "needs_fix" && run.rules && !run.rules.ok && run.rules_override && (
        <p className="text-xs text-amber">Bạn đã chọn “Vẫn dùng” kịch bản chưa đạt quy chế.</p>
      )}
      {run.video_id && run.next_idea?.title && (
        <p className="text-xs text-muted">
          Phần sau đã lưu thành ý tưởng: <b>{run.next_idea.title}</b>
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {run.status === "done" && run.video_id && (
          <Link href={`/queue?video=${run.video_id}`} className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-accent">
            Xem & duyệt video
          </Link>
        )}
        {run.video_id && (
          <Link href={`/videos/${run.video_id}`} className="inline-flex items-center gap-2 rounded-full bg-surface-2 px-4 py-2 text-sm">
            Mở bảng phân cảnh
          </Link>
        )}
        {run.video_id && run.status === "done" && (
          <Link href={`/videos/${run.video_id}/edit`} className="inline-flex items-center gap-2 rounded-full bg-surface-2 px-4 py-2 text-sm">
            Chỉnh sửa video
          </Link>
        )}
        {canCancel && (
          <Button disabled={busy} onClick={() => act(api.cancelAuto, "Đã huỷ")}>
            <Ban size={15} aria-hidden /> Huỷ
          </Button>
        )}
        {(run.status === "failed" || run.status === "cancelled") && (
          <Button variant="primary" disabled={busy} onClick={() => act(api.resumeAuto, "Đang chạy tiếp")}>
            <RotateCcw size={15} aria-hidden /> Chạy tiếp từ chỗ dừng
          </Button>
        )}
      </div>
    </div>
  );
}

/** Người dẫn / chuỗi / độ dài lấy từ phiếu sản xuất (bước 1 của Tạo video). */
export interface CastInit {
  host_id?: number | null;
  series_id?: number | null;
  length?: ContentLength;
  /** "" = giọng của người dẫn */
  voice?: string;
  /** Phần sau (quy chế kịch bản) */
  next_part?: NextPart;
}
/** Ý tưởng đã chọn ở bước 1 */
export interface IdeaInit {
  id: number;
  title: string;
}
/** Video mẫu đã chọn ở bước 1 */
export interface RefInit {
  id: number;
  title: string;
  rewrite: Rewrite;
}
const REWRITE_LABEL: Record<Rewrite, string> = { close: "Bám sát", balanced: "Cân bằng", creative: "Sáng tạo" };

function StartForm({ productId, onStarted, fixedMode, preset = "", cast, reference, idea }: { productId?: number; onStarted: (r: AutoRun) => void; fixedMode?: "product" | "topic"; preset?: Preset; cast?: CastInit; reference?: RefInit; idea?: IdeaInit }) {
  const toast = useToast();
  const products = useApi(api.products);
  const lib = useApi(api.characters);
  const series = useApi(api.series);
  const ai = useApi(api.aiSettings);
  const [mode, setMode] = useState<"product" | "topic">(fixedMode ?? "product");
  const [form, setForm] = useState<AutoInput>({ product_id: productId ?? null, topic: "", series_id: cast?.series_id ?? null, host_id: cast?.host_id ?? null, guest_id: null, pillar: "", stock_mode: "auto", length: cast?.length ?? "medium", voice: cast?.voice ?? "", next_part: cast?.next_part ?? "auto" });
  const [preview, setPreview] = useState<ScriptsResult | null>(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const previewBg = useBgTask<ScriptsResult>("auto:preview", setPreview, setError);

  async function previewContent() {
    const t = form.topic?.trim();
    if (!t) return;
    setPreviewBusy(true);
    setError(null);
    try {
      setPreview(await previewBg.run(() => api.suggestTopicScripts(t, form.pillar?.trim() || "Vẹt mách mẹo", !!form.guest_id).then((r) => ({ ...r, for_topic: t }))));
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setPreviewBusy(false);
    }
  }

  const chosen = products.data?.find((p) => p.id === form.product_id);
  const noPhoto = mode === "product" && chosen && !hasPhoto(chosen);
  const ready = reference || idea ? true : mode === "product" ? !!chosen && !noPhoto : !!form.topic?.trim();

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setBusy(true);
    setError(null);
    try {
      const body: AutoInput = idea
        ? { ...form, product_id: null, topic: "", idea_id: idea.id, ...(preset ? { preset } : {}) }
        : reference
        ? { ...form, product_id: productId ?? null, topic: "", reference_id: reference.id, rewrite: reference.rewrite, ...(preset ? { preset } : {}) }
        : { ...form, product_id: mode === "product" ? form.product_id : null, topic: mode === "topic" ? form.topic : "", ...(preset ? { preset } : {}) };
      onStarted(await api.startAuto(body));
      toast({ kind: "success", title: "Đã bắt đầu tự động tạo video" });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const chars = lib.data?.characters ?? [];
  return (
    <Card title="Bắt đầu" subtitle="Một lần bấm: ý tưởng → kịch bản → cảnh → giọng → phụ đề → dựng video. Dừng ở bước chờ duyệt.">
      <form onSubmit={submit} className="space-y-4" noValidate>
        {reference && (
          <div className="space-y-1 rounded-2xl bg-primary/10 px-4 py-3 text-sm">
            <p>
              Từ video mẫu <b>“{reference.title}”</b> · {productId ? "áp cấu trúc cho sản phẩm đã chọn" : `Xoay mới (${REWRITE_LABEL[reference.rewrite]})`}. Lời luôn viết mới, giữ đúng ý chính; video dừng ở Chờ duyệt.
            </p>
            <AiEstimate refIds={[reference.id]} />
          </div>
        )}
        {idea && (
          <p className="rounded-2xl bg-primary/10 px-4 py-3 text-sm">
            Từ ý tưởng <b>“{idea.title}”</b>: giữ đúng kịch bản của ý tưởng (bỏ các chỗ cần trải nghiệm thật); video dừng ở Chờ duyệt.
          </p>
        )}
        {!fixedMode && !reference && !idea && (
        <div role="radiogroup" aria-label="Tạo từ" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {(["product", "topic"] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="radio"
              aria-checked={mode === m}
              onClick={() => setMode(m)}
              title={m === "product" ? "Từ sản phẩm (affiliate)" : "Từ chủ đề (không bán hàng)"}
              className={`truncate whitespace-nowrap rounded-2xl px-4 py-3 text-sm font-semibold ${mode === m ? "bg-primary text-on-accent" : "bg-surface-2"}`}
            >
              {m === "product" ? "Từ sản phẩm" : "Từ chủ đề"}
              <span className="font-normal opacity-80">{m === "product" ? " · affiliate" : " · không bán hàng"}</span>
            </button>
          ))}
        </div>
        )}

        {reference || idea ? null : mode === "product" ? (
          products.error && !products.data ? (
            <LoadError error={products.error} onRetry={products.reload} />
          ) : !products.data ? (
            <Skeleton className="h-12" />
          ) : products.data.length === 0 ? (
            <p className="text-sm text-muted">
              Chưa có sản phẩm nào. <Link href="/products" className="text-primary underline">Lưu sản phẩm</Link> (kèm ảnh thật) trước.
            </p>
          ) : (
            <label className="block space-y-2">
              <span className="text-sm text-muted">Sản phẩm</span>
              <select aria-label="Chọn sản phẩm" className={fieldCls} value={form.product_id ?? ""} onChange={(e) => setForm({ ...form, product_id: e.target.value ? Number(e.target.value) : null })}>
                <option value="">Chọn sản phẩm…</option>
                {products.data.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                    {hasPhoto(p) ? "" : " (chưa có ảnh)"}
                  </option>
                ))}
              </select>
            </label>
          )
        ) : (
          <div className="space-y-3">
            <label className="block space-y-2">
              <span className="text-sm text-muted">Tiêu đề / chủ đề video</span>
              <input
                aria-label="Chủ đề"
                className={fieldCls}
                maxLength={120}
                value={form.topic}
                onChange={(e) => {
                  setForm({ ...form, topic: e.target.value });
                  setPreview(null);
                }}
                placeholder="Ví dụ: Bí quyết giảm cân bền vững, Mẹo ngủ trưa cho dân văn phòng"
              />
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <Button disabled={!form.topic?.trim() || previewBusy || previewBg.running} onClick={() => void previewContent()}>
                {previewBusy || previewBg.running ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Sparkles size={14} className="text-primary" aria-hidden />}
                {previewBusy ? "AI đang gợi ý..." : "Gợi ý & xem trước nội dung AI"}
              </Button>
              <span className="text-xs text-muted">Kiểm tra nội dung chi tiết từ tiêu đề trước khi dựng video.</span>
            </div>
            {preview && (
              <div className="space-y-2 rounded-2xl border border-border bg-surface-2/50 p-3 text-sm">
                {preview.for_topic !== form.topic?.trim() && (
                  <p role="status" className="rounded-xl bg-amber/10 px-3 py-2 text-xs">
                    Bản xem trước này viết cho {preview.for_topic ? `chủ đề “${preview.for_topic}”` : "chủ đề trước đó"}, không phải chủ đề đang nhập. Bấm Gợi ý lại để xem đúng chủ đề.
                  </p>
                )}
                <AiSourceBanner source={preview.source} error={preview.ai_error} />
                {preview.variants[0] && (
                  <>
                    <p className="whitespace-pre-line leading-relaxed">{preview.variants[0].script}</p>
                    {preview.variants[0].caption && (
                      <p className="border-t border-border pt-2 text-xs text-muted">
                        Caption: {preview.variants[0].caption} {preview.variants[0].hashtags.join(" ")}
                      </p>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {noPhoto && (
          <p role="alert" className="flex items-start gap-2 rounded-2xl bg-amber/10 px-4 py-3 text-sm">
            <ImageOff size={16} className="mt-0.5 shrink-0 text-amber" aria-hidden />
            <span>
              Sản phẩm này chưa có ảnh thật. Video sản phẩm phải dùng ảnh thật của sản phẩm (không dùng ảnh AI).{" "}
              <Link href="/products" className="text-primary underline">
                Tải ảnh lên
              </Link>{" "}
              rồi quay lại.
            </span>
          </p>
        )}

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="block space-y-2">
            <span className="text-sm text-muted">Chuỗi video (tuỳ chọn)</span>
            <select aria-label="Chuỗi video" className={fieldCls} value={form.series_id ?? ""} onChange={(e) => setForm({ ...form, series_id: e.target.value ? Number(e.target.value) : null })}>
              <option value="">Không thuộc chuỗi</option>
              {(series.data ?? []).map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} (tập {s.next_episode})
                </option>
              ))}
            </select>
          </label>
          <StockModeSelect value={form.stock_mode} onChange={(v) => setForm({ ...form, stock_mode: v })} inherit={form.series_id ? "Theo chuỗi" : undefined} />
          <LengthSelect value={form.length ?? "medium"} onChange={(v) => setForm({ ...form, length: v })} />
          <label className="block space-y-2">
            <span className="text-sm text-muted">Chủ đề nội dung (tuỳ chọn)</span>
            <input aria-label="Chủ đề nội dung" className={fieldCls} maxLength={40} value={form.pillar} onChange={(e) => setForm({ ...form, pillar: e.target.value })} placeholder="Ví dụ: Vẹt soi giá" />
          </label>
          {!form.series_id && (
            <>
              <label className="block space-y-2">
                <span className="text-sm text-muted">Người dẫn</span>
                <select aria-label="Người dẫn" className={fieldCls} value={form.host_id ?? ""} onChange={(e) => setForm({ ...form, host_id: e.target.value ? Number(e.target.value) : null })}>
                  <option value="">Người dẫn mặc định</option>
                  {chars.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.species_label})
                    </option>
                  ))}
                </select>
              </label>
              {mode === "topic" && (
                <label className="block space-y-2">
                  <span className="text-sm text-muted">Bạn diễn</span>
                  <select aria-label="Bạn diễn" className={fieldCls} value={form.guest_id ?? ""} onChange={(e) => setForm({ ...form, guest_id: e.target.value ? Number(e.target.value) : null })}>
                    <option value="">Không có</option>
                    {chars
                      .filter((c) => c.id !== form.host_id)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </label>
              )}
            </>
          )}
        </div>

        <p className="text-xs text-muted">
          AI đang dùng: <b>{ai.data?.active_label ?? "…"}</b>.{" "}
          {!ai.data?.active && (
            <>
              Chưa có khoá AI nên dùng mẫu có sẵn.{" "}
              <Link href="/settings?tab=connections#gemini" className="text-primary underline">
                Thêm khoá Gemini miễn phí
              </Link>
              .{" "}
            </>
          )}
          Chế độ tự động không bịa trải nghiệm: chỗ cần trải nghiệm thật được đổi thành câu hỏi cho người xem, thông số chỉ lấy từ dữ liệu sản phẩm.
        </p>
        {error && (
          <p role="alert" className="rounded-2xl bg-danger/10 px-4 py-3 text-sm text-danger">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={!ready || busy}
          className="inline-flex items-center gap-2 rounded-full bg-primary px-6 py-3 text-sm font-semibold text-on-accent disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Wand2 size={16} aria-hidden />} Tự động tạo video
        </button>
      </form>
    </Card>
  );
}

export function AutoView({ productId, runId, mode, preset = "", cast, reference, idea }: { productId?: number; runId?: number; mode?: "product" | "topic"; preset?: Preset; cast?: CastInit; reference?: RefInit; idea?: IdeaInit }) {
  const { data, error, reload, setData } = useApi(api.autoRuns);
  const [selected, setSelected] = useState<number | undefined>(runId);
  const anyActive = (data ?? []).some((r) => ACTIVE.has(r.status));

  useEffect(() => {
    if (!anyActive) return;
    const id = window.setInterval(() => void reload(), 3000);
    return () => window.clearInterval(id);
  }, [anyActive, reload]);

  const upsert = (r: AutoRun) => setData((prev) => [r, ...(prev ?? []).filter((x) => x.id !== r.id)].sort((a, b) => b.id - a.id));
  // Ô Tiến trình chỉ hiện lần chạy của đúng lựa chọn đang mở (mẫu / ý tưởng / sản phẩm / chủ đề);
  // lần bạn bấm chọn trong danh sách (hoặc mở từ đường dẫn) thì luôn hiện.
  const fits = runMatcher({ productId, mode, reference, idea });
  const current = data?.find((r) => r.id === selected) ?? data?.find(fits);
  const emptyTitle = reference ? "Chưa chạy mẫu này" : idea ? "Chưa chạy ý tưởng này" : "Chưa chạy lựa chọn này";

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <StartForm
        productId={productId}
        fixedMode={mode}
        preset={preset}
        cast={cast}
        reference={reference}
        idea={idea}
        onStarted={(r) => {
          upsert(r);
          setSelected(r.id);
        }}
      />
      <Card title="Tiến trình" subtitle="Tự cập nhật. Tắt máy giữa chừng thì lần sau mở lại sẽ chạy tiếp.">
        {error && !data ? (
          <LoadError error={error} onRetry={reload} />
        ) : !data ? (
          <Skeleton className="h-60" />
        ) : data.length === 0 ? (
          <EmptyState icon={Play} title="Chưa có lần tự động nào" description="Chọn sản phẩm hoặc chủ đề rồi bấm Tự động tạo video." />
        ) : !current ? (
          <div className="space-y-5">
            <EmptyState icon={Play} title={emptyTitle} description="Bấm Tự động tạo video để chạy. Các lần chạy khác vẫn ở danh sách bên dưới." />
            <RunList runs={data} currentId={undefined} onPick={setSelected} />
          </div>
        ) : (
          <div className="space-y-5">
            <RunProgress run={current} onChange={upsert} />
            {data.length > 1 && <RunList runs={data} currentId={current.id} onPick={setSelected} />}
          </div>
        )}
      </Card>
    </div>
  );
}

type RunFilter = { productId?: number; mode?: "product" | "topic"; reference?: RefInit; idea?: IdeaInit };

/** Lần chạy có thuộc lựa chọn đang mở không (để không hiện kịch bản của chủ đề khác dưới mẫu bạn vừa chọn). */
export function runMatcher({ productId, mode, reference, idea }: RunFilter): (r: AutoRun) => boolean {
  if (reference) return (r) => r.reference_id === reference.id;
  if (idea) return (r) => r.idea_id === idea.id;
  const plain = (r: AutoRun) => !r.reference_id && !r.idea_id;
  if (productId) return (r) => plain(r) && r.product_id === productId;
  if (mode === "topic") return (r) => plain(r) && r.product_id == null;
  if (mode === "product") return (r) => plain(r) && r.product_id != null;
  return () => true;
}

/** Mọi lần chạy, mỗi dòng ghi rõ chủ đề / sản phẩm để không nhầm lần của lựa chọn khác. */
function RunList({ runs, currentId, onPick }: { runs: AutoRun[]; currentId?: number; onPick: (id: number) => void }) {
  return (
    <div>
      <p className="mb-2 text-sm font-semibold">Các lần trước</p>
      <ul aria-label="Các lần chạy trước" className="space-y-1">
        {runs.map((r) => {
          const name = r.title || r.product_name || r.topic;
          const about = r.product_name ? `Sản phẩm: ${r.product_name}` : r.topic && r.topic !== name ? `Chủ đề: ${r.topic}` : "";
          return (
            <li key={r.id}>
              <button
                type="button"
                onClick={() => onPick(r.id)}
                aria-current={r.id === currentId}
                className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2 text-left text-sm ${r.id === currentId ? "bg-surface-2" : "hover:bg-surface-2/60"}`}
              >
                <span className="min-w-0">
                  <span className="block truncate">{name}</span>
                  {about && <span className="block truncate text-xs text-muted">{about}</span>}
                </span>
                <span className="shrink-0 text-xs text-muted">
                  {STATUS_LABEL[r.status]} · {r.progress}%
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
