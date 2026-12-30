import { CalendarClock, CalendarDays, ClipboardCheck, ClipboardList, Link2, Package, Send, Store } from "lucide-react";
import Link from "next/link";

import { AutopilotDigestCard } from "@/features/autopilot/AutopilotView";
import { ConnectionBanner } from "@/features/connections/ConnectionStatus";
import { QuickStart } from "@/features/home/QuickStart";
import { OnboardingChecklist } from "@/features/onboarding/OnboardingChecklist";
import { OutputChart, SalesLineChart, StatusPie, WeeklyBarChart } from "@/components/charts/LazyCharts";
import { Mascot } from "@/components/mascot/Mascot";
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
        className="rounded-full bg-primary px-5 py-2 text-sm font-semibold text-on-accent shadow-sm shadow-primary/25 transition hover:brightness-110"
      >
        Kết nối trong Cài đặt
      </Link>
    </div>
  );
}

const PIE_SWATCH = ["bg-primary", "bg-violet", "bg-mint", "bg-amber"] as const;

/** Ô số nhỏ trong thẻ chào: icon màu nhạt + số + nhãn. */
function MiniStat({ icon: Icon, tile, value, label, href }: { icon: typeof Send; tile: string; value: number; label: string; href: string }) {
  return (
    <Link href={href} className="group flex items-center gap-3 rounded-2xl p-1.5 transition hover:bg-surface-2">
      <span className={`flex size-11 shrink-0 items-center justify-center rounded-2xl ${tile}`}>
        <Icon size={20} aria-hidden />
      </span>
      <span>
        <span className="block text-lg font-bold leading-tight tabular-nums">
          <CountUp value={value} format={formatNumber} />
        </span>
        <span className="block text-xs text-muted group-hover:text-text">{label}</span>
      </span>
    </Link>
  );
}

export function DashboardView({ data, now = new Date() }: { data: DashboardData; now?: Date }) {
  const pie = data.order_status.map((s) => ({ name: orderStatusLabel(s.status), value: s.count }));
  const hasMonthly = data.monthly.some((m) => m.commission || m.orders);
  const hasWeekly = data.weekly.some((w) => w.reels);
  const output = data.output ?? [];
  const hasOutput = output.some((o) => o.created || o.published);
  const weekReels = data.weekly.reduce((n, w) => n + w.reels, 0);
  const scheduled = data.video_status?.scheduled ?? 0;
  const upcoming = data.upcoming ?? [];
  const top = data.top_products ?? [];
  const summary =
    weekReels > 0
      ? `Tuần này bạn đã đăng ${weekReels} Reels. Giữ nhịp 2–3 Reels mỗi ngày nhé.`
      : data.pending_review > 0
        ? `Có ${data.pending_review} video đang chờ bạn duyệt trước khi đăng.`
        : "Tạo video đầu tiên của tuần — app làm từ ý tưởng đến video, bạn chỉ cần duyệt.";

  return (
    <div className="stagger min-w-0 space-y-6">
      <AutopilotDigestCard />
      {/* Thẻ chào + biểu đồ sản lượng video (kiểu analytics) */}
      <section className="grid grid-cols-1 gap-6 rounded-[24px] border border-border bg-surface p-6 shadow-[var(--shadow-card)] xl:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]">
        <div className="flex flex-col">
          <div className="flex items-center gap-4">
            <Mascot
              directions="/mascots/me-directions.webp"
              reactions="/mascots/me-reactions.webp"
              size={84}
              label="mascot cá nhân"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <h2 className="text-xl font-semibold tracking-tight md:text-2xl">Xin chào, {data.greeting_name}</h2>
                <span className="hidden text-xs text-muted md:inline xl:hidden 2xl:inline">
                  Bấm <kbd className="rounded bg-surface-2 px-1.5">?</kbd> để xem phím tắt
                </span>
              </div>
              <p className="mt-1 text-sm text-muted">{summary}</p>
            </div>
          </div>
          <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3 xl:grid-cols-1">
            <MiniStat icon={ClipboardCheck} tile="bg-amber/15 text-amber" value={data.pending_review} label="Chờ duyệt" href="/queue#review" />
            <MiniStat icon={CalendarClock} tile="bg-primary/15 text-primary" value={scheduled} label="Đã lên lịch đăng" href="/queue" />
            <MiniStat icon={Send} tile="bg-green/15 text-green" value={weekReels} label="Reels đã đăng tuần này" href="/videos" />
          </div>
        </div>
        <div className="min-w-0">
          <div className="mb-3">
            <h2 className="text-lg font-semibold tracking-tight">Sản lượng video</h2>
            <p className="text-sm text-muted">14 ngày gần nhất · video tạo ra và đã đăng</p>
          </div>
          {hasOutput ? (
            <OutputChart data={output} />
          ) : (
            <EmptyState
              icon={CalendarDays}
              title="Chưa có video nào trong 14 ngày qua"
              description="Biểu đồ hiện khi bạn tạo hoặc đăng video."
              action={{ href: "/create", label: "Tạo video" }}
            />
          )}
        </div>
      </section>

      <QuickStart />
      <OnboardingChecklist />
      <ConnectBanner connections={data.connections} />
      {/* Đã nhập khoá nhưng kiểm tra lỗi / thiếu quyền */}
      <ConnectionBanner providers={["shopee", "facebook"]} include={["error", "warning"]} />

      <div className="stagger grid grid-cols-1 gap-4 sm:grid-cols-2 lg:gap-6 xl:grid-cols-4">
        {data.kpis.map((k, i) => (
          <div key={k.label} style={{ "--i": i } as React.CSSProperties}>
            <KpiCard kpi={k} />
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
        <Card
          title="Sản phẩm nổi bật"
          subtitle="Theo hoa hồng từ Reel, rồi số video đã làm"
          action={
            <Link href="/products" className="text-sm font-medium text-primary hover:underline">
              Tất cả sản phẩm
            </Link>
          }
        >
          {top.length ? (
            <ul aria-label="Sản phẩm nổi bật" className="-mx-6 divide-y divide-border">
              {top.map((p) => (
                <li key={p.id} className="flex items-center gap-4 px-6 py-3.5 transition-colors hover:bg-surface-2/50">
                  {p.image ? (
                    // eslint-disable-next-line @next/next/no-img-element -- ảnh thật của sản phẩm (Shopee / tải lên)
                    <img src={p.image} alt="" className="size-12 shrink-0 rounded-xl object-cover" />
                  ) : (
                    <span className="flex size-12 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-muted">
                      <Package size={20} aria-hidden />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <Link href="/products" className="line-clamp-2 text-sm font-semibold hover:text-primary">
                      {p.name}
                    </Link>
                    <p className="text-xs text-muted tabular-nums">{formatVnd(p.price)}</p>
                  </div>
                  <div className="hidden text-right sm:block">
                    <p className="text-sm font-semibold tabular-nums">{formatNumber(p.videos)}</p>
                    <p className="text-xs text-muted">video</p>
                  </div>
                  <div className="w-24 text-right">
                    <p className="text-sm font-semibold tabular-nums">{p.commission ? formatVnd(p.commission) : "—"}</p>
                    <p className="text-xs text-muted">hoa hồng</p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              icon={Package}
              title="Chưa có sản phẩm nào có video"
              description="Lưu sản phẩm có ảnh thật rồi tạo video để thấy bảng này."
              action={{ href: "/products", label: "Mở Sản phẩm" }}
            />
          )}
        </Card>

        <Card
          title="Lịch đăng sắp tới"
          subtitle="Video đã duyệt và xếp giờ"
          action={
            <Link href="/queue" className="text-sm font-medium text-primary hover:underline">
              Hàng đợi
            </Link>
          }
        >
          {upcoming.length ? (
            <ol aria-label="Sắp đăng" className="relative ml-1.5 space-y-4 border-l border-border pl-5">
              {upcoming.map((u) => (
                <li key={u.id} className="relative">
                  <span aria-hidden className="absolute -left-[27px] top-1 size-3 rounded-full border-2 border-surface bg-primary" />
                  <p className="text-xs font-semibold tabular-nums text-primary">{u.at}</p>
                  <Link href={`/videos/${u.id}`} className="line-clamp-2 text-sm font-medium hover:text-primary">
                    {u.title}
                  </Link>
                  {u.product && <p className="truncate text-xs text-muted">{u.product}</p>}
                </li>
              ))}
            </ol>
          ) : (
            <p className="rounded-2xl bg-surface-2/60 px-4 py-3 text-sm text-muted">
              Chưa có video nào được xếp lịch. Duyệt video ở Hàng đợi đăng rồi chọn giờ.
            </p>
          )}
          <div className="mt-5 border-t border-border pt-5">
            <Calendar year={now.getFullYear()} month={now.getMonth()} today={now.getDate()} marked={data.scheduled_days} />
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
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

        <aside
          aria-label="Thống kê nhanh"
          className="animate-fade-up space-y-6 self-start rounded-[24px] border border-border bg-surface p-6 shadow-[var(--shadow-card)]"
        >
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

          <ul className="space-y-2" aria-label="Chỉ số">
            {data.stats.map((s) => (
              <li key={s.label} className="flex items-center justify-between rounded-2xl bg-surface-2/70 px-4 py-2.5">
                <span className="text-sm text-muted">{s.label}</span>
                <span className="font-semibold tabular-nums">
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
                    <div className="h-2 rounded-full bg-primary transition-[width] duration-700 ease-out" style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </aside>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[340px_minmax(0,1fr)]">
        <Card title="Reels tuần này" subtitle="Tối đa 2–3 Reels/ngày">
          {hasWeekly ? <WeeklyBarChart data={data.weekly} /> : <EmptyState icon={CalendarClock} title="Tuần này chưa đăng Reel nào" />}
        </Card>
        <Card
          title="Video gần đây"
          subtitle="6 video mới nhất · hoa hồng theo Sub ID của Reel"
          action={
            <Link href="/videos" className="text-sm font-medium text-primary hover:underline">
              Kho video
            </Link>
          }
        >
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
              { key: "com", header: "Hoa hồng", align: "right", render: (r) => (r.commission ? formatVnd(r.commission) : "—") },
              { key: "status", header: "Trạng thái", render: (r) => <StatusBadge status={r.status} /> },
            ]}
          />
        </Card>
      </div>
    </div>
  );
}
