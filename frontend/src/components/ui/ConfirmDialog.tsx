"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";

/** Hộp xác nhận cho thao tác không hoàn tác được (xoá, đăng ngay...). Esc / bấm nền = huỷ. */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  danger = false,
  busy = false,
  onConfirm,
  onCancel,
  secondaryLabel,
  onSecondary,
}: {
  open: boolean;
  title: string;
  children?: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  /** Lựa chọn thứ hai (vd. "Chỉ tập mới") đứng giữa Huỷ và nút chính */
  secondaryLabel?: string;
  onSecondary?: () => void;
}) {
  const cancelRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    cancelRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onCancel();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onCancel]);
  if (!open || typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" aria-label="Huỷ" className="absolute inset-0 bg-black/60" onClick={onCancel} tabIndex={-1} />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        className="relative w-full max-w-md animate-pop space-y-4 rounded-[24px] bg-surface p-6 shadow-2xl"
      >
        <h2 id="confirm-title" className="text-lg font-semibold">
          {title}
        </h2>
        {children && <div className="space-y-2 text-sm text-muted">{children}</div>}
        <div className="flex justify-end gap-2 pt-2">
          <button ref={cancelRef} type="button" onClick={onCancel} className="rounded-full bg-surface-2 px-4 py-2 text-sm hover:brightness-125">
            Huỷ
          </button>
          {secondaryLabel && onSecondary ? (
            <button type="button" onClick={onSecondary} disabled={busy} className="rounded-full bg-surface-2 px-4 py-2 text-sm font-semibold hover:brightness-125 disabled:opacity-60">
              {secondaryLabel}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className={`rounded-full px-4 py-2 text-sm font-semibold disabled:opacity-60 ${
              danger ? "bg-danger text-white hover:brightness-110" : "bg-primary text-on-accent hover:brightness-95"
            }`}
          >
            {busy ? "Đang xử lý…" : confirmLabel}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
