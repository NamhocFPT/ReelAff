"use client";

import { ChevronDown, History, Loader2, Redo2, Scissors, Sparkles, Undo2, Wand2 } from "lucide-react";
import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { api, ApiError } from "@/lib/api";
import type { AiCommandResult, AiEstimate, EditorPresets, Scene, SceneEdit, TextStyle, TimedWord, Transition, VariationResult, VideoVersionItem } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const box = "rounded-3xl border border-border bg-surface p-4";
const inputCls = "w-full rounded-2xl bg-surface-2 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60";

export const TRANSITION_LABEL: Record<Transition, string> = { cut: "Cắt thẳng", fade: "Mờ dần", slide: "Trượt ngang", zoom: "Phóng to", wipe: "Quét ngang" };
const FIELD_LABEL: Record<string, string> = {
  narration: "Lời đọc",
  caption: "Chữ trên màn hình",
  duration: "Thời lượng",
  transition: "Chuyển cảnh",
  acting: "Hoạt cảnh",
  text_style: "Kiểu chữ",
  delete: "Xoá cảnh",
};

export function costText(e?: AiEstimate | null): string {
  if (!e) return "";
  if (e.provider === "rules") return "Không cần AI · 0đ";
  if (e.provider === "none") return "Cần khoá Gemini/Claude (Cài đặt → Kết nối)";
  const vnd = e.vnd < 1 ? "<1đ" : `~${Math.round(e.vnd).toLocaleString("vi-VN")}đ`;
  return `${e.provider === "claude" ? "Claude" : "Gemini"} · ~${(e.input_tokens + e.output_tokens).toLocaleString("vi-VN")} token · ${vnd}`;
}

const show = (v: unknown) => (v == null || v === "" ? "—" : typeof v === "number" ? `${v}s` : typeof v === "object" ? JSON.stringify(v) : String(v));

const SUGGESTIONS = ["Làm câu mở mạnh hơn", "Đổi cảnh 2 vui hơn", "Rút gọn còn 30 giây", "Thêm chuyển cảnh mượt"];

/** Thanh lệnh AI: gõ tiếng Việt → xem trước thay đổi → Áp dụng (có thể hoàn tác). */
export function AiCommandBar({ videoId, disabled, onApplied }: { videoId: number; disabled: boolean; onApplied: (fn: () => Promise<unknown>, label: string) => Promise<boolean> }) {
  const toast = useToast();
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [est, setEst] = useState<AiEstimate | null>(null);
  const [result, setResult] = useState<AiCommandResult | null>(null);

  // Ước tính chi phí trước khi chạy (không gọi AI)
  useEffect(() => {
    if (prompt.trim().length < 3) return;
    const t = setTimeout(() => {
      api.aiCommand(videoId, prompt.trim(), true).then((r) => setEst(r.estimate), () => setEst(null));
    }, 600);
    return () => clearTimeout(t);
  }, [prompt, videoId]);

  async function preview() {
    setBusy(true);
    setResult(null);
    try {
      const r = await api.aiCommand(videoId, prompt.trim());
      setResult(r);
      if (!r.edits.length) toast({ kind: "warning", title: r.summary || "Không có thay đổi nào" });
    } catch (e) {
      toast({ kind: "error", title: "Chưa chạy được lệnh", body: e instanceof ApiError ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  }

  async function apply() {
    if (!result) return;
    const ok = await onApplied(() => api.applyEdits(videoId, result.edits), `Lệnh AI: ${prompt.trim().slice(0, 40)}`);
    if (ok) {
      setResult(null);
      setPrompt("");
    }
  }

  return (
    <section aria-label="Lệnh AI" className={box} data-tour="ai">
      <form
        className="flex flex-col gap-2 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          if (prompt.trim().length >= 3) void preview();
        }}
      >
        <label className="flex min-w-0 flex-1 items-center gap-2 rounded-2xl bg-surface-2 px-3">
          <Sparkles size={16} className="shrink-0 text-primary" aria-hidden />
          <input
            aria-label="Lệnh cho AI"
            className="min-w-0 flex-1 bg-transparent py-2.5 text-sm outline-none"
            placeholder="Gõ yêu cầu, vd: làm câu mở mạnh hơn, rút gọn còn 30 giây…"
            maxLength={300}
            value={prompt}
            disabled={disabled || busy}
            onChange={(e) => setPrompt(e.target.value)}
          />
        </label>
        <Button type="submit" variant="primary" disabled={disabled || busy || prompt.trim().length < 3} className="justify-center whitespace-nowrap">
          {busy ? <Loader2 size={16} className="animate-spin" aria-hidden /> : <Wand2 size={16} aria-hidden />} Xem trước
        </Button>
      </form>
      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
        {SUGGESTIONS.map((s) => (
          <button key={s} type="button" disabled={disabled} onClick={() => setPrompt(s)} className="whitespace-nowrap rounded-full bg-surface-2 px-3 py-1 hover:text-primary disabled:opacity-50">
            {s}
          </button>
        ))}
        {est && prompt.trim().length >= 3 && <span className="ml-auto text-muted">Ước tính: {costText(est)}</span>}
      </div>
      <p className="mt-1 text-xs text-muted">AI chỉ đề xuất. Bạn xem trước từng thay đổi rồi mới áp dụng, và luôn có thể hoàn tác (Ctrl+Z).</p>
      {result && result.edits.length > 0 && (
        <div className="mt-3 space-y-2 rounded-2xl bg-surface-2/60 p-3" aria-label="Xem trước thay đổi">
          <p className="text-sm font-medium">{result.summary || "Các thay đổi đề xuất"}</p>
          <ul className="space-y-1.5 text-sm">
            {result.preview.map((p, i) => (
              <li key={i} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-2">
                <span className="text-xs text-muted">Cảnh {p.index}</span>
                <span className="min-w-0">
                  <span className="text-xs font-medium">{FIELD_LABEL[p.field] ?? p.field}: </span>
                  {p.field === "delete" ? (
                    <span className="text-danger line-through">{show(p.before)}</span>
                  ) : (
                    <>
                      <span className="text-muted line-through">{show(p.before)}</span> → <span>{show(p.after)}</span>
                    </>
                  )}
                </span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-2 pt-1">
            <Button variant="primary" disabled={disabled} onClick={() => void apply()}>
              Áp dụng
            </Button>
            <Button onClick={() => setResult(null)}>Bỏ</Button>
          </div>
        </div>
      )}
    </section>
  );
}

/** Mẫu nhịp cho cả video + mô tả ngắn dưới mỗi mẫu. */
export function PresetPanel({ videoId, disabled, onRun }: { videoId: number; disabled: boolean; onRun: (fn: () => Promise<unknown>, label: string) => Promise<boolean> }) {
  const presets = useApi(api.editorPresets);
  if (!presets.data) return null;
  return (
    <section aria-label="Mẫu nhịp" className={box}>
      <h3 className="text-sm font-semibold">Mẫu nhịp cho cả video</h3>
      <p className="mb-3 text-xs text-muted">Đổi chuyển cảnh, thời lượng và kiểu chữ cho mọi cảnh. Không đọc lại giọng, không tốn AI.</p>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {presets.data.pacing.map((p) => (
          <button
            key={p.id}
            type="button"
            disabled={disabled}
            onClick={() => void onRun(() => api.applyPreset(videoId, p.id), `Mẫu nhịp: ${p.label}`)}
            className="min-w-0 rounded-2xl border border-border bg-surface-2/50 p-3 text-left transition hover:border-primary/50 disabled:opacity-50"
          >
            <span className="block text-sm font-medium">{p.label}</span>
            <span className="mt-0.5 block text-xs text-muted">{p.hint}</span>
          </button>
        ))}
      </div>
    </section>
  );
}

/** Chuyển cảnh + kiểu chữ + phương án cho cảnh đang chọn. */
export function SceneStyle({ scene, presets, disabled, onSave }: { scene: Scene; presets?: EditorPresets; disabled: boolean; onSave: (edit: SceneEdit) => void }) {
  const toast = useToast();
  const [vars, setVars] = useState<VariationResult | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  async function variations(kind: "text" | "acting" | "transition") {
    setBusy(kind);
    try {
      setVars(await api.variations(scene.id, kind));
    } catch (e) {
      toast({ kind: "error", title: "Chưa tạo được phương án", body: e instanceof ApiError ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-3 rounded-2xl bg-surface-2/50 p-3">
      <label className="block space-y-1">
        <span className="text-xs text-muted">Chuyển cảnh khi vào cảnh này</span>
        <select aria-label="Chuyển cảnh" className={inputCls} disabled={disabled} value={scene.transition ?? "cut"} onChange={(e) => onSave({ transition: e.target.value as Transition })}>
          {(Object.keys(TRANSITION_LABEL) as Transition[]).map((t) => (
            <option key={t} value={t}>
              {TRANSITION_LABEL[t]}
            </option>
          ))}
        </select>
        <span className="block text-[11px] text-muted">Cảnh đầu tiên luôn bắt đầu thẳng.</span>
      </label>
      <div className="space-y-1">
        <span className="text-xs text-muted">Kiểu phụ đề</span>
        <div className="flex flex-wrap gap-1.5">
          {presets?.text.map((t) => (
            <button key={t.id} type="button" disabled={disabled} onClick={() => onSave({ text_style: t.style })} className="whitespace-nowrap rounded-full bg-surface px-3 py-1 text-xs hover:text-primary disabled:opacity-50">
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-1">
        <span className="text-xs text-muted">Phương án khác cho cảnh này</span>
        <div className="flex flex-wrap gap-1.5">
          {(
            [
              ["text", "Lời thoại (AI)"],
              ["acting", "Hoạt cảnh"],
              ["transition", "Chuyển cảnh"],
            ] as const
          ).map(([k, label]) => (
            <button key={k} type="button" disabled={disabled || !!busy} onClick={() => void variations(k)} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-surface px-3 py-1 text-xs hover:text-primary disabled:opacity-50">
              {busy === k ? <Loader2 size={12} className="animate-spin" aria-hidden /> : <Sparkles size={12} aria-hidden />} {label}
            </button>
          ))}
        </div>
        {vars && (
          <div className="space-y-1.5 pt-1" aria-label="Các phương án">
            {vars.estimate && <p className="text-[11px] text-muted">{costText(vars.estimate)}</p>}
            {vars.options.map((o, i) => (
              <button
                key={i}
                type="button"
                disabled={disabled}
                onClick={() => {
                  const edit: SceneEdit = {};
                  if (o.narration) edit.narration = o.narration;
                  if (o.caption) edit.caption = o.caption;
                  if (o.acting) edit.acting = o.acting;
                  if (o.transition) edit.transition = o.transition;
                  onSave(edit);
                  setVars(null);
                }}
                className="block w-full rounded-2xl border border-border bg-surface p-2.5 text-left text-xs hover:border-primary/50"
              >
                <span className="font-medium">Phương án {i + 1}: </span>
                {o.narration ?? (o.acting ? `Hoạt cảnh “${o.acting.action}”` : o.transition ? TRANSITION_LABEL[o.transition] : "")}
                {o.caption ? <span className="block text-muted">Chữ: {o.caption}</span> : null}
              </button>
            ))}
            <button type="button" onClick={() => setVars(null)} className="text-[11px] text-muted underline">
              Đóng
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Kiểu chữ chi tiết (cỡ, màu, viền, vị trí): ít dùng nên nằm trong "Nâng cao". */
export function SubtitleFine({ scene, disabled, onSave }: { scene: Scene; disabled: boolean; onSave: (edit: SceneEdit) => void }) {
  const style: TextStyle = scene.text_style ?? {};
  const setStyle = (p: Partial<TextStyle>) => onSave({ text_style: { size: 1, outline: "thick", position: "bottom", ...style, ...p } });
  return (
    <div className="space-y-1 rounded-2xl bg-surface-2/50 p-3">
      <span className="text-xs font-medium">Kiểu phụ đề chi tiết</span>
        <div className="grid grid-cols-2 gap-2 pt-1 sm:grid-cols-4">
          <label className="space-y-1 text-[11px] text-muted">
            <span>Cỡ chữ</span>
            <input aria-label="Cỡ chữ phụ đề" type="range" min={0.6} max={1.6} step={0.1} disabled={disabled} defaultValue={style.size ?? 1} className="w-full" onPointerUp={(e) => setStyle({ size: Number((e.target as HTMLInputElement).value) })} onKeyUp={(e) => setStyle({ size: Number((e.target as HTMLInputElement).value) })} />
          </label>
          <label className="space-y-1 text-[11px] text-muted">
            <span>Màu chữ đang đọc</span>
            <input aria-label="Màu chữ phụ đề" type="color" disabled={disabled} defaultValue={style.color ?? "#FAD85D"} className="h-8 w-full rounded-lg bg-transparent" onBlur={(e) => setStyle({ color: e.target.value.toUpperCase() })} />
          </label>
          <label className="space-y-1 text-[11px] text-muted">
            <span>Viền</span>
            <select aria-label="Viền chữ" className={inputCls} disabled={disabled} value={style.outline ?? "thick"} onChange={(e) => setStyle({ outline: e.target.value as TextStyle["outline"] })}>
              <option value="thick">Dày</option>
              <option value="thin">Mảnh</option>
              <option value="none">Không</option>
            </select>
          </label>
          <label className="space-y-1 text-[11px] text-muted">
            <span>Vị trí</span>
            <select aria-label="Vị trí phụ đề" className={inputCls} disabled={disabled} value={style.position ?? "bottom"} onChange={(e) => setStyle({ position: e.target.value as TextStyle["position"] })}>
              <option value="bottom">Dưới</option>
              <option value="middle">Giữa</option>
              <option value="top">Trên</option>
            </select>
          </label>
        </div>
    </div>
  );
}

const ADV_KEY = "reelaff.editor.advanced";
const subscribeAdv = (cb: () => void) => {
  window.addEventListener("storage", cb);
  window.addEventListener("reelaff-adv", cb);
  return () => {
    window.removeEventListener("storage", cb);
    window.removeEventListener("reelaff-adv", cb);
  };
};

/** Gom công cụ ít dùng vào một mục gấp được; nhớ trạng thái mở/đóng trên máy này. */
export function AdvancedPanel({ children, hint }: { children: ReactNode; hint: string }) {
  const open = useSyncExternalStore(subscribeAdv, () => localStorage.getItem(ADV_KEY) === "1", () => false);
  const toggle = () => {
    localStorage.setItem(ADV_KEY, open ? "0" : "1");
    window.dispatchEvent(new Event("reelaff-adv"));
  };
  return (
    <div className="rounded-2xl border border-border" data-tour="advanced">
      <button type="button" aria-expanded={open} onClick={toggle} className="flex w-full items-center justify-between gap-3 px-3 py-2.5 text-left">
        <span className="min-w-0">
          <span className="block text-sm font-medium">Nâng cao</span>
          <span className="block text-[11px] text-muted">{hint}</span>
        </span>
        <ChevronDown size={16} aria-hidden className={`shrink-0 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && <div className="space-y-3 border-t border-border p-3">{children}</div>}
    </div>
  );
}

/** Sửa phụ đề từng chữ (chữ + thời điểm) và cắt bỏ một đoạn ở giữa cảnh. */
export function WordEditor({ scene, disabled, onRun }: { scene: Scene; disabled: boolean; onRun: (fn: () => Promise<unknown>, label: string) => Promise<boolean> }) {
  const [words, setWords] = useState<TimedWord[]>(scene.words ?? []);
  const [sel, setSel] = useState<[number, number] | null>(null);
  if (!scene.words?.length) return <p className="text-xs text-muted">Phụ đề từng chữ có sau khi cảnh có giọng đọc.</p>;
  const dirty = JSON.stringify(words) !== JSON.stringify(scene.words);
  const patch = (i: number, p: Partial<TimedWord>) => setWords((ws) => ws.map((w, k) => (k === i ? { ...w, ...p } : w)));
  const pick = (i: number) => setSel((s) => (!s ? [i, i] : s[0] === s[1] && i > s[0] ? [s[0], i] : [i, i]));
  return (
    <details className="rounded-2xl bg-surface-2/50 p-3">
      <summary className="cursor-pointer text-xs font-medium">
        Phụ đề từng chữ ({words.length} chữ){scene.timing_source === "manual" ? " · đã sửa tay" : ""}
      </summary>
      <p className="mt-2 text-[11px] text-muted">Sửa chữ hoặc thời điểm (giây) không làm đọc lại giọng. Bấm số thứ tự để chọn một đoạn chữ rồi “Cắt đoạn” để bỏ hẳn khỏi giọng đọc.</p>
      <div className="mt-2 max-h-64 space-y-1 overflow-y-auto pr-1">
        {words.map((w, i) => {
          const inSel = sel && i >= sel[0] && i <= sel[1];
          return (
            <div key={i} className={`grid grid-cols-[2rem_minmax(0,1fr)_4rem_4rem] items-center gap-1.5 rounded-xl px-1 ${inSel ? "bg-danger/10" : ""}`}>
              <button type="button" onClick={() => pick(i)} aria-label={`Chọn chữ ${i + 1}`} className="text-[11px] text-muted hover:text-text">
                {i + 1}
              </button>
              <input aria-label={`Chữ ${i + 1}`} className="min-w-0 rounded-lg bg-surface px-2 py-1 text-xs outline-none" value={w.text} maxLength={40} disabled={disabled} onChange={(e) => patch(i, { text: e.target.value })} />
              <input aria-label={`Bắt đầu chữ ${i + 1}`} type="number" step={0.05} min={0} className="rounded-lg bg-surface px-1.5 py-1 text-xs tabular-nums outline-none" value={w.start} disabled={disabled} onChange={(e) => patch(i, { start: Number(e.target.value) })} />
              <input aria-label={`Kết thúc chữ ${i + 1}`} type="number" step={0.05} min={0} className="rounded-lg bg-surface px-1.5 py-1 text-xs tabular-nums outline-none" value={w.end} disabled={disabled} onChange={(e) => patch(i, { end: Number(e.target.value) })} />
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button disabled={disabled || !dirty} onClick={() => void onRun(() => api.editWords(scene.id, words), "Sửa phụ đề")}>
          Lưu phụ đề
        </Button>
        {sel && (
          <Button
            disabled={disabled}
            onClick={() => {
              const a = scene.words![sel[0]].start;
              const b = scene.words![sel[1]].end;
              void onRun(() => api.cutScene(scene.id, a, b), `Cắt ${a.toFixed(1)}–${b.toFixed(1)}s`).then(() => setSel(null));
            }}
          >
            <Scissors size={14} aria-hidden /> Cắt đoạn {scene.words![sel[0]].start.toFixed(1)}–{scene.words![sel[1]].end.toFixed(1)}s
          </Button>
        )}
      </div>
    </details>
  );
}

/** Hoàn tác / Làm lại + Lịch sử phiên bản. */
export function HistoryControls({
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  versions,
  currentId,
  onRestore,
  disabled,
}: {
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  versions: VideoVersionItem[];
  currentId: number | null;
  onRestore: (id: number) => void;
  disabled: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative flex items-center gap-1">
      <button type="button" aria-label="Hoàn tác" title="Hoàn tác (Ctrl+Z)" disabled={disabled || !canUndo} onClick={onUndo} className="rounded-full bg-surface-2 p-2 hover:text-primary disabled:opacity-40">
        <Undo2 size={16} />
      </button>
      <button type="button" aria-label="Làm lại" title="Làm lại (Ctrl+Shift+Z)" disabled={disabled || !canRedo} onClick={onRedo} className="rounded-full bg-surface-2 p-2 hover:text-primary disabled:opacity-40">
        <Redo2 size={16} />
      </button>
      <button type="button" aria-label="Lịch sử phiên bản" aria-expanded={open} onClick={() => setOpen((o) => !o)} className="rounded-full bg-surface-2 p-2 hover:text-primary">
        <History size={16} />
      </button>
      {open && (
        <div className="absolute right-0 top-11 z-30 w-72 rounded-2xl border border-border bg-surface p-2 shadow-[var(--shadow-card)]">
          <p className="px-2 pb-1 text-xs text-muted">Tự lưu sau mỗi thay đổi · bấm để khôi phục</p>
          <ul className="max-h-72 overflow-y-auto">
            {versions.map((v) => (
              <li key={v.id}>
                <button
                  type="button"
                  disabled={disabled || v.id === currentId}
                  onClick={() => {
                    onRestore(v.id);
                    setOpen(false);
                  }}
                  className="flex w-full items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-left text-xs hover:bg-surface-2 disabled:opacity-60"
                >
                  <span className="truncate">{v.label}</span>
                  <span className="shrink-0 text-muted">{v.id === currentId ? "Đang dùng" : new Date(v.created_at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
