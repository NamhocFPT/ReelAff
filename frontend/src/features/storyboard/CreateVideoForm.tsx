"use client";

import { Wand2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Card } from "@/components/ui/Card";
import { EmptyState, Notice } from "@/components/ui/Feedback";
import { LoadError, PageSkeleton } from "@/components/ui/PageState";
import { api } from "@/lib/api";
import type { Aspect, Product } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const field = "w-full rounded-xl bg-surface-2 px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-primary/60";

/** Khung kịch bản 4 phần để người dùng tự điền trải nghiệm thật (không bịa công dụng). */
export const scriptOutline = (name: string) =>
  [
    `Bạn đã biết tới ${name} chưa?`,
    "[Nỗi khó chịu bạn từng gặp, kể bằng lời của bạn.]",
    `[Điểm bạn thấy thật sự hữu ích ở ${name}.]`,
    "[Kết quả sau khi bạn dùng thử.]",
    "Link sản phẩm mình để ở bình luận đầu tiên nhé!",
  ].join("\n");

export function CreateVideoForm({ productId }: { productId?: number }) {
  const products = useApi(api.products);
  const voices = useApi(api.voices);
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | undefined>(productId);
  const [script, setScript] = useState("");

  if (products.error) return <LoadError error={products.error} onRetry={products.reload} />;
  if (products.loading || !products.data) return <PageSkeleton cards={1} />;
  if (products.data.length === 0)
    return (
      <Card>
        <EmptyState icon={Wand2} title="Chưa có sản phẩm đã lưu" description="Vào trang Sản phẩm, lưu một sản phẩm Shopee rồi quay lại tạo video." />
      </Card>
    );

  const list: Product[] = products.data;
  const product = list.find((p) => p.id === selected) ?? list[0];

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    if (/\[[^\]]+\]/.test(script)) {
      setError("Thay các đoạn trong [ngoặc vuông] bằng trải nghiệm thật của bạn trước khi chia cảnh.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const sb = await api.createVideo({
        product_id: product.id,
        script,
        voice: String(f.get("voice") || "") || undefined,
        aspect: (String(f.get("aspect")) || "9:16") as Aspect,
      });
      router.push(`/videos/${sb.video.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Card className="animate-fade-up max-w-3xl">
      <form onSubmit={onSubmit} className="space-y-4">
        {error && <Notice kind="error">{error}</Notice>}
        <label className="block space-y-1">
          <span className="text-sm font-medium">Sản phẩm</span>
          <select aria-label="Sản phẩm" className={field} value={product.id} onChange={(e) => setSelected(Number(e.target.value))}>
            {list.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </label>
        <div className="space-y-1">
          <div className="flex items-center justify-between text-sm font-medium">
            <label htmlFor="script">Kịch bản</label>
            <button type="button" className="text-xs text-primary hover:underline" onClick={() => setScript(scriptOutline(product.name))}>
              Dùng khung gợi ý
            </button>
          </div>
          <textarea
            id="script"
            required
            minLength={20}
            maxLength={4000}
            rows={8}
            value={script}
            onChange={(e) => setScript(e.target.value)}
            placeholder="Viết lời thoại cho Reel, mỗi câu một ý. Hệ thống sẽ tự chia thành 4–8 cảnh để bạn duyệt."
            className={field}
          />
          <span className="block text-xs text-muted">
            Không dán link vào kịch bản: link tiếp thị chỉ để ở bình luận đầu tiên. Video luôn có dòng “Video có chứa link tiếp thị liên kết Shopee”.
          </span>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          <label className="block space-y-1">
            <span className="text-sm font-medium">Giọng đọc (preset VieNeu)</span>
            <select name="voice" aria-label="Giọng đọc" className={field} defaultValue="">
              <option value="">Mặc định</option>
              {(voices.data ?? []).map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <fieldset className="space-y-1">
            <legend className="text-sm font-medium">Tỉ lệ khung hình</legend>
            <div className="flex gap-3 pt-1 text-sm">
              {(["9:16", "1:1", "16:9"] as const).map((a) => (
                <label key={a} className="inline-flex items-center gap-1.5">
                  <input type="radio" name="aspect" value={a} defaultChecked={a === "9:16"} className="accent-[var(--color-primary)]" />
                  {a}
                  {a === "9:16" ? " (Reels)" : ""}
                </label>
              ))}
            </div>
          </fieldset>
        </div>
        <button type="submit" disabled={busy} className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-on-accent hover:brightness-95 disabled:opacity-60">
          <Wand2 size={16} /> {busy ? "Đang chia cảnh..." : "Chia cảnh"}
        </button>
      </form>
    </Card>
  );
}
