"use client";

import { BarChart3, RefreshCw } from "lucide-react";
import { useState, type FormEvent } from "react";

import { CommissionChart } from "@/components/charts/LazyCharts";
import { Card } from "@/components/ui/Card";
import { CountUp } from "@/components/ui/CountUp";
import { DataTable } from "@/components/ui/DataTable";
import { EmptyState, Notice } from "@/components/ui/Feedback";
import { LoadError, PageSkeleton } from "@/components/ui/PageState";
import { ConnectionBanner } from "@/features/connections/ConnectionStatus";
import { api } from "@/lib/api";
import { formatNumber, formatVnd } from "@/lib/format";
import { orderStatusLabel } from "@/lib/labels";
import type { SubIdRow, Totals } from "@/lib/types";
import { useApi } from "@/lib/useApi";

function TierCard({ title, hint, totals, tone }: { title: string; hint: string; totals: Totals; tone: string }) {
  return (
    <div className="lift rounded-[24px] border border-border bg-surface p-6 shadow-[var(--shadow-card)]">
      <p className="flex items-center gap-2 text-sm font-medium text-muted">
        <span aria-hidden className={`size-2.5 rounded-full ${tone}`} />
        {title}
      </p>
      <p className="mt-3 text-3xl font-bold tabular-nums">
        <CountUp value={totals.commission} format={formatVnd} />
      </p>
      <p className="mt-1 text-xs text-muted">
        {formatNumber(totals.orders)} đơn · doanh số {formatVnd(totals.amount)}
      </p>
      <p className="mt-3 text-xs text-muted">{hint}</p>
    </div>
  );
}

export function ReportsView() {
  const [days, setDays] = useState(30);
  const { data, error, loading, reload } = useApi(() => api.reportSummary(days), [days]);
  const [busy, setBusy] = useState<"sync" | "validated" | null>(null);
  const [msg, setMsg] = useState<{ kind: "error" | "success"; text: string } | null>(null);

  async function sync() {
    setBusy("sync");
    setMsg(null);
    try {
      const r = await api.syncReport(Math.min(days, 90));
      setMsg({ kind: "success", text: `Đã đồng bộ ${r.conversions} chuyển đổi (${r.items} sản phẩm).` });
      await reload();
    } catch (e) {
      setMsg({ kind: "error", text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  }

  async function syncValidated(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const id = Number(new FormData(e.currentTarget).get("validation_id"));
    if (!id) return setMsg({ kind: "error", text: "Nhập mã đợt đối soát (validationId)." });
    setBusy("validated");
    setMsg(null);
    try {
      const r = await api.syncValidated(id);
      setMsg({ kind: "success", text: `Đã nhập ${r.conversions} chuyển đổi đã đối soát.` });
      await reload();
    } catch (err) {
      setMsg({ kind: "error", text: (err as Error).message });
    } finally {
      setBusy(null);
    }
  }

  if (error) return <LoadError error={error} onRetry={reload} />;
  if (loading && !data) return <PageSkeleton cards={3} />;
  if (!data) return null;

  const hasData = data.provisional.items > 0 || data.validated.items > 0;

  return (
    <div className="space-y-6">
      <ConnectionBanner providers={["shopee"]} />
      <Card
        title="Đồng bộ từ Shopee"
        subtitle="Báo cáo tạm tính lấy theo ngày mua; số đã đối soát nhập theo từng đợt (validationId)."
        action={
          <select
            aria-label="Khoảng thời gian"
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
            className="rounded-full bg-surface-2 px-4 py-2 text-sm outline-none"
          >
            <option value={7}>7 ngày qua</option>
            <option value={30}>30 ngày qua</option>
            <option value={90}>90 ngày qua</option>
          </select>
        }
      >
        {!data.connected ? (
          <EmptyState
            icon={BarChart3}
            title="Chưa kết nối Shopee Affiliate"
            description="Nhập App ID và Secret trong Cài đặt để lấy báo cáo hoa hồng."
            action={{ href: "/settings?tab=connections#shopee", label: "Mở Cài đặt" }}
          />
        ) : (
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => void sync()}
              disabled={busy !== null}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-on-accent disabled:opacity-60"
            >
              <RefreshCw size={16} className={busy === "sync" ? "animate-spin" : ""} />
              {busy === "sync" ? "Đang đồng bộ..." : `Đồng bộ ${days} ngày`}
            </button>
            <form onSubmit={syncValidated} className="flex items-center gap-2">
              <input
                name="validation_id"
                inputMode="numeric"
                placeholder="validationId"
                aria-label="Mã đợt đối soát"
                className="w-40 rounded-full bg-surface-2 px-4 py-2.5 text-sm outline-none"
              />
              <button
                type="submit"
                disabled={busy !== null}
                className="rounded-full bg-surface-2 px-4 py-2.5 text-sm font-medium hover:brightness-125 disabled:opacity-60"
              >
                {busy === "validated" ? "Đang nhập..." : "Nhập đợt đối soát"}
              </button>
            </form>
          </div>
        )}
        {msg && (
          <div className="mt-4">
            <Notice kind={msg.kind}>{msg.text}</Notice>
          </div>
        )}
      </Card>

      <div className="stagger grid grid-cols-1 gap-6 md:grid-cols-2">
        <TierCard
          title={`Hoa hồng tạm tính (${data.days} ngày)`}
          hint="conversionReport — còn đơn chờ, có thể bị huỷ. Không tính đơn huỷ / chưa thanh toán."
          totals={data.provisional}
          tone="bg-mint"
        />
        <TierCard
          title="Hoa hồng đã đối soát"
          hint="validatedReport — số Shopee đã chốt, dùng làm doanh thu thật."
          totals={data.validated}
          tone="bg-primary"
        />
      </div>

      {hasData ? (
        <>
          <Card title="Hoa hồng tạm tính theo ngày">
            <CommissionChart data={data.daily} />
          </Card>
          <div className="grid grid-cols-1 gap-6 xl:grid-cols-[1fr_320px]">
            <Card title="Theo Sub ID" subtitle="kênh - mã Reel - template - hook - giọng">
              <DataTable<SubIdRow>
                rows={data.by_sub_id}
                rowKey={(r) => r.sub_ids}
                columns={[
                  { key: "sub", header: "Sub ID", render: (r) => <code className="text-xs">{r.sub_ids}</code> },
                  { key: "orders", header: "Đơn", align: "right", render: (r) => formatNumber(r.orders) },
                  { key: "amount", header: "Doanh số", align: "right", render: (r) => formatVnd(r.amount) },
                  { key: "com", header: "Hoa hồng", align: "right", render: (r) => formatVnd(r.commission) },
                ]}
              />
            </Card>
            <Card title="Trạng thái đơn">
              <ul className="space-y-2 text-sm">
                {data.by_status.map((s) => (
                  <li key={s.status} className="flex justify-between rounded-2xl bg-surface-2 px-4 py-3">
                    <span className="text-muted">{orderStatusLabel(s.status)}</span>
                    <span className="font-semibold">{formatNumber(s.count)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          </div>
        </>
      ) : (
        data.connected && (
          <Card>
            <EmptyState
              icon={BarChart3}
              title="Chưa có dữ liệu chuyển đổi"
              description="Bấm “Đồng bộ” để lấy đơn hàng phát sinh từ link affiliate của bạn."
            />
          </Card>
        )
      )}
    </div>
  );
}
