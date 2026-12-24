import Link from "next/link";

import { formatNumber, formatVnd } from "@/lib/format";
import type { Kpi } from "@/lib/types";

import { CountUp } from "./CountUp";

const TONE: Record<Kpi["tone"], string> = {
  mint: "bg-mint",
  yellow: "bg-primary",
  lilac: "bg-lilac",
};

/** Thẻ KPI màu sáng, chữ tối, số lớn chạy dần + link "Xem danh sách" (theo Figma). */
export function KpiCard({ kpi }: { kpi: Kpi }) {
  const fmt = kpi.format === "vnd" ? formatVnd : formatNumber;
  return (
    <div className={`lift flex h-full flex-col rounded-[24px] p-6 text-on-accent ${TONE[kpi.tone]}`} data-testid="kpi-card">
      <p className="text-sm font-semibold text-on-accent/80">{kpi.label}</p>
      <p className="mt-3 text-3xl font-bold tracking-tight tabular-nums xl:text-4xl">
        <CountUp value={kpi.value} format={fmt} />
      </p>
      <p className="mt-1.5 text-xs text-on-accent/75">{kpi.hint}</p>
      <Link
        href={kpi.href}
        className="mt-auto inline-flex w-fit items-center gap-1 rounded-md pt-4 text-sm font-semibold underline decoration-on-accent/50 underline-offset-4 transition hover:decoration-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-on-accent/70"
      >
        Xem danh sách
      </Link>
    </div>
  );
}
