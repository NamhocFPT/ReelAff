"use client";

import { BookOpenCheck, ExternalLink, Flame, Loader2, Microscope, RefreshCw, Repeat2, Search, ShoppingBag, TrendingUp, Wand2 } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";

import { Button, Card } from "@/components/ui/Card";
import { EmptyState, Notice } from "@/components/ui/Feedback";
import { LoadError, PageSkeleton } from "@/components/ui/PageState";
import { api, ApiError } from "@/lib/api";
import type { TrendQuery, TrendResult, TrendVideo } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import { createFromRef } from "@/features/create/flow";

const num = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(1).replace(".", ",")} tr` : n >= 1e3 ? `${Math.round(n / 1e3)} N` : String(Math.round(n)));
const ago = (iso: string) => {
  const h = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 3.6e6));
  return h < 24 ? `${h} giờ trước` : `${Math.round(h / 24)} ngày trước`;
};
const dur = (s: number) => (s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : `0:${String(s).padStart(2, "0")}`);

type Analysis = { state: "busy" } | { state: "done"; refId: number } | { state: "need"; message: string } | { state: "error"; message: string };

export function TrendsView() {
  const opts = useApi(api.trendOptions);
  const [query, setQuery] = useState<TrendQuery>({ mode: "popular", category: "", shorts: true, days: 7 });
  const [result, setResult] = useState<TrendResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<Record<string, Analysis>>({});

  async function load(q: TrendQuery) {
    setQuery(q);
    setLoading(true);
    setError(null);
    try {
      setResult(await api.trends(q));
      void opts.reload();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }

  async function analyze(v: TrendVideo) {
    setAnalysis((a) => ({ ...a, [v.video_id]: { state: "busy" } }));
    try {
      const r = await api.referenceFromLink(v.url);
      setAnalysis((a) => ({ ...a, [v.video_id]: r.needs_transcript ? { state: "need", message: r.message } : { state: "done", refId: r.id } }));
    } catch (e) {
      setAnalysis((a) => ({ ...a, [v.video_id]: { state: "error", message: e instanceof ApiError ? e.message : String(e) } }));
    }
  }

  if (opts.error && !opts.data) return <LoadError error={opts.error} onRetry={opts.reload} />;
  if (!opts.data) return <PageSkeleton cards={2} />;
  const o = opts.data;

  if (!o.connected)
    return (
      <Card>
        <EmptyState
          icon={TrendingUp}
          title="Thêm khoá YouTube Data API để xem xu hướng"
          description="Miễn phí 10.000 đơn vị mỗi ngày. Google Cloud → bật “YouTube Data API v3” → Credentials → Create credentials → API key, rồi dán vào Cài đặt."
          action={{ href: "/settings#youtube", label: "Mở Cài đặt → YouTube" }}
        />
      </Card>
    );

  const pct = Math.min(100, Math.round((o.units_today / o.daily_quota) * 100));
  return (
    <div className="space-y-5">
      <Card>
        <div className="space-y-3">
          <div role="tablist" aria-label="Nguồn xu hướng" className="inline-flex gap-1 rounded-full bg-surface-2 p-1">
            {(
              [
                ["popular", "Thịnh hành VN", Flame],
                ["search", "Tìm theo từ khoá", Search],
              ] as const
            ).map(([m, label, Icon]) => (
              <button key={m} type="button" role="tab" aria-selected={query.mode === m} onClick={() => setQuery((q) => ({ ...q, mode: m }))} className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-4 py-1.5 text-sm ${query.mode === m ? "bg-primary font-semibold text-on-accent" : "text-muted hover:text-text"}`}>
                <Icon size={15} aria-hidden /> {label}
              </button>
            ))}
          </div>
          <form
            className="flex w-full flex-wrap items-end gap-2"
            onSubmit={(e: FormEvent<HTMLFormElement>) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              void load({ ...query, q: String(f.get("q") ?? "").trim(), category: String(f.get("category") ?? ""), days: Number(f.get("days") ?? 7), shorts: f.get("shorts") === "on", refresh: false });
            }}
          >
            {query.mode === "popular" ? (
              <label className="space-y-1 text-xs text-muted">
                <span className="block">Danh mục</span>
                <select name="category" defaultValue={query.category} className="rounded-full bg-surface-2 px-3 py-2 text-sm text-text">
                  {o.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.label}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <>
                <label className="min-w-[180px] flex-1 space-y-1 text-xs text-muted">
                  <span className="block">Từ khoá / ngách</span>
                  <input name="q" required defaultValue={query.q} maxLength={100} placeholder="vd: mẹo nhà bếp, đồ gia dụng" className="w-full rounded-full bg-surface-2 px-4 py-2 text-sm text-text outline-none focus-visible:ring-2 focus-visible:ring-primary" />
                </label>
                <label className="space-y-1 text-xs text-muted">
                  <span className="block">Đăng trong</span>
                  <select name="days" defaultValue={query.days} className="rounded-full bg-surface-2 px-3 py-2 text-sm text-text">
                    <option value={1}>24 giờ</option>
                    <option value={3}>3 ngày</option>
                    <option value={7}>7 ngày</option>
                    <option value={30}>30 ngày</option>
                  </select>
                </label>
              </>
            )}
            <label className="flex items-center gap-2 whitespace-nowrap py-2 text-sm">
              <input type="checkbox" name="shorts" defaultChecked={query.shorts} /> Chỉ video ngắn (≤ 60 giây)
            </label>
            <Button type="submit" variant="primary" disabled={loading} className="whitespace-nowrap">
              {loading ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Search size={15} aria-hidden />} Xem xu hướng
            </Button>
          </form>
        </div>
        <div className="mt-4 space-y-1">
          <div className="flex flex-wrap justify-between gap-2 text-xs text-muted">
            <span>
              Hạn mức YouTube hôm nay: {o.units_today.toLocaleString("vi-VN")} / {o.daily_quota.toLocaleString("vi-VN")} đơn vị
            </span>
            <span>
              Thịnh hành tốn {o.cost.popular} · tìm từ khoá tốn {o.cost.search} · kết quả giữ {o.cache_hours} giờ
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface-2" role="meter" aria-label="Hạn mức YouTube đã dùng" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-full ${pct > 80 ? "bg-danger" : "bg-primary"}`} style={{ width: `${pct}%` }} />
          </div>
        </div>
      </Card>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <div className="rounded-2xl border border-border bg-surface-2/50 p-4 text-sm">
          Bấm <b>Phân tích</b>: Gemini xem video và lưu cấu trúc vào <Link href="/references" className="underline">Video mẫu</Link>. Từ đó <b>Làm video từ mẫu</b> (xoay mới hoặc áp cho sản phẩm, với nhân vật / phong cách bạn chọn) — lời luôn viết mới, không chép. Lái tự động cũng lấy các mẫu đã phân tích làm chủ đề.
        </div>
        <Link href="/products?sort=sales&top=1" className="flex min-w-0 items-center gap-3 rounded-2xl border border-border bg-surface p-4 hover:border-primary/60">
          <ShoppingBag size={20} className="shrink-0 text-primary" aria-hidden />
          <span className="min-w-0">
            <span className="block text-sm font-semibold">Sản phẩm Shopee đang bán chạy</span>
            <span className="block text-xs text-muted">Shopee Affiliate Open API, xếp theo lượt bán (cần tài khoản đã duyệt).</span>
          </span>
        </Link>
        <Link href="/research" className="flex min-w-0 items-center gap-3 rounded-2xl border border-border bg-surface p-4 hover:border-primary/60">
          <Microscope size={20} className="shrink-0 text-primary" aria-hidden />
          <span className="min-w-0">
            <span className="block text-sm font-semibold">Nghiên cứu sâu</span>
            <span className="block text-xs text-muted">Quét ngách, phân tích và so sánh kênh, từ khoá, bình luận, chấm kịch bản.</span>
          </span>
        </Link>
      </div>

      {error && <Notice kind="error">{error}</Notice>}
      {result && (
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
          <span>
            {result.items.length} video · lấy lúc {new Date(result.fetched_at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
            {result.cached ? " (đã lưu, không tốn hạn mức)" : ` · tốn ${result.units_used} đơn vị`} · xếp theo lượt xem mỗi giờ
          </span>
          <button type="button" disabled={loading} onClick={() => void load({ ...query, refresh: true })} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-surface-2 px-3 py-1.5 text-text hover:text-primary disabled:opacity-50">
            <RefreshCw size={13} aria-hidden /> Làm mới
          </button>
        </div>
      )}
      {!result && !loading && !error && (
        <Card>
          <EmptyState icon={Flame} title="Chọn nguồn rồi bấm “Xem xu hướng”" description="Thịnh hành VN lấy bảng video hot hôm nay của YouTube. Tìm theo từ khoá cho ra video nhiều lượt xem nhất trong ngách của bạn." />
        </Card>
      )}
      {result && result.items.length === 0 && <p className="rounded-2xl bg-surface-2/50 p-4 text-sm text-muted">Không có video ngắn nào khớp. Bỏ chọn “Chỉ video ngắn” hoặc đổi từ khoá.</p>}
      {result && result.items.length > 0 && (
        <ul aria-label="Video xu hướng" className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {result.items.map((v, i) => {
            const a = analysis[v.video_id];
            return (
              <li key={v.video_id} className="flex min-w-0 flex-col overflow-hidden rounded-3xl border border-border bg-surface">
                <a href={v.url} target="_blank" rel="noopener noreferrer" className="relative block aspect-video bg-black">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {v.thumb_url ? <img src={v.thumb_url} alt="" loading="lazy" className="size-full object-cover" /> : null}
                  <span className="absolute left-2 top-2 rounded-full bg-black/70 px-2 py-0.5 text-[11px] font-semibold text-white">#{i + 1}</span>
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
                    <div className="rounded-xl bg-surface-2/60 px-1 py-1.5">
                      <dt className="text-muted">Lượt xem</dt>
                      <dd className="font-semibold">{num(v.views)}</dd>
                    </div>
                    <div className="rounded-xl bg-primary/10 px-1 py-1.5">
                      <dt className="text-muted">Xem/giờ</dt>
                      <dd className="font-semibold text-primary">{num(v.views_per_hour)}</dd>
                    </div>
                    <div className="rounded-xl bg-surface-2/60 px-1 py-1.5">
                      <dt className="text-muted">Thích</dt>
                      <dd className="font-semibold">{num(v.likes)}</dd>
                    </div>
                  </dl>
                  <div className="mt-auto space-y-2 pt-1">
                    {!a || a.state === "error" ? (
                      <div className="flex gap-2">
                        <Button variant="primary" className="flex-1 justify-center" onClick={() => void analyze(v)} aria-label={`Phân tích ${v.title}`}>
                          <BookOpenCheck size={15} aria-hidden /> Phân tích
                        </Button>
                        <a href={v.url} target="_blank" rel="noopener noreferrer" aria-label={`Mở ${v.title} trên YouTube`} className="grid size-9 shrink-0 place-items-center rounded-full bg-surface-2 text-muted hover:text-primary">
                          <ExternalLink size={15} aria-hidden />
                        </a>
                      </div>
                    ) : a.state === "busy" ? (
                      <p className="inline-flex items-center gap-2 text-xs text-muted">
                        <Loader2 size={14} className="animate-spin" aria-hidden /> Gemini đang xem video… (chạy nền, có thể chuyển trang)
                      </p>
                    ) : a.state === "done" ? (
                      <div className="grid grid-cols-2 gap-2">
                        <Link href={createFromRef(a.refId)} className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-primary px-3 py-2 text-xs font-semibold text-on-accent">
                          <Repeat2 size={14} aria-hidden /> Làm video từ mẫu
                        </Link>
                        <Link href={`/references?ref=${a.refId}&mode=structure`} className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-surface-2 px-3 py-2 text-xs hover:text-primary">
                          <Wand2 size={14} aria-hidden /> Xem phân tích
                        </Link>
                      </div>
                    ) : (
                      <p className="text-xs text-amber">
                        {a.message}{" "}
                        <Link href="/references" className="underline">
                          Dán lời thoại ở Video mẫu
                        </Link>
                      </p>
                    )}
                    {a?.state === "error" && <p className="text-xs text-danger">{a.message}</p>}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
