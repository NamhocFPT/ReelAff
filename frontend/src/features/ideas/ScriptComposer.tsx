"use client";

import { Scissors, Wand2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Notice } from "@/components/ui/Feedback";
import { api } from "@/lib/api";
import type { ScriptsResult } from "@/lib/types";

import { AiSourceBanner } from "./AiSourceBanner";
import { findSlots, removeSlots } from "./slots";
import { presetFor } from "@/features/create/flow";

const field = "w-full rounded-2xl bg-surface-2 px-4 py-3 text-sm outline-none focus:ring-1 focus:ring-primary/60";

/** Chọn 1 trong 2 phương án kịch bản, điền trải nghiệm thật, rồi chia cảnh. */
export function ScriptComposer({
  productId,
  ideaId,
  result,
}: {
  productId: number;
  ideaId?: number;
  result: ScriptsResult;
}) {
  const router = useRouter();
  const [pick, setPick] = useState(0);
  const [scripts, setScripts] = useState(result.variants.map((v) => v.script));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const variant = result.variants[pick];
  const script = scripts[pick] ?? "";
  const slots = findSlots(script);
  const setScript = (text: string) => setScripts((xs) => xs.map((x, i) => (i === pick ? text : x)));

  async function createVideo() {
    setBusy(true);
    setError(null);
    try {
      // giữ phong cách / người dẫn / chuỗi của phiếu sản xuất đang soạn
      const brief = await api.getBrief().catch(() => null);
      const sb = await api.createVideo({
        ...(brief ? { preset: presetFor({ style: brief.style }), host_id: brief.series ? null : brief.host, series_id: brief.series } : {}),
        product_id: productId,
        script,
        idea_id: ideaId,
        caption: [variant.caption, variant.hashtags.join(" ")].filter(Boolean).join("\n\n"),
      });
      router.push(`/videos/${sb.video.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <section aria-label="Viết kịch bản" className="space-y-4">
      <AiSourceBanner source={result.source} error={result.ai_error} />
      <div role="radiogroup" aria-label="Phương án kịch bản" className="flex flex-wrap gap-2">
        {result.variants.map((v, i) => (
          <button
            key={i}
            type="button"
            role="radio"
            aria-checked={pick === i}
            onClick={() => setPick(i)}
            className={`rounded-full px-4 py-1.5 text-sm ${pick === i ? "bg-primary text-on-accent" : "bg-surface-2 hover:brightness-125"}`}
          >
            {v.title}
          </button>
        ))}
      </div>
      <label className="block space-y-2">
        <span className="text-sm font-medium">Kịch bản (sửa thoải mái, mỗi dòng một câu)</span>
        <textarea aria-label="Kịch bản" rows={9} className={field} value={script} onChange={(e) => setScript(e.target.value)} />
      </label>
      {slots.length > 0 ? (
        <div className="space-y-2 rounded-2xl bg-amber/10 p-4" data-testid="slots">
          <p className="text-sm font-semibold">
            Còn {slots.length} chỗ cần điền trải nghiệm thật của bạn (Vẹt không bịa trải nghiệm):
          </p>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {slots.map((s, i) => (
              <li key={i}>
                <mark className="rounded bg-amber/30 px-1 text-text">{s}</mark>
              </li>
            ))}
          </ul>
          <button type="button" onClick={() => setScript(removeSlots(script))} className="inline-flex items-center gap-1.5 text-xs text-primary hover:underline">
            <Scissors size={14} /> Bỏ các chỗ trống (không kể trải nghiệm)
          </button>
        </div>
      ) : (
        <p className="text-xs text-green">Đã điền hết chỗ trống. Sẵn sàng chia cảnh.</p>
      )}
      {(variant.caption || variant.hashtags.length > 0) && (
        <p className="text-xs text-muted">
          Caption nháp: {variant.caption} {variant.hashtags.join(" ")}
        </p>
      )}
      {error && <Notice kind="error">{error}</Notice>}
      <button
        type="button"
        onClick={() => void createVideo()}
        disabled={busy || slots.length > 0 || script.trim().length < 20}
        className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-on-accent hover:brightness-95 disabled:opacity-50"
      >
        <Wand2 size={16} /> {busy ? "Đang chia cảnh..." : "Chia cảnh"}
      </button>
    </section>
  );
}
