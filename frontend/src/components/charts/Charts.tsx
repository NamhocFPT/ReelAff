"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

import { formatCompactVnd, formatVnd } from "@/lib/format";
import type { DashboardData, ReportSummary } from "@/lib/types";
import { tokens } from "@/styles/tokens";

const { color } = tokens;
const axis = { tickLine: false, axisLine: false, tick: { fill: color.textMuted, fontSize: 12 } };
const grid = <CartesianGrid strokeDasharray="3 3" stroke={color.surface2} vertical={false} />;
const tooltip = (
  <Tooltip
    contentStyle={{ background: color.surface2, border: "none", borderRadius: 12, color: color.text }}
    cursor={{ fill: "rgba(255,255,255,0.04)" }}
  />
);

/** Hoa hồng (đường tím liền) + số đơn (đường mint nét đứt) theo tháng. */
export function SalesLineChart({ data }: { data: DashboardData["monthly"] }) {
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          {grid}
          <XAxis dataKey="month" {...axis} />
          <YAxis yAxisId="rev" {...axis} tickFormatter={formatCompactVnd} />
          <YAxis yAxisId="orders" orientation="right" allowDecimals={false} {...axis} />
          {tooltip}
          <Legend wrapperStyle={{ color: color.textMuted, fontSize: 12 }} />
          <Line
            yAxisId="rev"
            type="monotone"
            dataKey="commission"
            name="Hoa hồng (₫)"
            stroke={color.violet}
            strokeWidth={3}
            dot={false}
          />
          <Line
            yAxisId="orders"
            type="monotone"
            dataKey="orders"
            name="Đơn hàng"
            stroke={color.mint}
            strokeWidth={2}
            strokeDasharray="6 6"
            dot={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

export function WeeklyBarChart({ data }: { data: DashboardData["weekly"] }) {
  return (
    <div className="h-56">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          {grid}
          <XAxis dataKey="day" {...axis} />
          <YAxis allowDecimals={false} {...axis} />
          {tooltip}
          <Bar dataKey="reels" name="Reels" fill={color.primary} radius={[8, 8, 8, 8]} barSize={18} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function StatusPie({ data }: { data: { name: string; value: number }[] }) {
  return (
    <div className="h-48">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={data}
            dataKey="value"
            nameKey="name"
            innerRadius={48}
            outerRadius={78}
            paddingAngle={3}
            stroke="none"
            isAnimationActive={false}
          >
            {data.map((d, i) => (
              <Cell key={d.name} fill={[color.violet, color.mint, color.primary, color.lilac][i % 4]} />
            ))}
          </Pie>
          {tooltip}
        </PieChart>
      </ResponsiveContainer>
    </div>
  );
}

export function CommissionChart({ data }: { data: ReportSummary["daily"] }) {
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          {grid}
          <XAxis dataKey="day" {...axis} />
          <YAxis {...axis} tickFormatter={formatCompactVnd} />
          <Tooltip
            contentStyle={{ background: color.surface2, border: "none", borderRadius: 12, color: color.text }}
            formatter={(v) => formatVnd(Number(v))}
          />
          <Line type="monotone" dataKey="commission" name="Hoa hồng" stroke={color.violet} strokeWidth={3} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
