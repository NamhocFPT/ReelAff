"use client";

import { FormEvent, useState } from "react";
import { Button, Card } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import type { AiUsage } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const vnd = (n: number) => `${Math.round(n).toLocaleString("vi-VN")}đ`;
const num = (n: number) => n.toLocaleString("vi-VN");
const fieldCls = "w-full rounded-xl bg-surface-2 px-3 py-2.5 text-sm outline-none focus:ring-2 focus:ring-primary";

function Meter({ u }: { u: AiUsage }) {
  const pct = u.cap_vnd ? Math.min(100, (u.spent_vnd / u.cap_vnd) * 100) : 0;
  const tone = u.over ? "bg-danger" : u.warning ? "bg-amber" : "bg-primary";
  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-2xl font-bold">{vnd(u.spent_vnd)}</p>
        <p className="text-sm text-muted">{u.cap_vnd ? `trên ngân sách ${vnd(u.cap_vnd)} · tháng ${u.month}` : `tháng ${u.month} · chưa đặt ngân sách`}</p>
      </div>
      {u.cap_vnd > 0 && (
        <div className="mt-2 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label="Đã dùng so với ngân sách" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100}>
          <div className={`h-full ${tone}`} style={{ width: `${pct}%` }} />
        </div>
      )}
      <p className="mt-2 text-xs text-muted">
        {num(u.requests)} lần gọi AI · {num(u.tokens)} token{u.failed ? ` · ${u.failed} lần lỗi (không tính tiền)` : ""}
      </p>
      {u.over ? (
        <p role="alert" className="mt-3 rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">
          Đã chạm ngân sách tháng này. Lái tự động tạm dừng tạo video mới{u.hard_stop ? "; các tính năng AI dùng mẫu có sẵn tới tháng sau." : "."}
        </p>
      ) : u.warning ? (
        <p role="status" className="mt-3 rounded-xl bg-amber/15 px-3 py-2 text-sm">
          Đã dùng hơn {u.warn_percent}% ngân sách tháng.
        </p>
      ) : null}
    </div>
  );
}

function Breakdown({ title, items }: { title: string; items: AiUsage["by_feature"] }) {
  return (
    <div className="min-w-0">
      <p className="mb-2 text-sm font-medium">{title}</p>
      {items.length === 0 ? (
        <p className="text-xs text-muted">Chưa có lần gọi nào.</p>
      ) : (
        <ul className="divide-y divide-border text-sm">
          {items.map((i) => (
            <li key={i.key} className="flex items-center justify-between gap-3 py-1.5">
              <span className="min-w-0 truncate">{i.label}</span>
              <span className="shrink-0 whitespace-nowrap text-muted">
                {num(i.requests)} lần · {vnd(i.vnd)}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AiCostCard() {
  const toast = useToast();
  const state = useApi(api.aiUsage);
  const [form, setForm] = useState<{ monthly_vnd: string; warn_percent: number; hard_stop: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const u = state.data && Array.isArray(state.data.by_feature) ? state.data : null;
  const f = form ?? (u ? { monthly_vnd: u.cap_vnd ? String(u.cap_vnd) : "", warn_percent: u.warn_percent, hard_stop: u.hard_stop } : null);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!f) return;
    setBusy(true);
    try {
      const r = await api.saveAiBudget({ monthly_vnd: Number(f.monthly_vnd || 0), warn_percent: f.warn_percent, hard_stop: f.hard_stop });
      state.setData(() => r);
      setForm(null);
      toast({ kind: "success", title: "Đã lưu ngân sách AI" });
    } catch (err) {
      toast({ kind: "error", title: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Chi phí AI" subtitle="Mỗi lần ứng dụng gọi Gemini/Claude đều được ghi lại. Số tiền là ƯỚC TÍNH theo bảng giá công khai; số thật xem trên trang thanh toán của nhà cung cấp. Gemini gói miễn phí có thể là 0đ.">
      {!u || !f ? (
        <p className="text-sm text-muted">{state.error ? "Không tải được sổ chi phí." : "Đang tải…"}</p>
      ) : (
        <div className="space-y-6">
          <Meter u={u} />
          <div className="grid gap-6 md:grid-cols-2">
            <Breakdown title="Theo tính năng" items={u.by_feature} />
            <Breakdown title="Theo nhà cung cấp" items={u.by_provider} />
          </div>
          <form onSubmit={save} className="grid gap-4 rounded-2xl bg-surface-2/50 p-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] sm:items-end" aria-label="Ngân sách AI">
            <label className="block space-y-1.5">
              <span className="text-sm text-muted">Ngân sách mỗi tháng (đ)</span>
              <input aria-label="Ngân sách mỗi tháng" inputMode="numeric" className={fieldCls} value={f.monthly_vnd} placeholder="0 = không giới hạn" onChange={(e) => setForm({ ...f, monthly_vnd: e.target.value.replace(/[^\d]/g, "") })} />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm text-muted">Cảnh báo khi dùng tới</span>
              <select aria-label="Cảnh báo khi dùng tới" className={fieldCls} value={f.warn_percent} onChange={(e) => setForm({ ...f, warn_percent: Number(e.target.value) })}>
                {[50, 70, 80, 90].map((p) => (
                  <option key={p} value={p}>
                    {p}%
                  </option>
                ))}
              </select>
            </label>
            <Button type="submit" variant="primary" className="justify-center whitespace-nowrap" disabled={busy}>
              Lưu ngân sách
            </Button>
            <label className="flex items-start gap-2 text-sm sm:col-span-3">
              <input type="checkbox" className="mt-1" checked={f.hard_stop} onChange={(e) => setForm({ ...f, hard_stop: e.target.checked })} />
              <span>
                Vượt ngân sách thì ngừng gọi AI (dùng mẫu có sẵn) tới tháng sau.
                <span className="block text-xs text-muted">Không chọn: chỉ cảnh báo, và Lái tự động vẫn tạm dừng tạo video mới khi vượt.</span>
              </span>
            </label>
          </form>
          {u.recent.length > 0 && (
            <details>
              <summary className="cursor-pointer text-sm font-medium">20 lần gọi gần nhất</summary>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full min-w-[520px] text-left text-xs">
                  <thead className="text-muted">
                    <tr>
                      <th className="py-1 font-normal">Lúc</th>
                      <th className="py-1 font-normal">Tính năng</th>
                      <th className="py-1 font-normal">AI</th>
                      <th className="py-1 text-right font-normal">Token vào/ra</th>
                      <th className="py-1 text-right font-normal">Ước tính</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {u.recent.map((r) => (
                      <tr key={r.id}>
                        <td className="whitespace-nowrap py-1">{new Date(r.at).toLocaleString("vi-VN", { hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })}</td>
                        <td className="py-1">{r.feature}</td>
                        <td className="py-1">{r.provider}</td>
                        <td className="whitespace-nowrap py-1 text-right">
                          {num(r.input_tokens)}/{num(r.output_tokens)}
                        </td>
                        <td className="whitespace-nowrap py-1 text-right">{r.ok ? vnd(r.vnd) : "lỗi · 0đ"}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}
          <p className="text-xs text-muted">Bấm hai lần hoặc chạy lại một tác vụ bị lỗi sẽ không tính tiền hai lần: phần AI đã chạy xong được dùng lại.</p>
        </div>
      )}
    </Card>
  );
}
