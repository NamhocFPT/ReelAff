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

import type { ChannelShare, DailyPoint, MonthlyPoint, WeeklyPoint } from "@/lib/types";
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

/** Doanh số (đường tím liền) + lượt xem (đường mint nét đứt) theo tháng. */
export function SalesLineChart({ data }: { data: MonthlyPoint[] }) {
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          {grid}
          <XAxis dataKey="month" {...axis} />
          <YAxis yAxisId="rev" {...axis} tickFormatter={(v: number) => `${v / 1_000_000}tr`} />
          <YAxis yAxisId="views" orientation="right" {...axis} tickFormatter={(v: number) => `${v / 1000}k`} />
          {tooltip}
          <Legend wrapperStyle={{ color: color.textMuted, fontSize: 12 }} />
          <Line yAxisId="rev" type="monotone" dataKey="revenue" name="Doanh số" stroke={color.violet} strokeWidth={3} dot={false} />
          <Line
            yAxisId="views"
            type="monotone"
            dataKey="views"
            name="Lượt xem"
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

export function WeeklyBarChart({ data }: { data: WeeklyPoint[] }) {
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

export function ChannelPie({ data }: { data: ChannelShare[] }) {
  return (
    <div className="h-48">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie data={data} dataKey="value" nameKey="name" innerRadius={48} outerRadius={78} paddingAngle={3} stroke="none" isAnimationActive={false}>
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

export function CommissionChart({ data }: { data: DailyPoint[] }) {
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data}>
          {grid}
          <XAxis dataKey="day" {...axis} />
          <YAxis {...axis} />
          {tooltip}
          <Line type="monotone" dataKey="commission" name="Hoa hồng" stroke={color.violet} strokeWidth={3} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
