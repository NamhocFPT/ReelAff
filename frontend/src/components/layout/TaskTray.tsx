"use client";

import { CheckCircle2, CircleAlert, Loader2, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";

import { useToast } from "@/components/ui/Toast";
import { allTasks, clearFinished, dismissTask, isActive, refreshTasks, snapshotVersion, subscribe, taskTarget, type TaskStatus } from "@/lib/tasks";

/**
 * Ô "Tác vụ đang chạy" trên thanh trên: luôn thấy việc nào đang chạy nền (dù đang ở trang nào), báo khi
 * xong / lỗi, bấm để mở trang kết quả.
 */
export function TaskTray({ className = "" }: { className?: string }) {
  useSyncExternalStore(subscribe, snapshotVersion, snapshotVersion);
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const seen = useRef<Map<number, TaskStatus>>(new Map());
  const list = allTasks();
  const active = list.filter(isActive);

  useEffect(() => {
    void refreshTasks();
    const onVis = () => document.visibilityState === "visible" && void refreshTasks();
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  // Thông báo khi một tác vụ vừa chuyển sang xong / lỗi (chỉ những tác vụ đã thấy đang chạy).
  useEffect(() => {
    for (const t of list) {
      const before = seen.current.get(t.id);
      if (before && isActive({ status: before }) && !isActive(t)) {
        const go = taskTarget(t);
        const action = { href: go.href, label: go.action };
        if (t.status === "done") toast({ kind: "success", title: `Xong: ${t.label}`, body: go.subject || undefined, action });
        else toast({ kind: "error", title: `Lỗi: ${t.label}`, body: t.error ?? undefined, action });
      }
      seen.current.set(t.id, t.status);
    }
  });

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  if (!list.length) return null;
  return (
    <div ref={ref} className={`relative ${className}`}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={active.length ? `${active.length} tác vụ đang chạy` : "Tác vụ gần đây"}
        className="inline-flex h-10 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border border-border bg-surface px-3 text-sm font-semibold transition hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70"
      >
        {active.length ? <Loader2 size={16} className="animate-spin text-primary" aria-hidden /> : <CheckCircle2 size={16} className="text-green" aria-hidden />}
        <span className="hidden sm:inline">{active.length ? `Đang chạy ${active.length}` : "Tác vụ"}</span>
        {active.length > 0 && <span className="sm:hidden">{active.length}</span>}
      </button>
      {open && (
        <div role="dialog" aria-label="Tác vụ chạy nền" className="fixed inset-x-4 top-16 z-40 rounded-2xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[360px] border border-border bg-surface p-3 shadow-2xl">
          <p className="px-1 pb-2 text-xs text-muted">Chạy trên máy chủ: chuyển trang, đổi tab hay đóng trình duyệt vẫn chạy tiếp.</p>
          <ul className="grid max-h-[60vh] gap-1.5 overflow-y-auto">
            {list.slice(0, 12).map((t) => {
              const go = taskTarget(t);
              const icon = isActive(t) ? (
                <Loader2 size={16} className="mt-0.5 shrink-0 animate-spin text-primary" aria-hidden />
              ) : t.status === "done" ? (
                <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-green" aria-hidden />
              ) : (
                <CircleAlert size={16} className="mt-0.5 shrink-0 text-danger" aria-hidden />
              );
              const text = (
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium">{t.label}</p>
                  {go.subject && (
                    <p className="truncate text-xs text-text/80" title={go.subject}>
                      {go.subject}
                    </p>
                  )}
                  <p className={`text-xs ${t.status === "failed" ? "text-danger" : "text-muted"}`}>
                    {isActive(t) ? (t.status === "queued" ? "Đang chờ" : "Đang chạy…") : t.status === "done" ? "Đã xong" : t.error}
                  </p>
                  {!isActive(t) && <span className="text-xs font-semibold text-primary group-hover:underline">{go.action} →</span>}
                </div>
              );
              return (
                <li key={t.id} className="flex items-start gap-1 rounded-xl bg-surface-2 text-sm">
                  {isActive(t) ? (
                    <div className="flex min-w-0 flex-1 items-start gap-2 p-2.5">
                      {icon}
                      {text}
                    </div>
                  ) : (
                    <Link href={go.href} onClick={() => setOpen(false)} aria-label={`${go.action}: ${go.subject || t.label}`} className="group flex min-w-0 flex-1 items-start gap-2 rounded-xl p-2.5 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70">
                      {icon}
                      {text}
                    </Link>
                  )}
                  {!isActive(t) && (
                    <button type="button" onClick={() => void dismissTask(t.id)} aria-label={`Ẩn ${t.label}`} className="m-1.5 shrink-0 cursor-pointer rounded-full p-1 text-muted hover:text-text">
                      <X size={14} />
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {list.some((t) => !isActive(t)) && (
            <button type="button" onClick={() => void clearFinished()} className="mt-2 w-full cursor-pointer rounded-full px-3 py-1.5 text-xs text-muted hover:bg-surface-2 hover:text-text">
              Xoá các mục đã xong
            </button>
          )}
        </div>
      )}
    </div>
  );
}
