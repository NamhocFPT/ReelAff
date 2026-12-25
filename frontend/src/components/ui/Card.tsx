import type { ButtonHTMLAttributes, ReactNode } from "react";

export function Card({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title?: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-[24px] border border-border bg-surface p-6 shadow-[var(--shadow-card)] ${className}`}>
      {(title || action) && (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            {title && <h2 className="text-lg font-semibold tracking-tight">{title}</h2>}
            {subtitle && <p className="mt-0.5 text-sm text-muted">{subtitle}</p>}
          </div>
          {action && <div className="flex items-center gap-2">{action}</div>}
        </div>
      )}
      {children}
    </section>
  );
}

/** Tiêu đề trang đã hiện ở giữa Topbar (theo Figma) nên ở đây chỉ giữ cho trình đọc màn hình. */
export function PageHeader({ title, description }: { title: string; description?: string }) {
  return (
    <div className="mb-6">
      <h2 className="sr-only">{title}</h2>
      {description && <p className="text-sm text-muted">{description}</p>}
    </div>
  );
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" };

/** Nút: chính = nền xanh chủ đạo; phụ = nền bề mặt phụ có viền. */
export function Button({ variant = "ghost", className = "", ...props }: ButtonProps) {
  const cls =
    variant === "primary"
      ? "bg-primary font-semibold text-on-accent shadow-sm shadow-primary/25 hover:brightness-110"
      : "border border-border bg-surface-2 text-text hover:border-primary/40 hover:text-primary";
  return (
    <button
      type="button"
      {...props}
      className={`inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70 disabled:cursor-not-allowed disabled:opacity-50 ${cls} ${className}`}
    />
  );
}

export function Select({ label, options }: { label: string; options: string[] }) {
  return (
    <select
      aria-label={label}
      className="rounded-full border border-border bg-surface-2 px-4 py-2 text-sm text-text outline-none"
      defaultValue={options[0]}
    >
      {options.map((o) => (
        <option key={o}>{o}</option>
      ))}
    </select>
  );
}
