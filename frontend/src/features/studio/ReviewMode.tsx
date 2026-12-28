"use client";

import { Check, CalendarCheck, ChevronLeft, ChevronRight, Pencil, Undo2, X } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import type { StudioAction, StudioCard } from "@/lib/types";

/**
 * Duyệt nhanh bằng bàn phím: xem video rồi S = duyệt & xếp lịch, A = duyệt, R = trả lại (kèm lý do),
 * E = mở trình chỉnh sửa, →/← = video sau/trước, Esc = đóng. Mọi quyết định vẫn do người bấm.
 */
export function ReviewMode({
  items,
  onAct,
  onClose,
}: {
  items: StudioCard[];
  onAct: (action: StudioAction, card: StudioCard, note?: string) => Promise<boolean>;
  onClose: () => void;
}) {
  const router = useRouter();
  const [i, setI] = useState(0);
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const reasonRef = useRef<HTMLInputElement>(null);
  const idx = Math.min(i, Math.max(0, items.length - 1));
  const cur = items[idx];

  async function act(action: StudioAction, note?: string) {
    if (!cur || busy) return;
    setBusy(true);
    const ok = await onAct(action, cur, note);
    setBusy(false);
    if (ok) {
      setRejecting(false);
      setReason("");
    }
  }

  useEffect(() => {
    if (rejecting) reasonRef.current?.focus();
  }, [rejecting]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
      if (e.key === "Escape") {
        if (rejecting) setRejecting(false);
        else onClose();
        return;
      }
      if (typing || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === "s") void act("approve_schedule");
      else if (k === "a") void act("approve");
      else if (k === "r") {
        e.preventDefault();
        setRejecting(true);
      } else if (k === "e" && cur?.video_id) router.push(`/videos/${cur.video_id}/edit`);
      else if (e.key === "ArrowRight") setI(Math.min(idx + 1, items.length - 1));
      else if (e.key === "ArrowLeft") setI(Math.max(idx - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div role="dialog" aria-modal="true" aria-label="Duyệt nhanh" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-3">
      <div className="flex max-h-full w-full max-w-4xl flex-col overflow-hidden rounded-3xl border border-border bg-surface">
        <div className="flex items-center justify-between gap-3 border-b border-border px-4 py-3">
          <p className="min-w-0 truncate text-sm font-semibold">
            Duyệt nhanh {items.length ? `· ${idx + 1}/${items.length}` : ""}
          </p>
          <button type="button" aria-label="Đóng duyệt nhanh" onClick={onClose} className="rounded-full p-1.5 text-muted hover:text-text">
            <X size={18} aria-hidden />
          </button>
        </div>
        {!cur ? (
          <div className="space-y-3 p-8 text-center">
            <p className="text-base font-semibold">Hết video chờ duyệt 🎉</p>
            <p className="text-sm text-muted">Video đã duyệt nằm ở cột “Đã lên lịch”.</p>
            <button type="button" onClick={onClose} className="rounded-full bg-primary px-5 py-2 text-sm font-semibold text-on-accent">
              Đóng
            </button>
          </div>
        ) : (
          <div className="grid min-h-0 gap-4 overflow-y-auto p-4 md:grid-cols-[minmax(0,300px)_1fr]">
            <div className="mx-auto w-full max-w-[300px] overflow-hidden rounded-2xl bg-black">
              {cur.render_url ? (
                <video key={cur.key} src={cur.render_url} controls autoPlay playsInline className="aspect-[9/16] w-full" aria-label={`Video ${cur.title}`} />
              ) : (
                <div className="flex aspect-[9/16] items-center justify-center text-sm text-muted">Chưa có file video</div>
              )}
            </div>
            <div className="min-w-0 space-y-3">
              <div>
                <h3 className="text-lg font-semibold">{cur.title}</h3>
                {cur.sub && <p className="text-sm text-muted">{cur.sub}</p>}
              </div>
              {cur.post && (
                <div className="space-y-2 rounded-2xl bg-surface-2/60 p-3 text-sm">
                  <p className="text-xs font-medium text-muted">Caption sẽ đăng</p>
                  <p className="whitespace-pre-wrap break-words">{cur.post.caption || "(trống)"}</p>
                  {cur.post.first_comment && (
                    <>
                      <p className="pt-1 text-xs font-medium text-muted">Bình luận đầu (link tiếp thị)</p>
                      <p className="whitespace-pre-wrap break-all">{cur.post.first_comment}</p>
                    </>
                  )}
                </div>
              )}
              {rejecting ? (
                <form
                  className="space-y-2"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (reason.trim()) void act("reject", reason.trim());
                  }}
                >
                  <label className="block space-y-1 text-sm">
                    <span>Lý do trả lại</span>
                    <input ref={reasonRef} aria-label="Lý do trả lại" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} placeholder="vd: câu mở yếu, sai giá…" className="w-full rounded-2xl bg-surface-2 px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-primary" />
                  </label>
                  <div className="flex flex-wrap gap-2">
                    <button type="submit" disabled={!reason.trim() || busy} className="whitespace-nowrap rounded-full bg-danger px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
                      Trả lại
                    </button>
                    <button type="button" onClick={() => setRejecting(false)} className="whitespace-nowrap rounded-full bg-surface-2 px-4 py-2 text-sm">
                      Huỷ
                    </button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-wrap gap-2">
                  <Key k="S" label="Duyệt & xếp lịch" primary disabled={busy} onClick={() => void act("approve_schedule")} icon={<CalendarCheck size={15} aria-hidden />} />
                  <Key k="A" label="Duyệt" disabled={busy} onClick={() => void act("approve")} icon={<Check size={15} aria-hidden />} />
                  <Key k="R" label="Trả lại…" disabled={busy} onClick={() => setRejecting(true)} icon={<Undo2 size={15} aria-hidden />} />
                  {cur.video_id ? (
                    <Link href={`/videos/${cur.video_id}/edit`} className="inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-surface-2 px-3 py-2 text-sm hover:text-primary">
                      <Pencil size={15} aria-hidden /> Sửa <kbd className="text-[10px] text-muted">E</kbd>
                    </Link>
                  ) : null}
                </div>
              )}
              <div className="flex items-center justify-between gap-2 text-sm">
                <button type="button" disabled={idx === 0} onClick={() => setI(idx - 1)} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-surface-2 px-3 py-1.5 disabled:opacity-40">
                  <ChevronLeft size={15} aria-hidden /> Trước
                </button>
                <p className="hidden text-xs text-muted sm:block">S duyệt & xếp lịch · A duyệt · R trả lại · E sửa · ←/→ · Esc</p>
                <button type="button" disabled={idx >= items.length - 1} onClick={() => setI(idx + 1)} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-surface-2 px-3 py-1.5 disabled:opacity-40">
                  Sau <ChevronRight size={15} aria-hidden />
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function Key({ k, label, icon, onClick, disabled, primary }: { k: string; label: string; icon: React.ReactNode; onClick: () => void; disabled?: boolean; primary?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-3 py-2 text-sm disabled:opacity-50 ${primary ? "bg-primary font-semibold text-on-accent" : "bg-surface-2 hover:text-primary"}`}
    >
      {icon} {label} <kbd className={`text-[10px] ${primary ? "text-on-accent/80" : "text-muted"}`}>{k}</kbd>
    </button>
  );
}
