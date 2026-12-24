"use client";

import {
  CalendarClock,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ExternalLink,
  List,
  MessageSquareText,
  Pause,
  Play,
  Send,
  TriangleAlert,
  Undo2,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/Feedback";
import { LoadError, PageSkeleton } from "@/components/ui/PageState";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/Toast";
import { api, ApiError } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import type { QueueData, QueueItem } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { fromVnInput, scheduleWarnings, toVnInput, vnDayKey, vnSlotLabel, vnTime } from "./time";

const btn = "inline-flex cursor-pointer items-center gap-1.5 rounded-full px-4 py-2 text-sm font-medium transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70 disabled:cursor-not-allowed disabled:opacity-50";
const ghost = `${btn} border border-surface-2 bg-surface-2 hover:brightness-125`;
const primary = `${btn} bg-primary font-semibold text-on-accent hover:brightness-95`;
const field = "rounded-2xl border border-surface-2 bg-surface-2 px-3 py-2 text-sm outline-none transition focus-visible:border-primary/70 focus-visible:ring-2 focus-visible:ring-primary/20";

type Run = (fn: () => Promise<unknown>, ok?: string) => Promise<boolean>;

function takenTimes(q: QueueData, exclude?: number): string[] {
  return [
    ...q.scheduled.filter((v) => v.id !== exclude && v.scheduled_at).map((v) => v.scheduled_at!),
    ...q.published.filter((v) => v.published_at).map((v) => v.published_at!),
  ];
}

function Thumb({ v }: { v: QueueItem }) {
  if (v.render_url)
    return <video src={v.render_url} controls preload="metadata" className="aspect-[9/16] w-28 shrink-0 rounded-2xl bg-black object-cover" aria-label={`Video ${v.title}`} />;
  return <div className="flex aspect-[9/16] w-28 shrink-0 items-center justify-center rounded-2xl bg-surface-2 text-xs text-muted">Chưa dựng</div>;
}

/** Caption (sửa được, không chứa link) + bình luận đầu tiên (link tiếp thị, chỉ video sản phẩm). */
function PostEditor({ v, run, locked }: { v: QueueItem; run: Run; locked?: boolean }) {
  const [text, setText] = useState(v.post.caption);
  const [editing, setEditing] = useState(false);
  return (
    <div className="space-y-3">
      <div>
        <div className="mb-1 flex items-center justify-between gap-2">
          <p className="text-xs font-semibold text-muted">Caption {v.post.edited && <span className="text-lilac">(đã sửa)</span>}</p>
          {!locked && !editing && (
            <button type="button" className="text-xs text-primary hover:underline" onClick={() => (setText(v.post.caption), setEditing(true))}>
              Sửa caption
            </button>
          )}
        </div>
        {editing ? (
          <div className="space-y-2">
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={5} maxLength={2200} aria-label={`Caption ${v.title}`} className={`${field} w-full`} />
            <p className="text-xs text-muted">Không dán link vào caption. Link tiếp thị tự đăng ở bình luận đầu tiên.</p>
            <div className="flex gap-2">
              <button
                type="button"
                className={primary}
                onClick={async () => (await run(() => api.editPost(v.id, text), "Đã lưu caption")) && setEditing(false)}
              >
                Lưu caption
              </button>
              {v.post.edited && (
                <button type="button" className={ghost} onClick={async () => (await run(() => api.editPost(v.id, null), "Đã dùng lại caption gợi ý")) && setEditing(false)}>
                  Dùng caption gợi ý
                </button>
              )}
              <button type="button" className={ghost} onClick={() => (setText(v.post.caption), setEditing(false))}>
                Huỷ
              </button>
            </div>
          </div>
        ) : (
          <p className="line-clamp-4 whitespace-pre-line rounded-2xl bg-surface-2/60 p-3 text-sm">{v.post.caption || <span className="text-muted">(trống)</span>}</p>
        )}
      </div>
      <div>
        <p className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-muted">
          <MessageSquareText size={13} /> Bình luận đầu tiên
        </p>
        {v.post.affiliate ? (
          v.post.first_comment ? (
            <p className="whitespace-pre-line break-all rounded-2xl bg-surface-2/60 p-3 text-sm">{v.post.first_comment}</p>
          ) : (
            <p className="text-sm text-danger">
              Sản phẩm chưa có link tiếp thị. <Link href="/products" className="underline">Thêm link ở trang Sản phẩm</Link>.
            </p>
          )
        ) : (
          <p className="text-sm text-muted">Video tự do: không bình luận link.</p>
        )}
      </div>
    </div>
  );
}

/** Chọn giờ đăng (giờ Việt Nam) + gợi ý khung giờ vàng + cảnh báo giới hạn. */
function SchedulePicker({ v, q, run, label }: { v: QueueItem; q: QueueData; run: Run; label: string }) {
  const initial = v.scheduled_at ? toVnInput(v.scheduled_at) : q.suggested_slots[0] ? toVnInput(q.suggested_slots[0]) : "";
  const [local, setLocal] = useState(initial);
  const warnings = scheduleWarnings(local, takenTimes(q, v.id), { perDay: q.posts_per_day, gapHours: q.min_gap_hours });
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <label className="text-xs font-semibold text-muted" htmlFor={`when-${v.id}`}>
          Giờ đăng (giờ VN)
        </label>
        <input id={`when-${v.id}`} type="datetime-local" value={local} onChange={(e) => setLocal(e.target.value)} className={field} />
        <button type="button" className={primary} disabled={!local} onClick={() => void run(() => api.scheduleVideo(v.id, fromVnInput(local)), "Đã lên lịch đăng")}>
          <CalendarClock size={15} /> {label}
        </button>
      </div>
      {q.suggested_slots.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5" aria-label="Khung giờ gợi ý">
          <span className="text-xs text-muted">Gợi ý:</span>
          {q.suggested_slots.slice(0, 4).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setLocal(toVnInput(s))}
              className={`rounded-full px-2.5 py-1 text-xs ${toVnInput(s) === local ? "bg-primary text-on-accent" : "bg-surface-2 hover:brightness-125"}`}
            >
              {vnSlotLabel(s)}
            </button>
          ))}
        </div>
      )}
      {warnings.map((w) => (
        <p key={w} className="flex items-start gap-1.5 text-xs text-amber">
          <TriangleAlert size={13} className="mt-0.5 shrink-0" /> {w}
        </p>
      ))}
    </div>
  );
}

function Section({ id, title, count, hint, children }: { id: string; title: string; count: number; hint: string; children: React.ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-24 space-y-3">
      <div className="flex flex-wrap items-baseline gap-2">
        <h2 id={`${id}-h`} className="text-lg font-semibold">
          {title} <span className="text-muted">({count})</span>
        </h2>
        <p className="text-sm text-muted">{hint}</p>
      </div>
      {children}
    </section>
  );
}

/** Lịch tháng: mỗi ngày liệt kê Reel đã hẹn / đã đăng (giờ VN). */
export function QueueCalendar({ q, now = new Date() }: { q: QueueData; now?: Date }) {
  const today = vnDayKey(now.toISOString());
  const [ym, setYm] = useState(() => today.slice(0, 7));
  const [y, m] = ym.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7; // tuần bắt đầu thứ Hai
  const items = [...q.scheduled.map((v) => ({ v, t: v.scheduled_at! })), ...q.published.map((v) => ({ v, t: v.published_at! }))].filter((x) => x.t);
  const byDay = new Map<string, typeof items>();
  for (const it of items) {
    const k = vnDayKey(it.t);
    byDay.set(k, [...(byDay.get(k) ?? []), it].sort((a, b) => a.t.localeCompare(b.t)));
  }
  const shift = (d: number) => {
    const dt = new Date(Date.UTC(y, m - 1 + d, 1));
    setYm(dt.toISOString().slice(0, 7));
  };
  return (
    <Card className="space-y-3">
      <div className="flex items-center justify-between">
        <button type="button" onClick={() => shift(-1)} aria-label="Tháng trước" className="rounded-full p-2 hover:bg-surface-2">
          <ChevronLeft size={18} />
        </button>
        <p className="font-semibold">
          Tháng {m}/{y}
        </p>
        <button type="button" onClick={() => shift(1)} aria-label="Tháng sau" className="rounded-full p-2 hover:bg-surface-2">
          <ChevronRight size={18} />
        </button>
      </div>
      <div className="grid grid-cols-7 gap-1 text-xs" role="grid" aria-label={`Lịch đăng tháng ${m}/${y}`}>
        {["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((d) => (
          <span key={d} className="pb-1 text-center text-muted">
            {d}
          </span>
        ))}
        {Array.from({ length: lead }, (_, i) => (
          <span key={`e${i}`} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const key = `${ym}-${String(i + 1).padStart(2, "0")}`;
          const list = byDay.get(key) ?? [];
          const full = list.length >= q.posts_per_day;
          return (
            <div key={key} role="gridcell" className={`min-h-[72px] rounded-xl p-1.5 ${key === today ? "ring-2 ring-primary" : ""} ${list.length ? "bg-surface-2" : "bg-surface-2/40"}`}>
              <div className="flex justify-between tabular-nums">
                <span className={key === today ? "font-bold text-primary" : key < today ? "text-muted" : ""}>{i + 1}</span>
                {list.length > 0 && <span className={full ? "text-amber" : "text-muted"}>{list.length}/{q.posts_per_day}</span>}
              </div>
              <ul className="mt-1 space-y-0.5">
                {list.map(({ v, t }) => (
                  <li key={v.id} className={`truncate rounded px-1 ${v.status === "published" ? "bg-green/20 text-green" : "bg-violet/20 text-violet"}`} title={`${vnTime(t)} ${v.title}`}>
                    {vnTime(t)} {v.title}
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
      <p className="text-xs text-muted">
        <span className="text-violet">■</span> Đã hẹn · <span className="text-green">■</span> Đã đăng · Đổi giờ ở chế độ Danh sách.
      </p>
    </Card>
  );
}

/** Hàng đợi đăng: duyệt → lên lịch → tự đăng. Gộp Hàng chờ duyệt + Lịch đăng. */
export function QueueView({ load = api.queue, focus }: { load?: () => Promise<QueueData>; focus?: number }) {
  const { data: q, error, loading, reload } = useApi(load);
  const toast = useToast();
  const [view, setView] = useState<"list" | "calendar">("list");
  const [rejecting, setRejecting] = useState<{ id: number; note: string } | null>(null);
  const [publishing, setPublishing] = useState<QueueItem | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!q || !focus) return;
    document.getElementById(`item-${focus}`)?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [q, focus]);

  const run: Run = async (fn, ok) => {
    setBusy(true);
    try {
      await fn();
      if (ok) toast({ kind: "success", title: ok });
      await reload();
      return true;
    } catch (e) {
      toast({ kind: "error", title: e instanceof ApiError ? e.message : "Có lỗi xảy ra" });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const counts = useMemo(
    () => (q ? { review: q.review.length, ready: q.ready.length, scheduled: q.scheduled.length, failed: q.failed.length } : null),
    [q],
  );

  if (error && !q) return <LoadError error={error} onRetry={reload} />;
  if (loading || !q || !counts) return <PageSkeleton cards={3} />;

  const ring = (id: number) => (id === focus ? "ring-2 ring-primary" : "");

  return (
    <div className="space-y-6">
      {!q.facebook.connected && (
        <div role="status" className="flex flex-wrap items-center gap-3 rounded-[24px] border border-amber/40 bg-amber/10 p-4 text-sm">
          <TriangleAlert size={18} className="shrink-0 text-amber" />
          <p className="min-w-[220px] flex-1">
            <b>Chưa kết nối Fanpage.</b> Bạn vẫn duyệt và lên lịch được, nhưng tới giờ video sẽ ở trạng thái “Chờ kết nối Fanpage”, không có gì được đăng.
          </p>
          <Link href="/settings?tab=connections#facebook" className={primary}>
            Kết nối Fanpage
          </Link>
        </div>
      )}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
          <div>
            <p className="text-xs text-muted">Hôm nay (giờ VN)</p>
            <p className="text-lg font-semibold">
              {q.today.used}/{q.today.limit} Reel
            </p>
          </div>
          <div>
            <p className="text-xs text-muted">Fanpage</p>
            <p className={`font-semibold ${q.facebook.connected ? "text-green" : "text-amber"}`}>{q.facebook.connected ? q.facebook.name || "Đã kết nối" : "Chưa kết nối"}</p>
          </div>
          <div>
            <p className="text-xs text-muted">Bộ hẹn giờ</p>
            <p className={`font-semibold ${q.paused ? "text-amber" : "text-mint"}`}>{q.paused ? "Đang tạm dừng" : "Đang chạy (kiểm tra mỗi 30 giây)"}</p>
          </div>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-1.5 text-sm">
              <span className="text-muted">Tối đa/ngày</span>
              <select aria-label="Số Reel tối đa mỗi ngày" value={q.posts_per_day} onChange={(e) => void run(() => api.queueSettings({ posts_per_day: Number(e.target.value) }), "Đã lưu giới hạn")} className={field}>
                {Array.from({ length: q.hard_cap }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1.5 text-sm">
              <span className="text-muted">Cách nhau</span>
              <select aria-label="Khoảng cách tối thiểu (giờ)" value={q.min_gap_hours} onChange={(e) => void run(() => api.queueSettings({ min_gap_hours: Number(e.target.value) }), "Đã lưu khoảng cách")} className={field}>
                {[0, 1, 2, 3, 4, 6].map((n) => (
                  <option key={n} value={n}>
                    {n} giờ
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className={ghost} disabled={busy} onClick={() => void run(() => api.queueSettings({ paused: !q.paused }), q.paused ? "Đã chạy lại hàng đợi" : "Đã tạm dừng hàng đợi")}>
              {q.paused ? <Play size={15} /> : <Pause size={15} />} {q.paused ? "Chạy lại" : "Tạm dừng"}
            </button>
          </div>
        </div>
        <p className="text-xs text-muted">
          Luật: chỉ đăng video đã duyệt · tối đa {q.hard_cap} Reel/ngày · link tiếp thị chỉ ở bình luận đầu tiên · tự thử lại khi lỗi mạng (tối đa 3 lần).
        </p>
      </Card>

      <div className="flex rounded-full border border-surface-2/80 bg-surface p-1" role="radiogroup" aria-label="Cách xem">
        {(
          [
            ["list", "Danh sách", List],
            ["calendar", "Lịch", CalendarDays],
          ] as const
        ).map(([k, label, Icon]) => (
          <button key={k} type="button" role="radio" aria-checked={view === k} onClick={() => setView(k)} className={`flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-full px-4 py-1.5 text-sm transition ${view === k ? "bg-primary font-semibold text-on-accent" : "text-muted hover:text-text"}`}>
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      {view === "calendar" ? (
        <QueueCalendar q={q} />
      ) : (
        <>
          <Section id="review" title="1. Chờ duyệt" count={counts.review} hint="Xem hết video rồi duyệt. Không duyệt thì không bao giờ được đăng.">
            {q.review.length === 0 ? (
              <Card>
                <EmptyState icon={ClipboardCheck} title="Không có video chờ duyệt" description="Video dựng xong sẽ hiện ở đây." />
              </Card>
            ) : (
              q.review.map((v) => (
                <Card key={v.id} className={ring(v.id)}>
                  <div id={`item-${v.id}`} className="flex flex-col gap-4 sm:flex-row">
                    <Thumb v={v} />
                    <div className="min-w-0 flex-1 space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/videos/${v.id}`} className="font-semibold hover:underline">
                          {v.title}
                        </Link>
                        <span className="text-xs text-muted">{v.product_name || "Nội dung tự do"}</span>
                      </div>
                      <PostEditor v={v} run={run} />
                      {rejecting?.id === v.id ? (
                        <div className="flex flex-wrap gap-2">
                          <input value={rejecting.note} onChange={(e) => setRejecting({ id: v.id, note: e.target.value })} placeholder="Lý do (vd: sai giá, giọng chưa ổn)" aria-label="Lý do từ chối" className={`${field} min-w-[220px] flex-1`} />
                          <button type="button" className={`${btn} bg-danger text-white`} onClick={async () => (await run(() => api.rejectVideo(v.id, rejecting.note || undefined), "Đã từ chối, video quay về để sửa")) && setRejecting(null)}>
                            Từ chối
                          </button>
                          <button type="button" className={ghost} onClick={() => setRejecting(null)}>
                            Huỷ
                          </button>
                        </div>
                      ) : (
                        <div className="flex flex-wrap gap-2">
                          <button type="button" className={primary} disabled={busy} onClick={() => void run(() => api.approveVideo(v.id), "Đã duyệt. Giờ chọn giờ đăng ở mục 2.")}>
                            Duyệt
                          </button>
                          <button type="button" className={`${ghost} text-danger`} onClick={() => setRejecting({ id: v.id, note: "" })}>
                            Từ chối…
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                </Card>
              ))
            )}
          </Section>

          <Section id="ready" title="2. Đã duyệt, chờ lên lịch" count={counts.ready} hint="Chọn giờ đăng, kiểm tra caption và bình luận đầu tiên.">
            {q.ready.length === 0 ? (
              <Card>
                <EmptyState icon={CalendarClock} title="Chưa có video nào chờ lên lịch" />
              </Card>
            ) : (
              q.ready.map((v) => (
                <Card key={v.id} className={ring(v.id)}>
                  <div id={`item-${v.id}`} className="flex flex-col gap-4 sm:flex-row">
                    <Thumb v={v} />
                    <div className="min-w-0 flex-1 space-y-4">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link href={`/videos/${v.id}`} className="font-semibold hover:underline">
                          {v.title}
                        </Link>
                        <StatusBadge status={v.status} />
                      </div>
                      <PostEditor v={v} run={run} />
                      <SchedulePicker v={v} q={q} run={run} label="Lên lịch" />
                      <button type="button" className={`${ghost} text-xs`} onClick={() => setPublishing(v)}>
                        <Send size={13} /> Đăng ngay…
                      </button>
                    </div>
                  </div>
                </Card>
              ))
            )}
          </Section>

          <Section id="scheduled" title="3. Đã lên lịch" count={counts.scheduled} hint="Tới giờ hệ thống tự đăng Reel, rồi bình luận link (video sản phẩm).">
            {q.scheduled.length === 0 ? (
              <Card>
                <EmptyState icon={CalendarClock} title="Chưa hẹn giờ video nào" />
              </Card>
            ) : (
              <Card>
                <ul className="divide-y divide-surface-2">
                  {q.scheduled.map((v) => (
                    <li key={v.id} id={`item-${v.id}`} className={`space-y-3 py-4 first:pt-0 last:pb-0 ${ring(v.id)}`}>
                      <div className="flex flex-wrap items-center gap-3">
                        <span className="rounded-full bg-violet/20 px-3 py-1 text-sm font-semibold text-violet">{vnSlotLabel(v.scheduled_at!)}</span>
                        <Link href={`/videos/${v.id}`} className="min-w-0 flex-1 truncate font-medium hover:underline">
                          {v.title}
                        </Link>
                        <span className="text-xs text-muted">{v.post.affiliate ? "Có bình luận link" : "Không bình luận link"}</span>
                        <button type="button" className={ghost} onClick={() => void run(() => api.unscheduleVideo(v.id), "Đã bỏ lịch, video về mục 2")}>
                          <Undo2 size={14} /> Bỏ lịch
                        </button>
                        <button type="button" className={ghost} onClick={() => setPublishing(v)}>
                          <Send size={14} /> Đăng ngay…
                        </button>
                      </div>
                      {v.publish_error && (
                        <p className="flex items-start gap-1.5 text-sm text-amber">
                          <TriangleAlert size={15} className="mt-0.5 shrink-0" /> {v.publish_error}
                        </p>
                      )}
                      <details className="text-sm">
                        <summary className="cursor-pointer text-muted hover:text-text">Đổi giờ / xem caption</summary>
                        <div className="mt-3 space-y-4">
                          <SchedulePicker v={v} q={q} run={run} label="Đổi giờ" />
                          <PostEditor v={v} run={run} />
                        </div>
                      </details>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </Section>

          {q.failed.length > 0 && (
            <Section id="failed" title="Lỗi khi đăng" count={counts.failed} hint="Sửa nguyên nhân rồi lên lịch lại.">
              {q.failed.map((v) => (
                <Card key={v.id} className={ring(v.id)}>
                  <div id={`item-${v.id}`} className="space-y-3">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link href={`/videos/${v.id}`} className="font-semibold hover:underline">
                        {v.title}
                      </Link>
                      <StatusBadge status={v.status} />
                    </div>
                    <p className="text-sm text-danger">{v.publish_error || v.review_note || "Đăng không thành công."}</p>
                    <SchedulePicker v={v} q={q} run={run} label="Lên lịch lại" />
                  </div>
                </Card>
              ))}
            </Section>
          )}

          <Section id="published" title="Đã đăng gần đây" count={q.published.length} hint="Hoa hồng đồng bộ ở trang Báo cáo.">
            {q.published.length === 0 ? (
              <Card>
                <p className="text-sm text-muted">Chưa có Reel nào được đăng.</p>
              </Card>
            ) : (
              <Card>
                <ul className="divide-y divide-surface-2">
                  {q.published.map((v) => (
                    <li key={v.id} className="flex flex-wrap items-center gap-3 py-3 first:pt-0 last:pb-0">
                      <span className="text-sm text-green">{formatDateTime(v.published_at)}</span>
                      <span className="min-w-0 flex-1 truncate">{v.title}</span>
                      {v.publish_error && <span className="text-xs text-amber">{v.publish_error}</span>}
                      {v.fb_post_url && (
                        <a href={v.fb_post_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
                          Xem trên Facebook <ExternalLink size={13} />
                        </a>
                      )}
                    </li>
                  ))}
                </ul>
              </Card>
            )}
          </Section>
        </>
      )}

      <ConfirmDialog
        open={!!publishing}
        title="Đăng ngay lên Fanpage?"
        confirmLabel="Đăng ngay"
        busy={busy}
        onCancel={() => setPublishing(null)}
        onConfirm={async () => {
          const v = publishing!;
          if (await run(() => api.publishNow(v.id), "Đã đăng Reel lên Fanpage")) setPublishing(null);
        }}
      >
        <p>
          “{publishing?.title}” sẽ được đăng ngay lên {q.facebook.name || "Fanpage"}
          {publishing?.post.affiliate ? ", kèm bình luận đầu tiên có link tiếp thị" : ""}. Bài đã đăng chỉ gỡ được trên Facebook.
        </p>
        <p>
          Hôm nay đã đăng/hẹn {q.today.used}/{q.today.limit} Reel.
          {publishing?.scheduled_at ? ` Lịch cũ (${vnSlotLabel(publishing.scheduled_at)}) sẽ bị thay.` : ""}
        </p>
      </ConfirmDialog>
    </div>
  );
}

