"use client";

import { Eye, EyeOff } from "lucide-react";
import { useId, useState, type InputHTMLAttributes, type ReactNode } from "react";

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode; error?: string | null };

/** Ô nhập có nhãn. Với type="password" có nút con mắt để hiện/ẩn nội dung đã gõ. */
export function TextField({ label, hint, error, className = "", type, ...props }: InputProps) {
  const id = useId();
  const isPassword = type === "password";
  const [visible, setVisible] = useState(false);
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-sm text-muted">
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={isPassword && visible ? "text" : type}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : hint ? `${id}-hint` : undefined}
          {...props}
          className={`w-full rounded-2xl border ${error ? "border-danger/70 focus:ring-2 focus:ring-danger/25" : "border-border focus:border-primary/70 focus:ring-2 focus:ring-primary/20"} bg-surface-2 px-4 py-3 text-sm text-text outline-none transition placeholder:text-muted/70 ${
            isPassword ? "pr-12" : ""
          }`}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setVisible((v) => !v)}
            aria-label={visible ? `Ẩn ${label.toLowerCase()}` : `Hiện ${label.toLowerCase()}`}
            aria-pressed={visible}
            aria-controls={id}
            title={visible ? "Ẩn" : "Hiện"}
            className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-2xl text-muted transition hover:text-text focus-visible:text-primary focus-visible:outline-none"
          >
            {visible ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
          </button>
        )}
      </div>
      {error && (
        <p id={`${id}-err`} className="mt-1.5 text-xs text-danger">
          {error}
        </p>
      )}
      {hint && (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-muted">
          {hint}
        </p>
      )}
    </div>
  );
}

export function SubmitButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="inline-flex cursor-pointer items-center whitespace-nowrap justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-on-accent transition hover:brightness-95 active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70 disabled:cursor-not-allowed disabled:opacity-60"
    >
      {busy && <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-on-accent border-t-transparent" />}
      {children}
    </button>
  );
}
