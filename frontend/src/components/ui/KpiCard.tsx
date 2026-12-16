import type { Kpi } from "@/lib/types";

const TONE: Record<Kpi["tone"], string> = {
  pink: "bg-tint-pink",
  orange: "bg-tint-orange",
  green: "bg-tint-green",
  purple: "bg-tint-purple",
};

export function KpiCard({ kpi }: { kpi: Kpi }) {
  return (
    <div className={`rounded-2xl p-5 ${TONE[kpi.tone]}`} data-testid="kpi-card">
      <p className="text-2xl font-semibold">{kpi.value}</p>
      <p className="mt-2 text-sm font-medium">{kpi.label}</p>
      <p className="mt-1 text-xs text-primary">{kpi.delta}</p>
    </div>
  );
}
