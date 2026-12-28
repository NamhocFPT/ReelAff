"use client";

import { AlertTriangle, Bot, CalendarCheck, Check, Keyboard, Loader2, Wand2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

import { Button } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { LoadError, PageSkeleton } from "@/components/ui/PageState";
import { useToast } from "@/components/ui/Toast";
import { api, ApiError } from "@/lib/api";
import type { StudioAction, StudioCard, StudioColumnKey } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { ReviewMode } from "./ReviewMode";

const ACCENT: Record<StudioColumnKey, string> = {
  ideas: "bg-muted",
  writing: "bg-amber",
  rendering: "bg-amber",
  review: "bg-primary",
  scheduled: "bg-mint",
  published: "bg-green",
};

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("vi-VN", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "";

function cardLink(c: StudioCard): string {
  if (c.kind === "plan") return "/autopilot";
  if (c.kind === "idea") return "/ideas";
  if (c.kind === "run") return c.video_id ? `/videos/${c.video_id}` : "/auto";
  return `/videos/${c.video_id}`;
}

export function StudioView() {
  const toast = useToast();
  const board = useApi(api.studio);
  const [sel, setSel] = useState<Set<number>>(new Set());
  const [reviewing, setReviewing] = useState(false);
  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectNote, setRejectNote] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const b = board.data;

  // Có việc đang chạy thì tự làm mới mỗi 5 giây.
  const active = !!b?.columns.some((c) => c.items.some((it) => it.kind === "run" || it.status === "rendering"));
  const reload = board.reload;
  useEffect(() => {
    if (!active || reviewing) return;
    const t = window.setInterval(() => void reload(), 5000);
    return () => window.clearInterval(t);
  }, [active, reviewing, reload]);

  const videoCards = useMemo(() => {
    const m = new Map<number, StudioCard>();
    b?.columns.forEach((c) => c.items.forEach((it) => it.kind === "video" && it.video_id && m.set(it.video_id, it)));
    b?.failed.forEach((it) => it.kind === "video" && it.video_id && m.set(it.video_id, it));
    return m;
  }, [b]);
  const picked = [...sel].map((id) => videoCards.get(id)).filter((x): x is StudioCard => !!x);
  const allReview = picked.length > 0 && picked.every((c) => c.status === "pending_review");
  const allScheduled = picked.length > 0 && picked.every((c) => c.status === "scheduled");
  const reviewItems = b?.columns.find((c) => c.key === "review")?.items ?? [];

  function toggle(id: number) {
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  async function run(action: StudioAction, ids: number[], note?: string): Promise<boolean> {
    setBusy(true);
    try {
      const r = await api.studioBulk(action, ids, note);
      board.setData(() => r.board);
      setSel((s) => new Set([...s].filter((id) => !r.done.includes(id))));
      const label: Record<StudioAction, string> = {
        approve: "Đã duyệt",
        approve_schedule: "Đã duyệt & xếp lịch",
        reject: "Đã trả lại",
        archive: "Đã lưu trữ",
        delete: "Đã xoá",
        unschedule: "Đã bỏ lịch",
      };
      if (r.done.length) toast({ kind: "success", title: `${label[action]} ${r.done.length} video` });
      if (r.failed.length) toast({ kind: "error", title: `${r.failed.length} video chưa làm được`, body: r.failed.map((f) => `#${f.id}: ${f.reason}`).join("\n") });
      return r.failed.length === 0;
    } catch (e) {
      toast({ kind: "error", title: "Chưa làm được", body: e instanceof ApiError ? e.message : String(e) });
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (board.error && !b) return <LoadError error={board.error} onRetry={board.reload} />;
  if (!b) return <PageSkeleton />;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="primary" disabled={reviewItems.length === 0} onClick={() => setReviewing(true)}>
          <Keyboard size={16} aria-hidden /> Duyệt nhanh ({reviewItems.length})
        </Button>
        <Link href="/create" className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-border bg-surface-2 px-4 py-2 text-sm hover:text-primary">
          <Wand2 size={15} aria-hidden /> Tạo video / hàng loạt
        </Link>
        <Link href="/autopilot" className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-border bg-surface-2 px-4 py-2 text-sm hover:text-primary">
          <Bot size={15} aria-hidden /> Lái tự động
        </Link>
        <span className="ml-auto text-xs text-muted">
          {b.paused ? "Hàng đợi đăng đang tạm dừng · " : ""}Tối đa {b.posts_per_day} Reel/ngày
          {active && (
            <span className="ml-2 inline-flex items-center gap-1">
              <Loader2 size={12} className="animate-spin" aria-hidden /> đang chạy
            </span>
          )}
        </span>
      </div>

      {picked.length > 0 && (
        <div role="toolbar" aria-label="Thao tác với video đã chọn" className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-2xl border border-primary/40 bg-surface p-3 shadow-lg">
          <span className="text-sm font-medium">Đã chọn {picked.length}</span>
          {allReview && (
            <>
              <Button variant="primary" disabled={busy} onClick={() => void run("approve_schedule", [...sel])}>
                <CalendarCheck size={15} aria-hidden /> Duyệt & xếp lịch
              </Button>
              <Button disabled={busy} onClick={() => void run("approve", [...sel])}>
                <Check size={15} aria-hidden /> Chỉ duyệt
              </Button>
              <Button disabled={busy} onClick={() => setRejectOpen(true)}>
                Trả lại…
              </Button>
            </>
          )}
          {allScheduled && (
            <Button disabled={busy} onClick={() => void run("unschedule", [...sel])}>
              Bỏ lịch
            </Button>
          )}
          <Button disabled={busy} onClick={() => void run("archive", [...sel])}>
            Lưu trữ
          </Button>
          <Button disabled={busy} onClick={() => setConfirmDelete(true)}>
            Xoá…
          </Button>
          <button type="button" onClick={() => setSel(new Set())} className="ml-auto whitespace-nowrap text-sm text-muted underline">
            Bỏ chọn
          </button>
        </div>
      )}

      {b.failed.length > 0 && (
        <section aria-label="Bị lỗi" className="rounded-2xl border border-danger/40 bg-danger/5 p-3">
          <p className="mb-2 inline-flex items-center gap-1.5 text-sm font-medium text-danger">
            <AlertTriangle size={15} aria-hidden /> {b.failed.length} việc bị lỗi
          </p>
          <ul className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {b.failed.map((c) => (
              <li key={c.key} className="min-w-0 rounded-xl bg-surface p-2.5 text-sm">
                <Link href={cardLink(c)} className="block truncate font-medium hover:text-primary">
                  {c.title}
                </Link>
                <p className="line-clamp-2 text-xs text-muted">{c.note || "Lỗi không rõ"}</p>
              </li>
            ))}
          </ul>
        </section>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
        {b.columns.map((col) => {
          const selectable = col.items.filter((c) => c.kind === "video" && c.video_id);
          const allOn = selectable.length > 0 && selectable.every((c) => sel.has(c.video_id!));
          return (
            <section key={col.key} aria-label={`${col.title} (${col.count})`} className="flex min-w-0 flex-col rounded-3xl border border-border bg-surface p-3">
              <header className="mb-2 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="flex items-center gap-2 text-sm font-semibold">
                    <span className={`size-2 rounded-full ${ACCENT[col.key]}`} aria-hidden />
                    {col.title}
                    <span className="rounded-full bg-surface-2 px-2 text-xs font-medium text-muted">{col.count}</span>
                  </h3>
                  <p className="text-[11px] text-muted">{col.hint}</p>
                </div>
                {selectable.length > 0 && (
                  <label className="flex shrink-0 items-center gap-1 whitespace-nowrap text-[11px] text-muted">
                    <input
                      type="checkbox"
                      aria-label={`Chọn tất cả cột ${col.title}`}
                      checked={allOn}
                      onChange={() =>
                        setSel((s) => {
                          const n = new Set(s);
                          selectable.forEach((c) => (allOn ? n.delete(c.video_id!) : n.add(c.video_id!)));
                          return n;
                        })
                      }
                    />
                    Tất cả
                  </label>
                )}
              </header>
              {col.items.length === 0 ? (
                <p className="rounded-2xl bg-surface-2/50 px-3 py-6 text-center text-xs text-muted">Trống</p>
              ) : (
                <ul className="max-h-[70vh] space-y-2 overflow-y-auto pr-0.5">
                  {col.items.map((c) => (
                    <li key={c.key} className={`flex min-w-0 gap-2 rounded-2xl border p-2 ${c.video_id && sel.has(c.video_id) ? "border-primary/60 bg-primary/5" : "border-border bg-surface-2/40"}`}>
                      {c.kind === "video" && c.video_id ? (
                        <input type="checkbox" aria-label={`Chọn ${c.title}`} checked={sel.has(c.video_id)} onChange={() => toggle(c.video_id!)} className="mt-1 shrink-0" />
                      ) : null}
                      {c.thumb_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={c.thumb_url} alt="" className="aspect-[9/16] w-10 shrink-0 rounded-lg object-cover" />
                      ) : null}
                      <div className="min-w-0 flex-1">
                        <Link href={cardLink(c)} className="line-clamp-2 text-sm font-medium hover:text-primary">
                          {c.title}
                        </Link>
                        {c.sub && <p className="truncate text-[11px] text-muted">{c.sub}</p>}
                        <p className="text-[11px] text-muted">
                          {c.status === "approved" ? "Đã duyệt · chưa xếp giờ" : c.kind === "run" ? "Đang chạy tự động" : fmt(c.at)}
                          {c.progress && c.progress.total ? ` · ${c.progress.done}/${c.progress.total} bước` : ""}
                        </p>
                      </div>
                    </li>
                  ))}
                  {col.count > col.items.length && <li className="text-center text-[11px] text-muted">+{col.count - col.items.length} nữa</li>}
                </ul>
              )}
            </section>
          );
        })}
      </div>

      {reviewing && (
        <ReviewMode
          items={reviewItems}
          onClose={() => setReviewing(false)}
          onAct={(action, card, note) => run(action, [card.video_id!], note)}
        />
      )}
      <ConfirmDialog
        open={rejectOpen}
        title={`Trả lại ${picked.length} video?`}
        confirmLabel="Trả lại"
        busy={busy}
        onCancel={() => setRejectOpen(false)}
        onConfirm={() => {
          if (!rejectNote.trim()) return;
          void run("reject", [...sel], rejectNote.trim()).then(() => {
            setRejectOpen(false);
            setRejectNote("");
          });
        }}
      >
        <label className="block space-y-1 text-sm">
          <span>Lý do (bắt buộc)</span>
          <input aria-label="Lý do trả lại hàng loạt" value={rejectNote} maxLength={500} onChange={(e) => setRejectNote(e.target.value)} className="w-full rounded-2xl bg-surface-2 px-3 py-2 outline-none" />
        </label>
      </ConfirmDialog>
      <ConfirmDialog
        open={confirmDelete}
        danger
        title={`Xoá hẳn ${picked.length} video?`}
        confirmLabel="Xoá hẳn"
        busy={busy}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => void run("delete", [...sel]).then(() => setConfirmDelete(false))}
      >
        <p className="text-sm text-muted">Chỉ xoá khỏi ReelAff (dữ liệu và file trên máy). Bài đã đăng trên Facebook vẫn giữ nguyên.</p>
      </ConfirmDialog>
    </div>
  );
}


