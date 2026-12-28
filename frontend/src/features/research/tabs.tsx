"use client";

import { Gauge, Loader2, MessageSquareText, Microscope, Search, Swords, Telescope, Users } from "lucide-react";
import { useState, type FormEvent } from "react";

import { Button, Card } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Feedback";
import { api } from "@/lib/api";
import type { ChannelReport, KeywordReport, NicheChannel, OutlierVideo, ResearchMeta, ResearchOptions, ResearchVideo, ScriptScoreResult, VideoInsight } from "@/lib/types";

import { ScoreReport } from "./ScriptScore";
import { AddIdeas, Bars, Cost, errText, field, grid, MetaLine, num, selectCls, Stat, VideoCard } from "./parts";

/** Chạy một lệnh nghiên cứu: trạng thái bận / lỗi / kết quả. */
function useRun<T>(onDone: () => void) {
  const [data, setData] = useState<T | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function run(fn: () => Promise<T>) {
    setBusy(true);
    setError(null);
    try {
      setData(await fn());
      onDone();
    } catch (e) {
      setError(errText(e));
    } finally {
      setBusy(false);
    }
  }
  return { data, setData, busy, error, run };
}

function Submit({ busy, units, children }: { busy: boolean; units?: number; children: React.ReactNode }) {
  return (
    <Button type="submit" variant="primary" disabled={busy} className="whitespace-nowrap">
      {busy ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Search size={15} aria-hidden />} {children} {units !== undefined && <Cost units={units} />}
    </Button>
  );
}

function Days({ name = "days", def = 7, opts = [1, 7, 30, 90] }: { name?: string; def?: number; opts?: number[] }) {
  return (
    <label className="space-y-1 text-xs text-muted">
      <span className="block">Đăng trong</span>
      <select name={name} defaultValue={def} className={selectCls}>
        {opts.map((d) => (
          <option key={d} value={d}>
            {d === 1 ? "24 giờ" : `${d} ngày`}
          </option>
        ))}
      </select>
    </label>
  );
}

function Shorts({ def = true }: { def?: boolean }) {
  return (
    <label className="flex items-center gap-2 whitespace-nowrap py-2 text-sm">
      <input type="checkbox" name="shorts" defaultChecked={def} /> Chỉ video ngắn
    </label>
  );
}

function Keyword({ def = "" }: { def?: string }) {
  return (
    <label className="min-w-[180px] flex-1 space-y-1 text-xs text-muted">
      <span className="block">Từ khoá / ngách</span>
      <input name="q" required defaultValue={def} maxLength={100} placeholder="vd: mẹo nhà bếp, đồ gia dụng" className={field} />
    </label>
  );
}

const fd = (e: FormEvent<HTMLFormElement>) => {
  e.preventDefault();
  return new FormData(e.currentTarget);
};
const formCls = "flex w-full flex-wrap items-end gap-2";

// ---------------------------------------------------------------- 1. video nhiều view

export function VideosTab({ o, onUsed }: { o: ResearchOptions; onUsed: () => void }) {
  const r = useRun<{ items: ResearchVideo[]; total_results: number } & ResearchMeta>(onUsed);
  const [q, setQ] = useState({ q: "", days: 7, shorts: true, sort: "views" });
  const go = (x: typeof q, refresh = false) => {
    setQ(x);
    void r.run(() => api.researchVideos(x.q, x.days, x.shorts, x.sort, refresh));
  };
  return (
    <div className="space-y-4">
      <Card>
        <form
          className={formCls}
          onSubmit={(e) => {
            const f = fd(e);
            go({ q: String(f.get("q")).trim(), days: Number(f.get("days")), shorts: f.get("shorts") === "on", sort: String(f.get("sort")) });
          }}
        >
          <Keyword def={q.q} />
          <Days def={q.days} />
          <label className="space-y-1 text-xs text-muted">
            <span className="block">Xếp theo</span>
            <select name="sort" defaultValue={q.sort} className={selectCls}>
              <option value="views">Lượt xem</option>
              <option value="views_per_hour">Xem mỗi giờ</option>
              <option value="engagement">Tỉ lệ tương tác</option>
            </select>
          </label>
          <Shorts def={q.shorts} />
          <Submit busy={r.busy} units={o.cost.videos}>
            Tìm video
          </Submit>
        </form>
      </Card>
      {r.error && <Notice kind="error">{r.error}</Notice>}
      {r.data && (
        <>
          <MetaLine meta={r.data} busy={r.busy} onRefresh={() => go(q, true)} />
          {r.data.items.length === 0 ? (
            <p className="rounded-2xl bg-surface-2/50 p-4 text-sm text-muted">Không có video nào khớp. Thử bỏ “Chỉ video ngắn” hoặc đổi từ khoá.</p>
          ) : (
            <ul aria-label="Video nhiều lượt xem" className={grid}>
              {r.data.items.map((v, i) => (
                <VideoCard key={v.video_id} v={v} rank={i + 1} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- 2. quét ngách

const SUBS: [string, number, number][] = [
  ["Dưới 10 N sub", 0, 10_000],
  ["Dưới 100 N sub", 0, 100_000],
  ["10 N – 500 N sub", 10_000, 500_000],
  ["Mọi kênh", 0, 1_000_000_000],
];

export function NicheTab({ o, onUsed }: { o: ResearchOptions; onUsed: () => void }) {
  const r = useRun<{ keyword: string; videos: OutlierVideo[]; channels: NicheChannel[] } & ResearchMeta>(onUsed);
  const [q, setQ] = useState({ q: "", days: 30, shorts: true, subs: 1 });
  const go = (x: typeof q, refresh = false) => {
    setQ(x);
    const [, min, max] = SUBS[x.subs];
    void r.run(() => api.researchNiche(x.q, x.days, x.shorts, min, max, refresh));
  };
  return (
    <div className="space-y-4">
      <Card>
        <p className="mb-3 text-sm text-muted">Tìm kênh nhỏ có video vượt xa số người đăng ký — dấu hiệu chủ đề đang “ăn” mà chưa nhiều người làm.</p>
        <form
          className={formCls}
          onSubmit={(e) => {
            const f = fd(e);
            go({ q: String(f.get("q")).trim(), days: Number(f.get("days")), shorts: f.get("shorts") === "on", subs: Number(f.get("subs")) });
          }}
        >
          <Keyword def={q.q} />
          <Days def={q.days} opts={[7, 30, 90]} />
          <label className="space-y-1 text-xs text-muted">
            <span className="block">Cỡ kênh</span>
            <select name="subs" defaultValue={q.subs} className={selectCls}>
              {SUBS.map(([l], i) => (
                <option key={l} value={i}>
                  {l}
                </option>
              ))}
            </select>
          </label>
          <Shorts def={q.shorts} />
          <Submit busy={r.busy} units={o.cost.niche}>
            Quét ngách
          </Submit>
        </form>
      </Card>
      {r.error && <Notice kind="error">{r.error}</Notice>}
      {r.data && (
        <>
          <MetaLine meta={r.data} busy={r.busy} onRefresh={() => go(q, true)} />
          {r.data.channels.length === 0 ? (
            <p className="rounded-2xl bg-surface-2/50 p-4 text-sm text-muted">Không thấy kênh nhỏ nào nổi bật. Thử “Mọi kênh” hoặc khoảng thời gian dài hơn.</p>
          ) : (
            <Card>
              <h3 className="mb-2 text-sm font-semibold">Kênh nổi bật trong ngách</h3>
              <div className="overflow-x-auto">
                <table className="w-full text-sm sm:min-w-[560px]">
                  <thead className="text-left text-xs text-muted">
                    <tr>
                      <th className="py-1 pr-2 font-normal">Kênh</th>
                      <th className="py-1 pr-2 text-right font-normal">Sub</th>
                      <th className="hidden py-1 pr-2 text-right sm:table-cell font-normal">Video trúng</th>
                      <th className="hidden py-1 pr-2 text-right sm:table-cell font-normal">View cao nhất</th>
                      <th className="py-1 text-right font-normal">View / sub</th>
                    </tr>
                  </thead>
                  <tbody>
                    {r.data.channels.map((c) => (
                      <tr key={c.channel_id} className="border-t border-border">
                        <td className="max-w-[140px] truncate py-2 pr-2 sm:max-w-[220px]">
                          <a href={c.url} target="_blank" rel="noopener noreferrer" className="hover:text-primary">
                            {c.title}
                          </a>
                        </td>
                        <td className="py-2 pr-2 text-right">{num(c.subscribers)}</td>
                        <td className="hidden py-2 pr-2 text-right sm:table-cell">{c.hits}</td>
                        <td className="hidden py-2 pr-2 text-right sm:table-cell">{num(c.best_views)}</td>
                        <td className="py-2 text-right font-semibold text-primary">×{c.best_ratio.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
          {r.data.videos.length > 0 && (
            <ul aria-label="Video vượt số người đăng ký" className={grid}>
              {r.data.videos.map((v) => (
                <VideoCard key={v.video_id} v={v} extra={<p className="text-xs">Kênh {num(v.subscribers)} sub · <b className="text-primary">×{v.ratio.toLocaleString("vi-VN", { maximumFractionDigits: 1 })}</b> lượt xem so với sub</p>} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- 3. kênh

const HOURS = Array.from({ length: 24 }, (_, h) => `${h}h`);

export function ChannelSummary({ rep }: { rep: ChannelReport }) {
  const c = rep.channel;
  return (
    <div className="space-y-4">
      <div className="flex min-w-0 items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {c.thumb_url ? <img src={c.thumb_url} alt="" className="size-12 shrink-0 rounded-full" /> : null}
        <div className="min-w-0">
          <a href={c.url} target="_blank" rel="noopener noreferrer" className="block truncate font-semibold hover:text-primary">
            {c.title}
          </a>
          <p className="truncate text-xs text-muted">
            {c.hidden_subs ? "Ẩn số sub" : `${num(c.subscribers)} người đăng ký`} · {num(c.videos)} video · {num(c.views)} lượt xem
          </p>
        </div>
      </div>
      <dl className="grid grid-cols-2 gap-2 text-center text-xs sm:grid-cols-3 lg:grid-cols-6">
        <Stat label="View trung vị" value={num(rep.median_views)} accent />
        <Stat label="Video/tuần" value={rep.uploads_per_week.toLocaleString("vi-VN")} />
        <Stat label="Tương tác TB" value={`${rep.avg_engagement.toLocaleString("vi-VN")}%`} />
        <Stat label="Tỉ lệ Shorts" value={`${rep.shorts_share}%`} />
        <Stat label="Shorts dài TB" value={rep.avg_short_seconds ? `${rep.avg_short_seconds}s` : "—"} />
        <Stat label="View / sub" value={rep.views_per_sub === null ? "—" : `×${rep.views_per_sub.toLocaleString("vi-VN")}`} />
      </dl>
      <div className="grid gap-4 md:grid-cols-[2fr_1fr]">
        <Bars label="Giờ hay đăng (giờ Việt Nam)" values={rep.hours_vn} labels={HOURS} highlight={rep.best_hours_vn} />
        <Bars label="Ngày hay đăng" values={rep.weekdays_vn} labels={rep.weekday_labels} highlight={[rep.weekday_labels.indexOf(rep.best_weekday)]} />
      </div>
      {rep.best_hours_vn.length > 0 && (
        <p className="text-sm">
          Hay đăng lúc <b>{rep.best_hours_vn.map((h) => `${h}h`).join(", ")}</b>, nhiều nhất vào <b>{rep.best_weekday}</b> (từ {rep.sample} video gần nhất).
        </p>
      )}
      <div className="rounded-2xl bg-surface-2/50 p-3 text-sm">
        <p className="text-xs font-semibold text-muted">Khán giả — {rep.audience_estimate.label.toLowerCase()}</p>
        <ul className="ml-4 list-disc">
          {rep.audience_estimate.hints.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
        <p className="mt-1 text-xs text-muted">{rep.audience_estimate.note}</p>
      </div>
    </div>
  );
}

export function ChannelTab({ o, onUsed }: { o: ResearchOptions; onUsed: () => void }) {
  const r = useRun<ChannelReport & ResearchMeta>(onUsed);
  const [ref, setRef] = useState("");
  return (
    <div className="space-y-4">
      <Card>
        <form
          className={formCls}
          onSubmit={(e) => {
            const v = String(fd(e).get("ref")).trim();
            setRef(v);
            void r.run(() => api.researchChannel(v));
          }}
        >
          <label className="min-w-[220px] flex-1 space-y-1 text-xs text-muted">
            <span className="block">Link kênh, @tên hoặc ID kênh</span>
            <input name="ref" required minLength={3} defaultValue={ref} placeholder="vd: https://youtube.com/@tenkenh" className={field} />
          </label>
          <Submit busy={r.busy} units={o.cost.channel}>
            Phân tích kênh
          </Submit>
        </form>
      </Card>
      {r.error && <Notice kind="error">{r.error}</Notice>}
      {r.data && (
        <>
          <MetaLine meta={r.data} busy={r.busy} onRefresh={() => void r.run(() => api.researchChannel(ref, true))} />
          <Card>
            <ChannelSummary rep={r.data} />
          </Card>
          {r.data.top_videos.length > 0 && (
            <>
              <h3 className="text-sm font-semibold">Video nhiều view nhất gần đây</h3>
              <ul aria-label="Video hàng đầu của kênh" className={grid}>
                {r.data.top_videos.map((v, i) => (
                  <VideoCard key={v.video_id} v={v} rank={i + 1} />
                ))}
              </ul>
            </>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- 4. so sánh

export function CompareTab({ o, onUsed }: { o: ResearchOptions; onUsed: () => void }) {
  const r = useRun<{ channels: ChannelReport[] } & ResearchMeta>(onUsed);
  const [refs, setRefs] = useState(["", "", "", ""]);
  const filled = refs.map((x) => x.trim()).filter(Boolean);
  const rows: [string, (c: ChannelReport) => number, (n: number) => string][] = [
    ["Người đăng ký", (c) => c.channel.subscribers, num],
    ["View trung vị", (c) => c.median_views, num],
    ["Video / tuần", (c) => c.uploads_per_week, (n) => n.toLocaleString("vi-VN")],
    ["Tương tác TB", (c) => c.avg_engagement, (n) => `${n.toLocaleString("vi-VN")}%`],
    ["Tỉ lệ Shorts", (c) => c.shorts_share, (n) => `${n}%`],
    ["View / sub", (c) => c.views_per_sub ?? 0, (n) => `×${n.toLocaleString("vi-VN")}`],
  ];
  return (
    <div className="space-y-4">
      <Card>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void r.run(() => api.researchCompare(filled));
          }}
        >
          <div className="grid gap-2 sm:grid-cols-2">
            {refs.map((v, i) => (
              <input
                key={i}
                aria-label={`Kênh ${i + 1}`}
                value={v}
                onChange={(e) => setRefs((all) => all.map((x, j) => (j === i ? e.target.value : x)))}
                placeholder={`Kênh ${i + 1}: link, @tên hoặc ID${i >= 2 ? " (không bắt buộc)" : ""}`}
                className={field}
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" variant="primary" disabled={r.busy || filled.length < 2} className="whitespace-nowrap">
              {r.busy ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Swords size={15} aria-hidden />} So sánh {filled.length >= 2 && <Cost units={o.cost.compare_each * filled.length} />}
            </Button>
            <span className="text-xs text-muted">Từ 2 tới 4 kênh. Kênh đã xem trong 12 giờ không tốn thêm.</span>
          </div>
        </form>
      </Card>
      {r.error && <Notice kind="error">{r.error}</Notice>}
      {r.data && (
        <>
          <MetaLine meta={r.data} />
          <Card>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-sm" aria-label="So sánh kênh">
                <thead>
                  <tr className="text-left">
                    <th className="py-1 pr-2 text-xs font-normal text-muted">Chỉ số</th>
                    {r.data.channels.map((c) => (
                      <th key={c.channel.channel_id} className="max-w-[160px] truncate py-1 pr-2 font-semibold">
                        {c.channel.title}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(([label, get, fmt]) => {
                    const vals = r.data!.channels.map(get);
                    const best = Math.max(...vals);
                    return (
                      <tr key={label} className="border-t border-border">
                        <td className="py-2 pr-2 text-xs text-muted">{label}</td>
                        {r.data!.channels.map((c, i) => (
                          <td key={c.channel.channel_id} className="py-2 pr-2">
                            <span className={vals[i] === best && best > 0 ? "font-semibold text-primary" : ""}>{fmt(vals[i])}</span>
                            <div className="mt-1 h-1 rounded-full bg-surface-2">
                              <div className="h-full rounded-full bg-primary/60" style={{ width: `${best ? (vals[i] / best) * 100 : 0}%` }} />
                            </div>
                          </td>
                        ))}
                      </tr>
                    );
                  })}
                  <tr className="border-t border-border">
                    <td className="py-2 pr-2 text-xs text-muted">Giờ hay đăng</td>
                    {r.data.channels.map((c) => (
                      <td key={c.channel.channel_id} className="py-2 pr-2">
                        {c.best_hours_vn.map((h) => `${h}h`).join(", ") || "—"} · {c.best_weekday || "—"}
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </Card>
          <div className="grid gap-4 md:grid-cols-2">
            {r.data.channels.map((c) => (
              <Card key={c.channel.channel_id}>
                <p className="mb-2 truncate text-sm font-semibold">{c.channel.title}</p>
                <Bars label="Giờ hay đăng (giờ VN)" values={c.hours_vn} labels={HOURS} highlight={c.best_hours_vn} />
              </Card>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- 5. từ khoá

export function KeywordTab({ o, onUsed }: { o: ResearchOptions; onUsed: () => void }) {
  const r = useRun<KeywordReport & ResearchMeta>(onUsed);
  const [q, setQ] = useState({ q: "", days: 30, shorts: true });
  const go = (x: typeof q, refresh = false) => {
    setQ(x);
    void r.run(() => api.researchKeyword(x.q, x.days, x.shorts, refresh));
  };
  const d = r.data;
  const level = d ? { thấp: "text-green", vừa: "text-amber", cao: "text-danger" }[d.competition_level] : "";
  return (
    <div className="space-y-4">
      <Card>
        <form
          className={formCls}
          onSubmit={(e) => {
            const f = fd(e);
            go({ q: String(f.get("q")).trim(), days: Number(f.get("days")), shorts: f.get("shorts") === "on" });
          }}
        >
          <Keyword def={q.q} />
          <Days def={q.days} opts={[7, 30, 90]} />
          <Shorts def={q.shorts} />
          <Submit busy={r.busy} units={o.cost.keyword}>
            Nghiên cứu từ khoá
          </Submit>
        </form>
      </Card>
      {r.error && <Notice kind="error">{r.error}</Notice>}
      {d && (
        <>
          <MetaLine meta={d} busy={r.busy} onRefresh={() => go(q, true)} />
          <Card>
            <p className="mb-3 text-xs text-muted">{d.label} ({d.sample} video đứng đầu, {d.days} ngày qua). Không phải số tìm kiếm thật của Google.</p>
            <dl className="grid grid-cols-2 gap-2 text-center text-xs sm:grid-cols-4">
              <Stat label="Điểm cơ hội" value={`${d.opportunity}/100`} accent />
              <Stat label="Xem mỗi ngày (trung vị)" value={num(d.demand_views_per_day_median)} />
              <Stat label="Tổng xem/ngày của top" value={num(d.demand_views_per_day_sum)} />
              <Stat label="Số kết quả" value={num(d.total_results)} />
            </dl>
            <p className="mt-3 text-sm">
              Cạnh tranh <b className={level}>{d.competition_level}</b> ({d.competition}/100): kênh đứng đầu có trung vị {num(d.median_subs_top)} sub, {d.big_channels_in_top} kênh trên 100 N sub, video top khoảng {d.median_age_days.toLocaleString("vi-VN")} ngày tuổi.
            </p>
            <div className="mt-3">
              <AddIdeas topics={[d.keyword]} source={`từ khoá ${d.keyword}`} />
            </div>
          </Card>
          {d.top_videos.length > 0 && (
            <ul aria-label="Video đứng đầu từ khoá" className={grid}>
              {d.top_videos.map((v, i) => (
                <VideoCard key={v.video_id} v={v} rank={i + 1} />
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- 7. video: bình luận, tag, ảnh

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div className="min-w-0">
      <p className="text-xs font-semibold text-muted">{title}</p>
      <ul className="ml-4 list-disc text-sm">
        {items.map((x) => (
          <li key={x}>{x}</li>
        ))}
      </ul>
    </div>
  );
}

export function VideoTab({ o, onUsed, initial = "" }: { o: ResearchOptions; onUsed: () => void; initial?: string }) {
  const r = useRun<VideoInsight & ResearchMeta>(onUsed);
  const [ref, setRef] = useState(initial);
  const d = r.data;
  return (
    <div className="space-y-4">
      <Card>
        <form
          className={formCls}
          onSubmit={(e) => {
            const v = String(fd(e).get("ref")).trim();
            setRef(v);
            void r.run(() => api.researchVideo(v));
          }}
        >
          <label className="min-w-[220px] flex-1 space-y-1 text-xs text-muted">
            <span className="block">Link video YouTube</span>
            <input name="ref" required minLength={11} defaultValue={ref} placeholder="vd: https://youtube.com/shorts/…" className={field} />
          </label>
          <Submit busy={r.busy} units={o.cost.video}>
            Phân tích video
          </Submit>
        </form>
        {!o.ai && <p className="mt-2 text-xs text-amber">Chưa có khoá AI: chỉ xem được số liệu, tag và bình luận; thêm khoá Gemini để AI tóm tắt.</p>}
      </Card>
      {r.error && <Notice kind="error">{r.error}</Notice>}
      {d && (
        <>
          <MetaLine meta={d} busy={r.busy} onRefresh={() => void r.run(() => api.researchVideo(ref, true))} />
          <div className="grid gap-4 lg:grid-cols-[minmax(260px,340px)_1fr]">
            <ul className="grid self-start">
              <VideoCard v={d.video} />
            </ul>
            <div className="min-w-0 space-y-4">
              {d.ai_note && <Notice kind="error">{d.ai_note}</Notice>}
              {d.comment_insight && (
                <Card>
                  <h3 className="mb-2 text-sm font-semibold">Người xem nói gì (AI tóm tắt {d.comments.length} bình luận hàng đầu)</h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <List title="Thích" items={d.comment_insight.liked} />
                    <List title="Hay hỏi" items={d.comment_insight.questions} />
                    <List title="Phàn nàn" items={d.comment_insight.complaints} />
                    <List title="Ý tưởng video mới" items={d.comment_insight.ideas} />
                  </div>
                  <div className="mt-3">
                    <AddIdeas topics={d.comment_insight.ideas} source={d.video.title} label="Đưa ý tưởng vào Lái tự động" />
                  </div>
                </Card>
              )}
              {d.thumbnail && (
                <Card>
                  <h3 className="mb-2 text-sm font-semibold">Ảnh thu nhỏ</h3>
                  <p className="text-sm">
                    {d.thumbnail.text_on_image ? <>Chữ trên ảnh: “{d.thumbnail.text_on_image}”. </> : "Không có chữ. "}
                    {d.thumbnail.has_face ? `Có khuôn mặt${d.thumbnail.emotion ? ` (${d.thumbnail.emotion})` : ""}. ` : "Không có khuôn mặt. "}
                    {d.thumbnail.colors.length > 0 && `Màu: ${d.thumbnail.colors.join(", ")}. `}
                    {d.thumbnail.contrast && `Tương phản: ${d.thumbnail.contrast}.`}
                  </p>
                  {d.thumbnail.why_clicks && <p className="mt-1 text-sm text-muted">{d.thumbnail.why_clicks}</p>}
                  <div className="mt-2">
                    <List title="Kênh Vẹt học được gì" items={d.thumbnail.tips_for_us} />
                  </div>
                </Card>
              )}
              {d.tags.length > 0 && (
                <Card>
                  <h3 className="mb-2 text-sm font-semibold">Thẻ tag ({d.tags.length})</h3>
                  <div className="flex flex-wrap gap-1.5">
                    {d.tags.map((t) => (
                      <span key={t} className="max-w-full truncate rounded-full bg-surface-2 px-2.5 py-1 text-xs">
                        {t}
                      </span>
                    ))}
                  </div>
                </Card>
              )}
              {d.comments.length > 0 && (
                <Card>
                  <h3 className="mb-2 text-sm font-semibold">Bình luận nổi bật</h3>
                  <ul className="space-y-2 text-sm">
                    {d.comments.slice(0, 8).map((c, i) => (
                      <li key={i} className="flex gap-2">
                        <span className="shrink-0 text-xs text-muted">{num(c.likes)} ♥</span>
                        <span className="min-w-0 break-words">{c.text}</span>
                      </li>
                    ))}
                  </ul>
                </Card>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- 6. chấm điểm

export function ScoreTab({ o }: { o: ResearchOptions }) {
  const [text, setText] = useState("");
  const [title, setTitle] = useState("");
  const r = useRun<ScriptScoreResult>(() => undefined);
  return (
    <div className="space-y-4">
      <Card>
        <form
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            void r.run(() => api.scoreScript({ script: text, title }));
          }}
        >
          <input aria-label="Chủ đề" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Chủ đề / tiêu đề (không bắt buộc)" className={field} />
          <textarea aria-label="Kịch bản cần chấm" required minLength={20} rows={7} value={text} onChange={(e) => setText(e.target.value)} placeholder="Dán kịch bản, mỗi dòng một câu. Có thể dán lời thoại video YouTube để học vì sao nó giữ chân người xem." className="w-full rounded-2xl bg-surface-2 px-4 py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary" />
          <div className="flex flex-wrap items-center gap-2">
            <Button type="submit" variant="primary" disabled={r.busy || !o.ai || text.trim().length < 20} className="whitespace-nowrap">
              {r.busy ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Gauge size={15} aria-hidden />} Chấm điểm
            </Button>
            <span className="text-xs text-muted">{o.ai ? "Không tốn hạn mức YouTube, tốn một lượt AI." : "Cần khoá Gemini hoặc Claude (Cài đặt → Kết nối)."}</span>
          </div>
        </form>
      </Card>
      {r.error && <Notice kind="error">{r.error}</Notice>}
      {r.data && (
        <Card>
          <ScoreReport r={r.data} onUseHook={(h) => setText((t) => [h, ...t.split("\n").slice(1)].join("\n"))} />
        </Card>
      )}
    </div>
  );
}

export const TABS = [
  { id: "videos", label: "Video nhiều view", icon: Search },
  { id: "niche", label: "Quét ngách", icon: Telescope },
  { id: "channel", label: "Phân tích kênh", icon: Users },
  { id: "compare", label: "So sánh kênh", icon: Swords },
  { id: "keyword", label: "Từ khoá", icon: Microscope },
  { id: "video", label: "Bình luận, tag, ảnh", icon: MessageSquareText },
  { id: "score", label: "Chấm kịch bản", icon: Gauge },
] as const;
