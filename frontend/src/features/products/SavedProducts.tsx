"use client";

import { Clapperboard, Copy, Link2, Trash2 } from "lucide-react";
import Link from "next/link";
import { useState, type FormEvent } from "react";

import { Button, Card } from "@/components/ui/Card";
import { EmptyState, Notice } from "@/components/ui/Feedback";
import { LoadError } from "@/components/ui/PageState";
import { api } from "@/lib/api";
import { formatPercent, formatVnd } from "@/lib/format";
import type { Product } from "@/lib/types";
import type { Resource } from "@/lib/useApi";

/** Nhãn cho 5 Sub ID theo quy ước (docs/SHOPEE_OPEN_API.md). */
const SUB_LABELS = ["Kênh", "Mã Reel", "Template", "Hook", "Giọng"];

function LinkForm({ product, voices, onDone }: { product: Product; voices: string[]; onDone: (p: Product) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      onDone(
        await api.createShortLink(product.id, {
          reel: String(f.get("reel") || "") || undefined,
          template: String(f.get("template") || "reviewnhanh"),
          hook: String(f.get("hook") || "") || undefined,
          voice: String(f.get("voice") || "") || undefined,
        }),
      );
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const input = "w-full rounded-xl bg-surface px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-primary/60";
  return (
    <form onSubmit={onSubmit} className="animate-pop mt-3 space-y-3 rounded-2xl bg-surface-2 p-4">
      <p className="text-xs text-muted">
        Sub ID: <b>fbreel</b> - mã Reel - template - hook - giọng. Chỉ giữ chữ thường không dấu và số.
      </p>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <input name="reel" placeholder={`Mã Reel (mặc định p${product.id})`} aria-label="Mã Reel" className={input} />
        <input name="template" defaultValue="reviewnhanh" aria-label="Template" className={input} />
        <input name="hook" placeholder="Hook (vd h1)" aria-label="Hook" className={input} />
        <select name="voice" aria-label="Giọng" className={input} defaultValue="">
          <option value="">Giọng (tuỳ chọn)</option>
          {voices.map((v) => (
            <option key={v}>{v}</option>
          ))}
        </select>
      </div>
      <button
        type="submit"
        disabled={busy}
        className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-accent disabled:opacity-60"
      >
        {busy ? "Đang tạo link..." : "Tạo link Shopee"}
      </button>
    </form>
  );
}

export function SavedProducts({ resource, voices }: { resource: Resource<Product[]>; voices: string[] }) {
  const { data, error, loading, reload, setData } = resource;
  const [openId, setOpenId] = useState<number | null>(null);
  const [copied, setCopied] = useState<number | null>(null);

  const replace = (p: Product) => setData((prev) => prev?.map((x) => (x.id === p.id ? p : x)));

  async function remove(p: Product) {
    if (!window.confirm(`Xoá "${p.name}" khỏi danh sách đã lưu?`)) return;
    await api.deleteProduct(p.id);
    setData((prev) => prev?.filter((x) => x.id !== p.id));
  }

  async function copy(p: Product) {
    if (!p.aff_link) return;
    await navigator.clipboard?.writeText(p.aff_link);
    setCopied(p.id);
    setTimeout(() => setCopied(null), 1500);
  }

  return (
    <Card title="Sản phẩm đã lưu" subtitle="Tạo link affiliate (kèm Sub ID) để gắn vào bình luận đầu của Reel">
      {error ? (
        <LoadError error={error} onRetry={reload} />
      ) : loading || !data ? (
        <div className="space-y-3">
          {[0, 1].map((i) => (
            <div key={i} className="skeleton h-16" />
          ))}
        </div>
      ) : data.length === 0 ? (
        <EmptyState
          icon={Link2}
          title="Chưa lưu sản phẩm nào"
          description="Tìm sản phẩm Shopee ở trên rồi bấm “Lưu sản phẩm”."
        />
      ) : (
        <ul className="stagger divide-y divide-surface-2">
          {data.map((p, i) => (
            <li key={p.id} className="py-4" style={{ "--i": i } as React.CSSProperties}>
              <div className="flex flex-wrap items-center gap-4">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium" title={p.name}>
                    {p.name}
                  </p>
                  <p className="text-xs text-muted">
                    {formatVnd(p.price)} · HH {formatPercent(p.commission_rate)} ≈ {formatVnd(p.commission)} · {p.shop_name}
                  </p>
                  {p.aff_link && (
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs">
                      <a href={p.aff_link} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                        {p.aff_link}
                      </a>
                      {p.sub_id?.split("-").map((s, idx) => (
                        <span key={idx} title={SUB_LABELS[idx]} className="rounded-full bg-surface-2 px-2 py-0.5 text-muted">
                          {s || "—"}
                        </span>
                      ))}
                    </p>
                  )}
                </div>
                <div className="flex gap-2">
                  {p.aff_link && (
                    <Button onClick={() => void copy(p)}>
                      <Copy size={16} /> {copied === p.id ? "Đã chép!" : "Chép link"}
                    </Button>
                  )}
                  <Button variant="primary" onClick={() => setOpenId(openId === p.id ? null : p.id)}>
                    <Link2 size={16} /> {p.aff_link ? "Tạo lại link" : "Tạo link"}
                  </Button>
                  <Link href={`/videos/new?product=${p.id}`} className="inline-flex items-center gap-2 rounded-full bg-surface-2 px-4 py-2 text-sm font-medium hover:brightness-125">
                    <Clapperboard size={16} /> Tạo video
                  </Link>
                  <Button aria-label={`Xoá ${p.name}`} onClick={() => void remove(p)} className="text-danger">
                    <Trash2 size={16} />
                  </Button>
                </div>
              </div>
              {openId === p.id && (
                <LinkForm
                  product={p}
                  voices={voices}
                  onDone={(np) => {
                    replace(np);
                    setOpenId(null);
                  }}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}
