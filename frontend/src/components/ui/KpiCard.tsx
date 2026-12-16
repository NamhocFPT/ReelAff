import Link from "next/link";

import type { Kpi } from "@/lib/types";

const TONE: Record<Kpi["tone"], string> = {
  mint: "bg-mint",
  yellow: "bg-primary",
  lilac: "bg-lilac",
};

/** Thẻ KPI màu sáng, chữ tối, số lớn + link "Xem danh sách" (theo Figma). */
export function KpiCard({ kpi }: { kpi: Kpi }) {
  return (
    <div className={`rounded-[24px] p-6 text-on-accent ${TONE[kpi.tone]}`} data-testid="kpi-card">
      <p className="text-sm font-medium">{kpi.label}</p>
      <p className="mt-3 text-4xl font-bold">{kpi.value}</p>
      <p className="mt-1 text-xs opacity-75">{kpi.delta}</p>
      <Link href={kpi.href} className="mt-4 inline-block text-sm font-semibold underline underline-offset-4">
        Xem danh sách
      </Link>
    </div>
  );
}
