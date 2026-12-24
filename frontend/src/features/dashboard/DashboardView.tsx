import { CalendarClock, ClipboardList, Link2, Store, Wand2 } from "lucide-react";
import Link from "next/link";

import { ConnectionBanner } from "@/features/connections/ConnectionStatus";
import { OnboardingChecklist } from "@/features/onboarding/OnboardingChecklist";
import { SalesLineChart, StatusPie, WeeklyBarChart } from "@/components/charts/LazyCharts";
import { Calendar } from "@/components/ui/Calendar";
import { Card } from "@/components/ui/Card";
import { CountUp } from "@/components/ui/CountUp";
import { DataTable } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/Feedback";
import { KpiCard } from "@/components/ui/KpiCard";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { formatNumber, formatVnd } from "@/lib/format";
import { orderStatusLabel } from "@/lib/labels";
import type { DashboardData, PostRow } from "@/lib/types";

function ConnectBanner({ connections }: { connections: DashboardData["connections"] }) {
  const missing = [
    !connections.shopee && { icon: Store, text: "Shopee Affiliate (tìm sản phẩm, tạo link, báo cáo hoa hồng)" },
    !connections.facebook && { icon: Link2, text: "Fanpage Facebook (đăng Reels sau khi duyệt)" },
  ].filter(Boolean) as { icon: typeof Store; text: string }[];
  if (!missing.length) return null;
  return (
    <div className="animate-fade-up flex flex-wrap items-center justify-between gap-4 rounded-[24px] border border-primary/30 bg-primary/5 p-5">
      <div className="space-y-1 text-sm">
        <p className="font-semibold text-primary">Chưa kết nối đủ tài khoản</p>
        {missing.map(({ icon: Icon, text }) => (
          <p key={text} className="flex items-center gap-2 text-muted">
            <Icon size={16} /> {text}
          </p>
        ))}
      </div>
      <Link
        href="/settings?tab=connections"
        className="rounded-full bg-primary px-5 py-2 text-sm font-semibold text-on-accent transition hover:brightness-95"
      >
        Kết nối trong Cài đặt
      </Link>
    </div>
  );
}

const PIE_SWATCH = ["bg-violet", "bg-mint", "bg-primary", "bg-lilac"] as const;

export function DashboardView({ data, now = new Date() }: { data: DashboardData; now?: Date }) {
  const pie = data.order_status.map((s) => ({ name: orderStatusLabel(s.status), value: s.count }));
  const hasMonthly = data.monthly.some((m) => m.commission || m.orders);
  const hasWeekly = data.weekly.some((w) => w.reels);

  return (
    <div className="grid grid-cols-1 gap-6 2xl:grid-cols-[1fr_340px]">
      <div className="stagger min-w-0 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 className="text-2xl font-semibold tracking-tight md:text-3xl">Xin chào, {data.greeting_name}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href="/auto"
              className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-accent transition hover:brightness-95"
            >
              <Wand2 size={15} aria-hidden /> Tự động tạo video
            </Link>
            <Link
              href="/queue"
              className="inline-flex items-center gap-2 rounded-full border border-surface-2 bg-surface px-4 py-2 text-sm font-medium text-text transition hover:bg-surface-2"
            >
              <CalendarClock size={15} aria-hidden /> Hàng đợi đăng
            </Link>
          </div>
        </div>
        <OnboardingChecklist />
        <ConnectBanner connections={data.connections} />
        {/* Đã nhập khoá nhưng kiểm tra lỗi / thiếu quyền */}
        <ConnectionBanner providers={["shopee", "facebook"]} include={["error", "warning"]} />

        <div className="stagger grid grid-cols-[repeat(auto-fit,minmax(220px,1fr))] gap-4 lg:gap-6">
          {data.kpis.map((k, i) => (
            <div key={k.label} style={{ "--i": i } as React.CSSProperties}>
              <KpiCard kpi={k} />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_340px]">
          <Card title="Hoa hồng & đơn hàng" subtitle="6 tháng gần nhất · tạm tính (conversionReport)">
            {hasMonthly ? (
              <SalesLineChart data={data.monthly} />
            ) : (
              <EmptyState
                icon={ClipboardList}
                title="Chưa có đơn hàng"
                description="Đồng bộ báo cáo Shopee ở trang Báo cáo sau khi kết nối."
                action={{ href: "/reports", label: "Mở Báo cáo" }}
              />
            )}
          </Card>
          <Card title="Lịch đăng" action={<Link href="/queue" className="text-sm text-primary hover:underline">Hàng đợi đăng</Link>}>
            <Calendar
              year={now.getFullYear()}
              month={now.getMonth()}
              today={now.getDate()}
              marked={data.scheduled_days}
            />
          </Card>
        </div>

        <div className="grid grid-cols-1 gap-6 xl:grid-cols-[340px_1fr]">
          <Card title="Reels tuần này" subtitle="Tối đa 2–3 Reels/ngày">
            {hasWeekly ? (
              <WeeklyBarChart data={data.weekly} />
            ) : (
              <EmptyState icon={CalendarClock} title="Tuần này chưa đăng Reel nào" />
            )}
          </Card>
          <Card title="Chi tiết bài đăng" subtitle="6 video gần nhất · hoa hồng theo Sub ID của Reel">
            <DataTable<PostRow>
              rows={data.posts}
              rowKey={(r) => r.id}
              empty="Chưa có video nào. Lưu sản phẩm ở trang Sản phẩm để bắt đầu."
              columns={[
                {
                  key: "title",
                  header: "Video",
                  render: (r) => (
                    <Link href={`/videos/${r.id}`} className="font-medium transition hover:text-primary hover:underline">
                      {r.title}
                    </Link>
                  ),
                },
                { key: "product", header: "Sản phẩm", render: (r) => <span className="text-muted">{r.product}</span> },
                { key: "date", header: "Ngày", render: (r) => <span className="tabular-nums text-muted">{r.date}</span> },
                {
                  key: "com",
                  header: "Hoa hồng",
                  align: "right",
                  render: (r) => (r.commission ? formatVnd(r.commission) : "—"),
                },
                { key: "status", header: "Trạng thái", render: (r) => <StatusBadge status={r.status} /> },
              ]}
            />
          </Card>
        </div>
      </div>

      <aside aria-label="Thống kê nhanh" className="animate-fade-up space-y-6 self-start rounded-[24px] border border-surface-2/80 bg-surface p-6 2xl:sticky 2xl:top-[104px]">
        <div>
          <h2 className="text-lg font-semibold tracking-tight">Trạng thái đơn (30 ngày)</h2>
          {pie.length ? (
            <>
              <StatusPie data={pie} />
              <ul className="space-y-2.5 text-sm">
                {pie.map((c, i) => (
                  <li key={c.name} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 text-muted">
                      <span aria-hidden className={`size-2.5 shrink-0 rounded-full ${PIE_SWATCH[i % PIE_SWATCH.length]}`} />
                      {c.name}
                    </span>
                    <span className="font-medium tabular-nums">{formatNumber(c.value)}</span>
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="py-6 text-center text-sm text-muted">Chưa có dữ liệu đơn hàng.</p>
          )}
        </div>

        <ul className="space-y-4" aria-label="Chỉ số">
          {data.stats.map((s) => (
            <li key={s.label} className="flex items-center justify-between rounded-2xl bg-surface-2 px-4 py-3">
              <span className="text-sm text-muted">{s.label}</span>
              <span className="text-lg font-semibold tabular-nums">
                <CountUp value={s.value} format={s.format === "vnd" ? formatVnd : formatNumber} />
              </span>
            </li>
          ))}
        </ul>

        <div className="space-y-4">
          {data.progress.map((p) => {
            const pct = p.target ? Math.min(100, Math.round((p.value / p.target) * 100)) : 0;
            return (
              <div key={p.label}>
                <div className="mb-2 flex justify-between text-sm">
                  <span>{p.label}</span>
                  <span className="text-muted">
                    {formatNumber(p.value)} / {formatNumber(p.target)}
                  </span>
                </div>
                <div
                  role="progressbar"
                  aria-label={p.label}
                  aria-valuenow={pct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="h-2 overflow-hidden rounded-full bg-surface-2"
                >
                  <div
                    className="h-2 rounded-full bg-primary transition-[width] duration-700 ease-out"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </aside>
    </div>
  );
}

