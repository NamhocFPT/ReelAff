"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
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
const grid = <CartesianGrid strokeDasharray="4 4" stroke={color.border} vertical={false} />;
const tipStyle = {
  background: color.surface,
  border: `1px solid ${color.border}`,
  borderRadius: 12,
  color: color.text,
  boxShadow: "0 8px 24px rgb(15 23 42 / 0.15)",
};
const tooltip = <Tooltip contentStyle={tipStyle} cursor={{ fill: color.surface2, opacity: 0.6 }} />;

/** Dải màu nhạt dưới đường (kiểu biểu đồ vùng). */
function Fade({ id, c }: { id: string; c: string }) {
  return (
    <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stopColor={c} stopOpacity={0.28} />
      <stop offset="100%" stopColor={c} stopOpacity={0} />
    </linearGradient>
  );
}

/** Video tạo ra (vùng xanh) và video đã đăng (đường tím) mỗi ngày, 14 ngày gần nhất. */
export function OutputChart({ data }: { data: DashboardData["output"] }) {
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ left: -16, right: 8, top: 8 }}>
          <defs>
            <Fade id="fade-created" c={color.primary} />
            <Fade id="fade-published" c={color.violet} />
          </defs>
          {grid}
          <XAxis dataKey="day" {...axis} interval="preserveStartEnd" minTickGap={16} />
          <YAxis allowDecimals={false} {...axis} />
          <Tooltip contentStyle={tipStyle} />
          <Legend wrapperStyle={{ color: color.textMuted, fontSize: 12 }} iconType="circle" />
          <Area
            type="monotone"
            dataKey="created"
            name="Video tạo ra"
            stroke={color.primary}
            strokeWidth={3}
            fill="url(#fade-created)"
            dot={false}
            activeDot={{ r: 5 }}
          />
          <Area
            type="monotone"
            dataKey="published"
            name="Đã đăng"
            stroke={color.violet}
            strokeWidth={3}
            fill="url(#fade-published)"
            dot={false}
            activeDot={{ r: 5 }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Hoa hồng (đường tím liền) + số đơn (đường mint nét đứt) theo tháng. */
export function SalesLineChart({ data }: { data: DashboardData["monthly"] }) {
  return (
    <div className="h-64">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={data}>
          <defs>
            <Fade id="fade-commission" c={color.primary} />
          </defs>
          {grid}
          <XAxis dataKey="month" {...axis} />
          <YAxis yAxisId="rev" {...axis} tickFormatter={formatCompactVnd} />
          <YAxis yAxisId="orders" orientation="right" allowDecimals={false} {...axis} />
          <Tooltip contentStyle={tipStyle} />
          <Legend wrapperStyle={{ color: color.textMuted, fontSize: 12 }} iconType="circle" />
          <Area
            yAxisId="rev"
            type="monotone"
            dataKey="commission"
            name="Hoa hồng (₫)"
            stroke={color.primary}
            strokeWidth={3}
            fill="url(#fade-commission)"
            dot={false}
          />
          <Line
            yAxisId="orders"
            type="monotone"
            dataKey="orders"
            name="Đơn hàng"
            stroke={color.violet}
            strokeWidth={2}
            strokeDasharray="6 6"
            dot={false}
          />
        </ComposedChart>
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
          <Bar dataKey="reels" name="Reels" fill={color.primary} radius={[8, 8, 8, 8]} barSize={14} background={{ fill: color.surface2, radius: 8 }} />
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
              <Cell key={d.name} fill={[color.primary, color.violet, color.mint, color.amber][i % 4]} />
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
          <Tooltip contentStyle={tipStyle} formatter={(v) => formatVnd(Number(v))} />
          <Line type="monotone" dataKey="commission" name="Hoa hồng" stroke={color.primary} strokeWidth={3} dot={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
