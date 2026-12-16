import { AlertCircle, CheckCircle2, type LucideIcon } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

export function Skeleton({ className = "" }: { className?: string }) {
  return <div aria-hidden className={`skeleton ${className}`} />;
}

/** Khung chờ cho một card (dùng trong loading.tsx và khi đang tải dữ liệu). */
export function CardSkeleton({ lines = 3, className = "" }: { lines?: number; className?: string }) {
  return (
    <div role="status" aria-label="Đang tải" className={`rounded-[24px] bg-surface p-6 ${className}`}>
      <Skeleton className="mb-5 h-5 w-40" />
      <div className="space-y-3">
        {Array.from({ length: lines }, (_, i) => (
          <Skeleton key={i} className="h-4" />
        ))}
      </div>
    </div>
  );
}

export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon?: LucideIcon;
  title: string;
  description?: ReactNode;
  action?: { href: string; label: string };
}) {
  return (
    <div className="animate-fade-up flex flex-col items-center gap-3 py-10 text-center">
      {Icon && (
        <div className="flex size-14 items-center justify-center rounded-2xl bg-surface-2 text-primary">
          <Icon size={26} />
        </div>
      )}
      <p className="font-semibold">{title}</p>
      {description && <p className="max-w-md text-sm text-muted">{description}</p>}
      {action && (
        <Link
          href={action.href}
          className="mt-1 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-on-accent transition hover:brightness-95"
        >
          {action.label}
        </Link>
      )}
    </div>
  );
}

export function Notice({ kind, children }: { kind: "error" | "success"; children: ReactNode }) {
  const Icon = kind === "error" ? AlertCircle : CheckCircle2;
  return (
    <p
      role={kind === "error" ? "alert" : "status"}
      className={`animate-pop flex items-start gap-2 rounded-2xl px-4 py-3 text-sm ${
        kind === "error" ? "bg-danger/10 text-danger" : "bg-green/10 text-green"
      }`}
    >
      <Icon size={18} className="mt-px shrink-0" />
      <span>{children}</span>
    </p>
  );
}
