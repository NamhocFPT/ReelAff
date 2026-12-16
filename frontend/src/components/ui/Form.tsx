import { useId, type InputHTMLAttributes, type ReactNode } from "react";

type InputProps = InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: ReactNode };

export function TextField({ label, hint, className = "", ...props }: InputProps) {
  const id = useId();
  return (
    <div className={className}>
      <label htmlFor={id} className="mb-2 block text-sm text-muted">
        {label}
      </label>
      <input
        id={id}
        {...props}
        className="w-full rounded-2xl border border-transparent bg-surface-2 px-4 py-3 text-sm text-text outline-none transition placeholder:text-muted/70 focus:border-primary/60"
      />
      {hint && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function SubmitButton({ busy, children }: { busy: boolean; children: ReactNode }) {
  return (
    <button
      type="submit"
      disabled={busy}
      className="inline-flex items-center justify-center gap-2 rounded-full bg-primary px-5 py-3 text-sm font-semibold text-on-accent transition hover:brightness-95 disabled:opacity-60"
    >
      {busy && <span aria-hidden className="size-4 animate-spin rounded-full border-2 border-on-accent border-t-transparent" />}
      {children}
    </button>
  );
}
