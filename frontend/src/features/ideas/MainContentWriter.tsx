"use client";

import { RulesList } from "@/features/rules/RulesPanel";
import { ScriptScore } from "@/features/research/ScriptScore";
import { RefreshCw, Sparkles } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { api } from "@/lib/api";
import { useBgTask } from "@/lib/useBgTask";
import type { ContentLength, ContentSection, MainContent, MainPoint } from "@/lib/types";

const field = "w-full rounded-xl bg-surface px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-primary/60";
const LENGTHS: { id: ContentLength; label: string }[] = [
  { id: "short", label: "Ngắn ~20s" },
  { id: "medium", label: "Vừa ~40s" },
  { id: "long", label: "Dài ~60s" },
];

export interface MainContentUse {
  script: string;
  caption: string;
}

/**
 * "Viết nội dung chính": AI (hoặc mẫu dự phòng) viết đủ mở đầu, ý chính có chi tiết, ví dụ,
 * mẹo, kêu gọi, lời đọc theo cảnh và caption. Sửa được từng phần, "Viết lại" từng phần, rồi
 * bấm "Dùng nội dung này" để đưa lời đọc + caption vào kịch bản trước khi chia cảnh.
 */
export function MainContentWriter({
  productId,
  topic,
  ideaId,
  onUse,
}: {
  productId?: number;
  topic?: string;
  ideaId?: number;
  onUse: (v: MainContentUse) => void;
}) {
  const [length, setLength] = useState<ContentLength>("medium");
  const [notes, setNotes] = useState("");
  const [content, setContent] = useState<MainContent | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [variant, setVariant] = useState(1);
  const subject = { product_id: productId, topic: topic?.trim() || undefined, idea_id: ideaId };
  const ready = Boolean(productId || topic?.trim() || ideaId);
  // Chạy nền: rời trang lúc AI đang viết, quay lại vẫn thấy "đang viết" rồi nhận nội dung.
  const taskKey = `writer:${productId ?? ""}:${ideaId ?? ""}:${topic?.trim() ?? ""}`;
  const bg = useBgTask<MainContent>(taskKey, (r) => setContent(r), setError);
  const busyNow = busy ?? (bg.running ? "all" : null);

  async function write() {
    setBusy("all");
    setError(null);
    try {
      setContent(await bg.run(() => api.writeMain({ ...subject, notes, length })));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function rewrite(section: ContentSection, index?: number) {
    if (!content) return;
    setBusy(`${section}${index ?? ""}`);
    setError(null);
    try {
      const next = await bg.run(() => api.rewriteMain({ ...subject, notes, length: content.length, content, section, index, variant }));
      setVariant((v) => v + 1);
      setContent(next);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  function patch(p: Partial<MainContent>) {
    setContent((c) => (c ? { ...c, ...p } : c));
  }

  function setPoint(i: number, p: Partial<MainPoint>) {
    if (!content) return;
    patch({ points: content.points.map((x, j) => (j === i ? { ...x, ...p } : x)) });
  }

  function use() {
    if (!content) return;
    const caption = [content.caption, content.hashtags.join(" ")].filter(Boolean).join("\n\n");
    onUse({ script: content.narration.filter((l) => l.trim()).join("\n"), caption });
  }

  const ai = content && (content.source === "gemini" || content.source === "claude");
  const again = (section: ContentSection, index?: number, label = "Viết lại phần này") => (
    <button
      type="button"
      onClick={() => void rewrite(section, index)}
      disabled={busyNow !== null}
      className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-xs font-semibold text-primary hover:underline disabled:opacity-50"
    >
      <RefreshCw size={12} className={busyNow === `${section}${index ?? ""}` ? "animate-spin" : ""} /> {label}
    </button>
  );

  return (
    <section aria-label="Viết nội dung chính" className="space-y-3 rounded-2xl bg-surface-2/60 p-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <span className="text-sm font-medium">Độ dài</span>
          <div role="radiogroup" aria-label="Độ dài nội dung" className="flex gap-1">
            {LENGTHS.map((l) => (
              <button
                key={l.id}
                type="button"
                role="radio"
                aria-checked={length === l.id}
                onClick={() => setLength(l.id)}
                className={`rounded-full px-3 py-1 text-xs ${length === l.id ? "bg-primary text-on-accent" : "bg-surface hover:brightness-125"}`}
              >
                {l.label}
              </button>
            ))}
          </div>
        </div>
        <button
          type="button"
          onClick={() => void write()}
          disabled={!ready || busyNow !== null}
          className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-accent hover:brightness-95 disabled:opacity-60"
        >
          <Sparkles size={16} /> {busyNow === "all" ? "Đang viết nội dung..." : content ? "Viết lại toàn bộ" : "Viết nội dung chính"}
        </button>
      </div>
      <label className="block space-y-1 text-sm">
        <span className="font-medium">Ghi chú thêm (không bắt buộc)</span>
        <textarea
          aria-label="Ghi chú cho AI"
          rows={2}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder={
            productId
              ? "Thông tin thật bạn biết về sản phẩm, mỗi ý một dòng (vd. màu xanh rêu, rửa được bằng máy...)"
              : "Ý bạn muốn nói, mỗi ý một dòng"
          }
          className={field}
        />
      </label>
      {!ready && <p className="text-xs text-muted">Chọn sản phẩm hoặc nhập chủ đề trước.</p>}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}

      {content && (
        <div className="space-y-4" aria-label="Nội dung chính">
          {ai ? (
            <p className="inline-flex items-center gap-1.5 text-xs text-muted">
              <Sparkles size={14} className="text-primary" /> Do {content.source === "gemini" ? "Gemini" : "Claude"} viết theo hồ sơ kênh · {content.length_label}. Kiểm tra lại trước khi dùng.
            </p>
          ) : (
            <div role="note" className="rounded-xl border border-amber/40 bg-amber/10 px-3 py-2 text-xs">
              <b>{content.note || "Mẫu dự phòng"}</b>
              {content.ai_error && <span className="block text-muted">{content.ai_error}</span>}{" "}
              <Link href="/settings?tab=connections#gemini" className="font-semibold text-primary hover:underline">
                Mở Cài đặt → Gemini
              </Link>
            </div>
          )}

          {content.rules && (
            <div className="space-y-1">
              <RulesList verdict={content.rules} />
              {content.rules_rewritten && <p className="text-xs text-muted">Đã tự viết lại 1 lần các chỗ chưa đạt.</p>}
            </div>
          )}

          <Part label="Mở đầu" action={again("hook")}>
            <input aria-label="Mở đầu" className={field} value={content.hook} onChange={(e) => patch({ hook: e.target.value })} />
          </Part>

          <Part label={`Ý chính (${content.points.length})`} action={again("points", undefined, "Viết lại tất cả ý")}>
            <ol className="space-y-2">
              {content.points.map((p, i) => (
                <li key={i} className="space-y-1 rounded-xl bg-surface p-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-primary">{i + 1}</span>
                    <input aria-label={`Ý ${i + 1}`} className={`${field} bg-surface-2 font-semibold`} value={p.title} onChange={(e) => setPoint(i, { title: e.target.value })} />
                    {again("points", i, "Viết lại")}
                  </div>
                  <textarea aria-label={`Chi tiết ý ${i + 1}`} rows={2} className={`${field} bg-surface-2`} value={p.detail} onChange={(e) => setPoint(i, { detail: e.target.value })} />
                </li>
              ))}
            </ol>
          </Part>

          <div className="grid gap-3 md:grid-cols-2">
            <Part label="Ví dụ / tình huống" action={again("example")}>
              <textarea aria-label="Ví dụ" rows={2} className={field} value={content.example} onChange={(e) => patch({ example: e.target.value })} />
            </Part>
            <Part label="Mẹo / so sánh" action={again("tip")}>
              <textarea aria-label="Mẹo" rows={2} className={field} value={content.tip} onChange={(e) => patch({ tip: e.target.value })} />
            </Part>
          </div>

          <Part label={`Lời đọc theo cảnh (${content.narration.length} cảnh · ~${content.seconds}s)`} action={again("narration")}>
            <textarea
              aria-label="Lời đọc theo cảnh"
              rows={Math.min(10, content.narration.length + 1)}
              className={field}
              value={content.narration.join("\n")}
              onChange={(e) => patch({ narration: e.target.value.split("\n") })}
            />
            <span className="text-xs text-muted">Mỗi dòng là một cảnh. Link chỉ nằm ở bình luận đầu tiên.</span>
            {content.slots.length > 0 && (
              <span className="block text-xs text-amber">Còn {content.slots.length} chỗ [trong ngoặc vuông]: điền trải nghiệm thật hoặc bỏ đi trước khi chia cảnh.</span>
            )}
            <ScriptScore
              className="pt-2"
              script={content.narration.filter((l) => l.trim()).join("\n")}
              title={content.hook}
              onUseHook={(h) => patch({ hook: h, narration: [h, ...content.narration.slice(1)] })}
            />
          </Part>

          <Part label="Caption Facebook" action={again("caption")}>
            <textarea aria-label="Caption Facebook" rows={3} className={field} value={content.caption} onChange={(e) => patch({ caption: e.target.value })} />
            {content.hashtags.length > 0 && <span className="text-xs text-muted">{content.hashtags.join(" ")}</span>}
          </Part>
          {content.first_comment && (
            <Part label="Bình luận đầu tiên (có link)">
              <pre className="whitespace-pre-wrap rounded-xl bg-surface px-3 py-2 text-xs">{content.first_comment}</pre>
            </Part>
          )}

          <button
            type="button"
            onClick={use}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-accent hover:brightness-95"
          >
            Dùng nội dung này
          </button>
        </div>
      )}
    </section>
  );
}

function Part({ label, action, children }: { label: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm font-medium">{label}</span>
        {action}
      </div>
      {children}
    </div>
  );
}
