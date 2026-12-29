"use client";

import { Bot, CalendarDays, CheckCircle2, Loader2, Pause, Play, RefreshCw, SkipForward } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { Button, Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/Feedback";
import { LoadError, PageSkeleton } from "@/components/ui/PageState";
import { useToast } from "@/components/ui/Toast";
import { api, ApiError } from "@/lib/api";
import { useApi } from "@/lib/useApi";
import type { AutopilotConfig, AutopilotData, PlanItem, PlanStatus, Preset } from "@/lib/types";

const STATUS: Record<PlanStatus, { label: string; tone: string }> = {
  planned: { label: "Đã lên kế hoạch", tone: "bg-surface-2 text-muted" },
  creating: { label: "Đang tạo video", tone: "bg-primary/15 text-primary" },
  review: { label: "Chờ bạn duyệt", tone: "bg-amber/15 text-amber" },
  approved: { label: "Đã duyệt", tone: "bg-green/15 text-green" },
  scheduled: { label: "Đã hẹn giờ đăng", tone: "bg-violet/15 text-violet" },
  published: { label: "Đã đăng", tone: "bg-green/15 text-green" },
  skipped: { label: "Bỏ qua", tone: "bg-surface-2 text-muted line-through" },
  failed: { label: "Lỗi", tone: "bg-danger/15 text-danger" },
};

const WEEKDAY = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

function dayLabel(day: string, today: string) {
  if (day === today) return "Hôm nay";
  const d = new Date(`${day}T00:00:00`);
  return `${WEEKDAY[d.getDay()]} ${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
}

type Form = Omit<AutopilotConfig, "paused" | "last_run_at" | "last_note">;

function Field({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      <span className="mt-1 block text-xs text-muted">{hint}</span>
    </label>
  );
}

const inputCls =
  "w-full rounded-2xl border border-border bg-surface-2 px-3 py-2.5 text-sm outline-none focus:border-primary/70 focus:ring-2 focus:ring-primary/20";

function SettingsCard({ data, onSaved }: { data: AutopilotData; onSaved: () => void }) {
  const toast = useToast();
  const [form, setForm] = useState<Form>(() => {
    const c = data.config;
    return {
      enabled: c.enabled,
      per_day: c.per_day,
      product_ratio: c.product_ratio,
      days_ahead: c.days_ahead,
      lead_days: c.lead_days,
      run_hour: c.run_hour,
      length: c.length,
      stock_mode: c.stock_mode,
      series_id: c.series_id,
      auto_schedule: c.auto_schedule,
      min_hook_score: c.min_hook_score ?? 0,
      preset: c.preset ?? "auto",
    };
  });
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function save(enabled = form.enabled) {
    setBusy(true);
    try {
      await api.saveAutopilot({ ...form, enabled });
      set("enabled", enabled);
      toast({ kind: "success", title: enabled ? "Đã bật Lái tự động" : "Đã lưu cài đặt" });
      onSaved();
    } catch (e) {
      toast({ kind: "error", title: "Chưa lưu được", body: e instanceof ApiError ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Cài đặt" subtitle="Lái tự động chỉ tạo video tới bước Chờ duyệt. Không bao giờ tự đăng khi bạn chưa duyệt.">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <Field label="Số video mỗi ngày" hint="Không vượt số Reel/ngày của Hàng đợi (tối đa 3).">
          <select className={inputCls} value={form.per_day} onChange={(e) => set("per_day", Number(e.target.value))}>
            {[1, 2, 3].map((n) => (
              <option key={n} value={n}>
                {n} video
              </option>
            ))}
          </select>
        </Field>
        <Field label={`Video sản phẩm: ${form.product_ratio}%`} hint="Phần còn lại là nội dung tự do để kênh đa dạng.">
          <input
            type="range"
            min={0}
            max={100}
            step={10}
            value={form.product_ratio}
            onChange={(e) => set("product_ratio", Number(e.target.value))}
            className="w-full accent-[var(--color-primary)]"
            aria-label="Tỉ lệ video sản phẩm"
          />
        </Field>
        <Field label="Lên kế hoạch trước" hint="Số ngày tới được xếp sẵn trong lịch.">
          <select className={inputCls} value={form.days_ahead} onChange={(e) => set("days_ahead", Number(e.target.value))}>
            {[3, 7, 14].map((n) => (
              <option key={n} value={n}>
                {n} ngày
              </option>
            ))}
          </select>
        </Field>
        <Field label="Tạo video trước ngày đăng" hint="Để bạn có thời gian duyệt.">
          <select className={inputCls} value={form.lead_days} onChange={(e) => set("lead_days", Number(e.target.value))}>
            {[0, 1, 2, 3].map((n) => (
              <option key={n} value={n}>
                {n === 0 ? "Trong ngày" : `${n} ngày`}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Giờ chạy mỗi ngày" hint="Giờ Việt Nam. Máy tính cần bật lúc đó.">
          <select className={inputCls} value={form.run_hour} onChange={(e) => set("run_hour", Number(e.target.value))}>
            {Array.from({ length: 24 }, (_, h) => (
              <option key={h} value={h}>
                {String(h).padStart(2, "0")}:00
              </option>
            ))}
          </select>
        </Field>
        <Field label="Độ dài nội dung" hint="Khoảng 20 / 40 / 60 giây.">
          <select className={inputCls} value={form.length} onChange={(e) => set("length", e.target.value as Form["length"])}>
            <option value="short">Ngắn</option>
            <option value="medium">Vừa</option>
            <option value="long">Dài</option>
          </select>
        </Field>
      </div>
      <label className="mt-4 flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          className="mt-0.5 size-4 accent-[var(--color-primary)]"
          checked={form.auto_schedule}
          onChange={(e) => set("auto_schedule", e.target.checked)}
        />
        <span>
          Video bạn đã duyệt thì tự xếp vào giờ đăng đã lên kế hoạch
          <span className="block text-xs text-muted">Vẫn theo giới hạn Reel/ngày và khoảng cách tối thiểu của Hàng đợi.</span>
        </span>
      </label>
      <label className="mt-3 block space-y-1 text-sm">
        <span>Phong cách video</span>
        <select aria-label="Phong cách video" value={form.preset ?? "auto"} onChange={(e) => set("preset", e.target.value as Preset)} className="w-full rounded-xl bg-surface-2 px-3 py-2 text-sm sm:w-auto">
          <option value="auto">Tự chọn theo nội dung</option>
          <option value="">Mặc định của kênh</option>
          <option value="stickman_story">Luôn là Người que kể chuyện</option>
        </select>
        <span className="block text-xs text-muted">Không dùng một phong cách quá 2 video liền. Chuỗi đã chọn người dẫn thì giữ người dẫn của chuỗi.</span>
      </label>
      <label className="mt-3 flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          className="mt-0.5 size-4 accent-[var(--color-primary)]"
          checked={(form.min_hook_score ?? 0) > 0}
          onChange={(e) => set("min_hook_score", e.target.checked ? 6 : 0)}
        />
        <span className="min-w-0">
          AI tự chấm kịch bản, câu mở yếu thì viết lại
          <span className="block text-xs text-muted">Câu mở dưới ngưỡng sẽ được thay bằng câu mở AI đề xuất (tốn thêm một lượt AI mỗi video).</span>
          {(form.min_hook_score ?? 0) > 0 && (
            <span className="mt-1 flex items-center gap-2 text-xs">
              Ngưỡng câu mở
              <select aria-label="Ngưỡng câu mở" value={form.min_hook_score} onChange={(e) => set("min_hook_score", Number(e.target.value))} className="rounded-full bg-surface-2 px-2 py-1 text-xs">
                {[5, 6, 7, 8].map((n) => (
                  <option key={n} value={n}>
                    {n}/10
                  </option>
                ))}
              </select>
            </span>
          )}
        </span>
      </label>
      <div className="mt-5 flex flex-wrap gap-2">
        {form.enabled ? (
          <>
            <Button variant="primary" disabled={busy} onClick={() => save(true)}>
              Lưu cài đặt
            </Button>
            <Button disabled={busy} onClick={() => save(false)}>
              Tắt Lái tự động
            </Button>
          </>
        ) : (
          <Button variant="primary" disabled={busy} onClick={() => save(true)}>
            <Bot size={16} aria-hidden /> Bật Lái tự động
          </Button>
        )}
      </div>
    </Card>
  );
}

function ItemRow({ it, onChanged }: { it: PlanItem; onChanged: () => void }) {
  const toast = useToast();
  const st = STATUS[it.status];
  const title = it.kind === "product" ? it.product_name ?? "Sản phẩm" : it.topic;
  async function skip() {
    try {
      await api.skipPlanItem(it.id);
      onChanged();
    } catch (e) {
      toast({ kind: "error", title: "Không bỏ qua được", body: e instanceof ApiError ? e.message : String(e) });
    }
  }
  return (
    <li className="grid grid-cols-[3.25rem_minmax(0,1fr)] items-start gap-3 rounded-2xl border border-border bg-surface-2/40 p-3">
      <span className="pt-0.5 text-sm font-semibold tabular-nums">{it.time}</span>
      <div className="min-w-0 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium ${st.tone}`}>{st.label}</span>
          <span className="whitespace-nowrap rounded-full bg-surface px-2 py-0.5 text-xs text-muted">
            {it.kind === "product" ? "Sản phẩm" : "Tự do"}
          </span>
        </div>
        <p className="line-clamp-2 text-sm font-medium">{title}</p>
        <p className="truncate text-xs text-muted">
          {[it.pillar, it.reason].filter(Boolean).join(" · ")}
        </p>
        {it.error && <p className="text-xs text-danger">{it.error}</p>}
        <div className="flex flex-wrap gap-2 pt-0.5">
          {it.status === "review" && it.video_id && (
            <Link href={`/queue?video=${it.video_id}`} className="whitespace-nowrap rounded-full bg-amber/15 px-3 py-1 text-xs font-semibold text-amber hover:bg-amber/25">
              Duyệt video
            </Link>
          )}
          {it.video_id && it.status !== "review" && (
            <Link href={`/videos/${it.video_id}`} className="whitespace-nowrap rounded-full border border-border px-3 py-1 text-xs hover:text-primary">
              Xem video
            </Link>
          )}
          {(it.status === "planned" || it.status === "failed") && (
            <button type="button" onClick={skip} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-border px-3 py-1 text-xs text-muted hover:text-text">
              <SkipForward size={12} aria-hidden /> Bỏ qua
            </button>
          )}
        </div>
      </div>
    </li>
  );
}

export function AutopilotView() {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const res = useApi(api.autopilot);
  const data = res.data ?? null;
  const load = res.reload;
  useEffect(() => {
    const t = setInterval(load, 15000);
    return () => clearInterval(t);
  }, [load]);

  async function act(fn: () => Promise<unknown>, ok: string) {
    setBusy(true);
    try {
      const r = await fn();
      const out = r as { planned?: number; created?: number } | null;
      const extra =
        out && typeof out.created === "number" ? `Thêm ${out.planned ?? 0} ô, bắt đầu tạo ${out.created} video.` : undefined;
      toast({ kind: "success", title: ok, body: extra });
      await load();
    } catch (e) {
      toast({ kind: "error", title: "Chưa làm được", body: e instanceof ApiError ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  if (res.error) return <LoadError error={res.error} onRetry={load} />;
  if (!data) return <PageSkeleton cards={2} />;

  const { config: cfg, digest: dg } = data;
  const days = Array.from(new Set(data.items.map((i) => i.day))).filter((d) => d >= data.today);
  const statusText = !cfg.enabled ? "Đang tắt" : cfg.paused ? "Đang tạm dừng" : "Đang chạy";

  return (
    <div className="min-w-0 space-y-6">
      <section className="grid grid-cols-1 gap-4 rounded-[24px] border border-border bg-surface p-5 shadow-[var(--shadow-card)] md:grid-cols-[minmax(0,1fr)_auto] md:items-center">
        <div className="flex min-w-0 items-start gap-4">
          <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-primary/15 text-primary">
            <Bot size={24} aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="text-lg font-semibold">
              Lái tự động · <span className={cfg.enabled && !cfg.paused ? "text-green" : "text-muted"}>{statusText}</span>
            </p>
            <p className="text-sm text-muted">
              {dg.to_review > 0 ? (
                <>
                  Hôm nay cần duyệt <b className="text-amber">{dg.to_review} video</b>.{" "}
                </>
              ) : (
                "Chưa có video chờ duyệt. "
              )}
              {dg.creating} đang tạo · {dg.planned} ô đã lên kế hoạch · {dg.scheduled_today} hẹn đăng hôm nay
            </p>
            {cfg.last_note && <p className="mt-1 text-xs text-muted">Lần chạy gần nhất: {cfg.last_note}</p>}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {dg.to_review > 0 && (
            <Link href="/queue#review" className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-amber px-4 py-2 text-sm font-semibold text-on-accent">
              <CheckCircle2 size={16} aria-hidden /> Duyệt ngay
            </Link>
          )}
          {cfg.enabled && (
            <Button disabled={busy} onClick={() => act(() => api.pauseAutopilot(!cfg.paused), cfg.paused ? "Đã tiếp tục" : "Đã tạm dừng")}>
              {cfg.paused ? <Play size={16} aria-hidden /> : <Pause size={16} aria-hidden />}
              {cfg.paused ? "Tiếp tục" : "Tạm dừng"}
            </Button>
          )}
          {cfg.enabled && !cfg.paused && (
            <Button variant="primary" disabled={busy} onClick={() => act(api.runAutopilot, "Đã chạy Lái tự động")}>
              {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <RefreshCw size={16} aria-hidden />} Chạy ngay
            </Button>
          )}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,8fr)_minmax(0,5fr)]">
        <Card
          title="Lịch nội dung"
          subtitle="Giờ đăng dự kiến theo khung giờ vàng. Bạn có thể bỏ qua ô không muốn làm."
          action={
            <Button disabled={busy} onClick={() => act(api.planAutopilot, "Đã điền lịch")}>
              <CalendarDays size={16} aria-hidden /> Lên lịch
            </Button>
          }
        >
          {days.length === 0 ? (
            <EmptyState
              title="Chưa có kế hoạch"
              description="Bật Lái tự động rồi bấm Lên lịch. Cần ít nhất một sản phẩm có ảnh thật và link tiếp thị, hoặc để trống sản phẩm để làm nội dung tự do."
            />
          ) : (
            <div className="space-y-5">
              {days.map((d) => (
                <div key={d}>
                  <h3 className="mb-2 text-sm font-semibold text-muted">{dayLabel(d, data.today)}</h3>
                  <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2">
                    {data.items
                      .filter((i) => i.day === d)
                      .map((i) => (
                        <ItemRow key={i.id} it={i} onChanged={load} />
                      ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </Card>
        <div className="min-w-0 xl:self-start">
          <SettingsCard key={String(cfg.enabled)} data={data} onSaved={load} />
        </div>
      </div>
    </div>
  );
}

/** Thẻ nhỏ trên trang Tổng quan: "Hôm nay cần duyệt N video". */
export function AutopilotDigestCard() {
  const [dg, setDg] = useState<AutopilotData["digest"] | null>(null);
  useEffect(() => {
    api.autopilotDigest().then(setDg, () => setDg(null));
  }, []);
  if (!dg || (!dg.enabled && dg.to_review === 0)) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-[24px] border border-amber/30 bg-amber/5 p-4">
      <p className="flex min-w-0 items-center gap-3 text-sm">
        <Bot size={20} className="shrink-0 text-amber" aria-hidden />
        <span>
          {dg.to_review > 0 ? (
            <>
              Hôm nay cần duyệt <b>{dg.to_review} video</b>
            </>
          ) : (
            "Không có video chờ duyệt"
          )}
          <span className="text-muted">
            {" "}
            · Lái tự động {dg.paused ? "đang tạm dừng" : dg.enabled ? `đang tạo ${dg.creating} video` : "đang tắt"}
          </span>
        </span>
      </p>
      <div className="flex gap-2">
        {dg.to_review > 0 && (
          <Link href="/queue#review" className="whitespace-nowrap rounded-full bg-amber px-4 py-1.5 text-sm font-semibold text-on-accent">
            Duyệt ngay
          </Link>
        )}
        <Link href="/autopilot" className="whitespace-nowrap rounded-full border border-border px-4 py-1.5 text-sm hover:text-primary">
          Lịch nội dung
        </Link>
      </div>
    </div>
  );
}
