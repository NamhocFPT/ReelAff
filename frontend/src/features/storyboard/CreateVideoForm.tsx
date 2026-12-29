"use client";

import { Sparkles, Wand2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { preVideoSteps } from "@/features/workflow/steps";
import { Stepper } from "@/features/workflow/VideoStepper";

import { Card } from "@/components/ui/Card";
import { EmptyState, Notice } from "@/components/ui/Feedback";
import { LoadError, PageSkeleton } from "@/components/ui/PageState";
import { api } from "@/lib/api";
import { useBgTask } from "@/lib/useBgTask";
import { MainContentWriter } from "@/features/ideas/MainContentWriter";
import { AiSourceBanner } from "@/features/ideas/AiSourceBanner";
import { findSlots, removeSlots } from "@/features/ideas/slots";
import type { Aspect, Preset, Product, ScriptsResult } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import type { CastInit } from "@/features/auto/AutoView";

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

export function CreateVideoForm({ productId, embedded = false, preset = "", cast }: { productId?: number; embedded?: boolean; preset?: Preset; cast?: CastInit }) {
  const products = useApi(api.products);
  const voices = useApi(api.voices);
  const channel = useApi(api.channel);
  const [pillar, setPillar] = useState("");
  const [suggesting, setSuggesting] = useState(false);
  const [suggestion, setSuggestion] = useState<ScriptsResult | null>(null);
  const [caption, setCaption] = useState<string | undefined>();
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<number | undefined>(productId);
  const [script, setScript] = useState("");
  const suggestBg = useBgTask<ScriptsResult>(`create:suggest:${selected ?? ""}`, (r) => {
    setSuggestion(r);
    const v = r.variants[0];
    if (v) {
      setScript(v.script);
      setCaption([v.caption, v.hashtags.join(" ")].filter(Boolean).join("\n\n"));
    }
  }, setError);

  if (products.error) return <LoadError error={products.error} onRetry={products.reload} />;
  if (products.loading || !products.data) return <PageSkeleton cards={1} />;
  if (products.data.length === 0)
    return (
      <Card>
        <EmptyState
          icon={Wand2}
          title="Chưa có sản phẩm đã lưu"
          description="Vào trang Sản phẩm, lưu một sản phẩm Shopee rồi quay lại tạo video, hoặc tạo video tự do không cần sản phẩm."
          action={{ href: "/create?source=topic&mode=manual&count=one&step=2", label: "Tạo video tự do" }}
        />
      </Card>
    );

  const list: Product[] = products.data;
  const product = list.find((p) => p.id === selected) ?? list[0];
  const pillars = channel.data?.pillars ?? [];
  const slots = findSlots(script);

  function applyVariant(r: ScriptsResult, i: number) {
    const v = r.variants[i];
    setScript(v.script);
    setCaption([v.caption, v.hashtags.join(" ")].filter(Boolean).join("\n\n"));
  }

  async function suggest() {
    setSuggesting(true);
    setError(null);
    try {
      const r = await suggestBg.run(() => api.suggestScripts(product.id, pillar || pillars[0] || "Review nhanh"));
      setSuggestion(r);
      applyVariant(r, 0);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSuggesting(false);
    }
  }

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
        ...(preset ? { preset } : {}),
        ...(cast?.host_id ? { host_id: cast.host_id } : {}),
        ...(cast?.series_id ? { series_id: cast.series_id } : {}),
        product_id: product.id,
        script,
        caption,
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
    <div className="max-w-3xl space-y-6">
    {!embedded && <Stepper steps={preVideoSteps("script", "#script")} sticky={false} />}
    <Card className="animate-fade-up">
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
        <div className="space-y-3 rounded-2xl bg-surface-2/60 p-4" aria-label="Gợi ý kịch bản">
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-1 flex-col gap-1 text-sm">
              <span className="font-medium">Chủ đề (theo hồ sơ kênh)</span>
              <select aria-label="Chủ đề" className={field} value={pillar || pillars[0] || ""} onChange={(e) => setPillar(e.target.value)}>
                {pillars.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => void suggest()}
              disabled={suggesting || suggestBg.running}
              className="inline-flex items-center gap-2 rounded-full bg-surface px-4 py-2 text-sm font-semibold text-primary hover:brightness-125 disabled:opacity-60"
            >
              <Sparkles size={16} /> {suggesting || suggestBg.running ? "Vẹt đang viết..." : "Gợi ý kịch bản"}
            </button>
          </div>
          {suggestion && (
            <>
              <AiSourceBanner source={suggestion.source} error={suggestion.ai_error} />
              <div role="radiogroup" aria-label="Phương án gợi ý" className="flex flex-wrap gap-2">
                {suggestion.variants.map((v, i) => (
                  <button
                    key={i}
                    type="button"
                    role="radio"
                    aria-checked={script === v.script}
                    onClick={() => applyVariant(suggestion, i)}
                    className={`rounded-full px-3 py-1 text-xs ${script === v.script ? "bg-primary text-on-accent" : "bg-surface hover:brightness-125"}`}
                  >
                    {v.title}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
        <MainContentWriter
          key={product.id}
          productId={product.id}
          onUse={(v) => {
            setScript(v.script);
            setCaption(v.caption);
            document.getElementById("script")?.focus();
          }}
        />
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
          {slots.length > 0 && (
            <div className="rounded-xl bg-amber/10 px-3 py-2 text-xs" data-testid="slots">
              Còn {slots.length} chỗ [trong ngoặc vuông] cần điền trải nghiệm thật.{" "}
              <button type="button" className="text-primary hover:underline" onClick={() => setScript(removeSlots(script))}>
                Bỏ các chỗ trống
              </button>
            </div>
          )}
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
        <button type="submit" disabled={busy || slots.length > 0} className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-on-accent hover:brightness-95 disabled:opacity-60">
          <Wand2 size={16} /> {busy ? "Đang chia cảnh..." : "Chia cảnh"}
        </button>
      </form>
    </Card>
    </div>
  );
}
