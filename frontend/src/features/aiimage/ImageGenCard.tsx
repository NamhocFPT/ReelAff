"use client";

import { ImageIcon, Loader2, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";

import { Button, Card } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Feedback";
import { api, ApiError } from "@/lib/api";
import type { ImageGenResult, ImageKind } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const vnd = (n: number) => `${Math.round(n).toLocaleString("vi-VN")}đ`;

/** Tạo ảnh AI (Gemini): cảnh nền, nhân vật, ảnh bìa theo phong cách phẳng của kênh. */
export function ImageGenCard({ onCreated }: { onCreated?: () => void }) {
  const opts = useApi(api.imageOptions);
  const [kind, setKind] = useState<ImageKind>("background");
  const [desc, setDesc] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<ImageGenResult[]>([]);
  const o = opts.data;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (desc.trim().length < 5) return;
    setBusy(true);
    setError(null);
    try {
      const r = await api.generateImage(kind, desc.trim());
      setDone((d) => [r, ...d].slice(0, 6));
      opts.setData((x) => (x ? { ...x, budget: r.budget } : x));
      onCreated?.();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Tạo ảnh AI (Gemini)" subtitle="Cảnh nền, nhân vật, ảnh bìa theo màu và phong cách phẳng của kênh. Ảnh lưu vào Cảnh nền, dùng lại cho cảnh bất kỳ.">
      {o && !o.connected ? (
        <p className="text-sm text-muted">
          Cần khoá Gemini:{" "}
          <Link href="/settings#gemini" className="text-primary underline">
            Cài đặt → Gemini
          </Link>
          .
        </p>
      ) : (
        <form onSubmit={submit} className="space-y-3">
          <div role="radiogroup" aria-label="Loại ảnh" className="flex flex-wrap gap-2">
            {(o?.kinds ?? []).map((k) => (
              <button key={k.id} type="button" role="radio" aria-checked={kind === k.id} onClick={() => setKind(k.id)} className={`whitespace-nowrap rounded-full px-4 py-1.5 text-sm ${kind === k.id ? "bg-primary font-semibold text-on-accent" : "bg-surface-2 hover:text-primary"}`}>
                {k.label} <span className="text-xs opacity-70">{k.aspect}</span>
              </button>
            ))}
          </div>
          <label className="block space-y-1 text-sm">
            <span>Mô tả ngắn</span>
            <textarea aria-label="Mô tả ảnh" value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={300} rows={2} placeholder={kind === "character" ? "vd: chú mèo đầu bếp đội mũ trắng, vui vẻ" : kind === "cover" ? "vd: góc bếp gọn gàng buổi sáng, nắng nhẹ" : "vd: bãi biển lúc hoàng hôn có cây dừa"} className="w-full resize-y rounded-2xl bg-surface-2 px-3 py-2 outline-none focus-visible:ring-2 focus-visible:ring-primary" />
          </label>
          <p className="text-xs text-muted">Không vẽ sản phẩm, logo, thương hiệu hay người thật — cảnh sản phẩm luôn dùng ảnh thật. Ảnh AI cần bật thanh toán cho dự án Google của khoá (không có gói miễn phí).</p>
          <div className="flex flex-wrap items-center gap-3">
            <Button type="submit" variant="primary" disabled={busy || desc.trim().length < 5} className="whitespace-nowrap">
              {busy ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Sparkles size={15} aria-hidden />} Tạo ảnh · khoảng {o ? vnd(o.vnd_per_image) : "…"}
            </Button>
            {o && (
              <span className="text-xs text-muted">
                Chi phí AI tháng này: {vnd(o.budget.spent_vnd)}
                {o.budget.cap_vnd ? ` / ${vnd(o.budget.cap_vnd)}` : ""}
              </span>
            )}
          </div>
          {error && <Notice kind="error">{error}</Notice>}
          {done.length > 0 && (
            <ul aria-label="Ảnh vừa tạo" className="grid grid-cols-3 gap-2 sm:grid-cols-6">
              {done.map((r) => (
                <li key={r.asset.id} className="min-w-0">
                  <a href={r.asset.url} target="_blank" rel="noreferrer" title={r.asset.title} className="block overflow-hidden rounded-xl bg-surface-2">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={r.asset.url} alt={r.asset.title} className={`w-full object-cover ${r.asset.kind === "character" ? "aspect-square" : "aspect-[9/16]"}`} />
                  </a>
                </li>
              ))}
            </ul>
          )}
          {done.length === 0 && !busy && (
            <p className="inline-flex items-center gap-1.5 text-xs text-muted">
              <ImageIcon size={13} aria-hidden /> Ảnh tạo xong nằm trong mục “Cảnh nền” bên dưới, chọn “Dùng cho cảnh” để gắn vào video.
            </p>
          )}
        </form>
      )}
    </Card>
  );
}
