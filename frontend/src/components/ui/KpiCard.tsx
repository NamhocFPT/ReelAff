import { ArrowDownRight, ArrowRight, ArrowUpRight, BadgeCheck, ClipboardCheck, Clapperboard, Wallet, type LucideIcon } from "lucide-react";
import Link from "next/link";

import { formatNumber, formatVnd } from "@/lib/format";
import type { Kpi } from "@/lib/types";

import { CountUp } from "./CountUp";

const TONE: Record<Kpi["tone"], { icon: LucideIcon; tile: string }> = {
  mint: { icon: Wallet, tile: "bg-mint/15 text-mint" },
  yellow: { icon: BadgeCheck, tile: "bg-amber/15 text-amber" },
  lilac: { icon: ClipboardCheck, tile: "bg-violet/15 text-violet" },
  sky: { icon: Clapperboard, tile: "bg-primary/15 text-primary" },
};

/** Viên % xu hướng so với 30 ngày trước — chỉ hiện khi có số liệu kỳ trước. */
export function TrendChip({ value }: { value?: number | null }) {
  if (value === null || value === undefined) return null;
  const up = value >= 0;
  const Icon = up ? ArrowUpRight : ArrowDownRight;
  return (
    <span
      title="So với 30 ngày trước"
      className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-xs font-semibold tabular-nums ${
        up ? "bg-green/15 text-green" : "bg-danger/15 text-danger"
      }`}
    >
      <Icon size={13} aria-hidden />
      {up ? "+" : ""}
      {value.toLocaleString("vi-VN")}%
    </span>
  );
}

/** Thẻ KPI: ô icon màu nhạt, số lớn chạy dần, xu hướng (nếu có) và link xem chi tiết. */
export function KpiCard({ kpi }: { kpi: Kpi }) {
  const fmt = kpi.format === "vnd" ? formatVnd : formatNumber;
  const { icon: Icon, tile } = TONE[kpi.tone] ?? TONE.sky;
  return (
    <div
      className="lift flex h-full flex-col rounded-[24px] border border-border bg-surface p-5 shadow-[var(--shadow-card)]"
      data-testid="kpi-card"
    >
      <div className="flex items-start justify-between gap-3">
        <span className={`flex size-11 shrink-0 items-center justify-center rounded-2xl ${tile}`}>
          <Icon size={20} aria-hidden />
        </span>
        <TrendChip value={kpi.trend} />
      </div>
      <p className="mt-4 text-sm font-medium text-muted">{kpi.label}</p>
      <p className="mt-1 text-2xl font-bold tracking-tight tabular-nums xl:text-[28px]">
        <CountUp value={kpi.value} format={fmt} />
      </p>
      <p className="mt-1 text-xs text-muted">{kpi.hint}</p>
      <Link
        href={kpi.href}
        className="mt-auto inline-flex w-fit items-center gap-1 rounded-md pt-4 text-sm font-semibold text-primary transition hover:gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70"
      >
        Xem chi tiết <ArrowRight size={15} aria-hidden />
      </Link>
    </div>
  );
}
