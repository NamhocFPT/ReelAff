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
    <div className={`lift rounded-[24px] p-6 text-on-accent ${TONE[kpi.tone]}`} data-testid="kpi-card">
      <p className="text-sm font-medium">{kpi.label}</p>
      <p className="mt-3 text-3xl font-bold tabular-nums xl:text-4xl">
        <CountUp value={kpi.value} format={fmt} />
      </p>
      <p className="mt-1 text-xs opacity-75">{kpi.hint}</p>
      <Link href={kpi.href} className="mt-4 inline-block text-sm font-semibold underline underline-offset-4">
        Xem danh sách
      </Link>
    </div>
  );
}
