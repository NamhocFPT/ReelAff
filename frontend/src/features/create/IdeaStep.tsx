"use client";

import { ArrowRight, Lightbulb } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { Card } from "@/components/ui/Card";
import { api } from "@/lib/api";
import type { Idea } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { castOf, presetFor, type Flow } from "./flow";

const SLOT = /\[[^[\]]+\]/;
const title = (i: Idea) => i.hook || i.topic || `Ý tưởng #${i.id}`;

/** Danh sách ý tưởng đã lưu (bỏ qua ý tưởng đã bỏ) — dùng chung cho bước 1 và bước 2. */
export function useIdeas() {
  const list = useApi(() => api.ideas({}));
  return { ...list, items: (list.data ?? []).filter((i) => i.status !== "skipped") };
}

/** Bước 1: chọn một ý tưởng (1 video) hoặc nhiều ý tưởng (hàng loạt). */
export function IdeaPanel({ flow, set }: { flow: Flow; set: (p: Partial<Flow>) => void }) {
  const { items, loading, data } = useIdeas();
  const multi = flow.count === "batch";
  const chosen = multi ? (flow.ideas.length ? flow.ideas : flow.idea ? [flow.idea] : []) : flow.idea ? [flow.idea] : [];
  const toggle = (i: Idea) => {
    if (!multi) return set({ idea: i.id, ideas: [] });
    const next = chosen.includes(i.id) ? chosen.filter((x) => x !== i.id) : [...chosen, i.id].slice(0, 20);
    set({ ideas: next, idea: next[0] });
  };
  return (
    <div className="space-y-3 rounded-2xl border border-border bg-surface-2/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">{multi ? `Chọn các ý tưởng (${chosen.length})` : "Chọn ý tưởng"}</p>
        <Link href="/ideas" className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-border px-3 text-sm hover:bg-surface">
          <Lightbulb size={14} /> Lên ý tưởng mới
        </Link>
      </div>
      {loading && !data ? (
        <p className="text-sm text-muted">Đang tải ý tưởng…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-muted">Chưa có ý tưởng nào. Bấm “Lên ý tưởng mới” để AI (hoặc mẫu có sẵn) gợi ý theo sản phẩm hay chủ đề.</p>
      ) : (
        <ul role={multi ? "group" : "radiogroup"} aria-label="Ý tưởng" className="grid max-h-72 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
          {items.map((i) => {
            const on = chosen.includes(i.id);
            return (
              <li key={i.id} className="min-w-0">
                <button
                  type="button"
                  role={multi ? "checkbox" : "radio"}
                  aria-checked={on}
                  onClick={() => toggle(i)}
                  className={`w-full min-w-0 rounded-xl border px-3 py-2 text-left text-sm transition ${on ? "border-primary bg-primary/10" : "border-border bg-surface hover:border-primary/40"}`}
                >
                  <span className="block truncate font-semibold">{title(i)}</span>
                  <span className="block truncate text-xs text-muted">
                    {i.product_name || i.topic || i.pillar || "Nội dung tự do"} · {i.lines.length} câu{i.status === "used" ? " · đã dùng" : ""}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export const ideaTitle = title;

/** Bước 2, tự làm 1 video: sửa kịch bản của ý tưởng rồi chia cảnh. */
export function IdeaManual({ flow }: { flow: Flow }) {
  const router = useRouter();
  const { items, data } = useIdeas();
  const idea = items.find((i) => i.id === flow.idea);
  const [script, setScript] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!data) return <p className="text-sm text-muted">Đang tải ý tưởng…</p>;
  if (!idea) return <p className="text-sm text-muted">Không tìm thấy ý tưởng. Quay lại bước 1 để chọn ý tưởng khác.</p>;
  const text = script ?? idea.lines.join("\n");
  const hasSlot = SLOT.test(text);
  const cast = castOf(flow);

  async function go() {
    if (!idea) return;
    setBusy(true);
    setError(null);
    try {
      const sb = await api.createVideo({
        ...(idea.product_id ? { product_id: idea.product_id } : { topic: (idea.topic || idea.hook).slice(0, 120) }),
        script: text,
        idea_id: idea.id,
        caption: idea.caption || undefined,
        title: idea.hook.slice(0, 120) || undefined,
        ...(presetFor(flow) ? { preset: presetFor(flow) } : {}),
        ...(cast.host_id ? { host_id: cast.host_id } : {}),
        ...(cast.series_id ? { series_id: cast.series_id } : {}),
        ...(cast.voice ? { voice: cast.voice } : {}),
      });
      router.push(`/videos/${sb.video.id}`);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <Card title="2. Nội dung" subtitle={`Từ ý tưởng “${title(idea)}”. Sửa lời nếu cần rồi chia cảnh.`}>
      <div className="space-y-4">
        <label className="block space-y-2">
          <span className="text-sm font-medium">Kịch bản (mỗi dòng một câu)</span>
          <textarea aria-label="Kịch bản của ý tưởng" rows={10} value={text} onChange={(e) => setScript(e.target.value)} className="w-full rounded-xl bg-surface-2 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary" />
        </label>
        {hasSlot && <p className="rounded-2xl bg-amber/10 px-4 py-3 text-sm">Còn chỗ trong ngoặc vuông [ … ]: điền trải nghiệm thật của bạn hoặc xoá câu đó trước khi chia cảnh.</p>}
        {error && <p role="alert" className="text-sm text-danger">{error}</p>}
        <div className="flex justify-end">
          <button type="button" disabled={busy || hasSlot || !text.trim()} onClick={() => void go()} className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full bg-primary px-6 text-sm font-semibold text-on-accent disabled:opacity-50">
            {busy ? "Đang chia cảnh…" : "Chia cảnh"} <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </Card>
  );
}
