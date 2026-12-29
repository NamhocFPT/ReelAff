"use client";

import { Pause, Play, Star, Volume2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { api, ApiError } from "@/lib/api";
import type { VoiceCatalog, VoicePreview } from "@/lib/types";

import { nowPlaying, play, stopAll, subscribe } from "./player";

const POLL_MS = 1000;

function usePlaying() {
  return useSyncExternalStore(subscribe, nowPlaying, () => null);
}

/** Hỏi lại tới khi đoạn nghe thử xong (máy chủ tạo ở chạy nền), rồi phát. */
async function fetchUntilReady(get: () => Promise<VoicePreview>, alive: () => boolean, onPending: () => void): Promise<VoicePreview> {
  for (let i = 0; i < 90 && alive(); i++) {
    const p = await get();
    if (p.status === "ready" || p.status === "error") return p;
    onPending();
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
  return { key: "", status: "error", error: "Quá lâu chưa tạo xong, thử lại sau" };
}

function meta(v: { gender: string; region: string; style: string }) {
  return [v.gender, v.region && `giọng ${v.region}`, v.style].filter(Boolean).join(" · ");
}

/** Bộ chọn giọng dùng chung: nghe đoạn mẫu, nghe với lời của bạn, gắn sao, đặt mặc định. */
export function VoicePickerDialog({
  open,
  value,
  onPick,
  onClose,
  videoId,
  title = "Chọn giọng đọc",
}: {
  open: boolean;
  value: string;
  onPick: (voice: string) => void;
  onClose: () => void;
  /** Mở từ một video: ô "lời của bạn" điền sẵn câu đầu của video. */
  videoId?: number;
  title?: string;
}) {
  const [cat, setCat] = useState<VoiceCatalog | null>(null);
  const [error, setError] = useState("");
  const [text, setText] = useState("");
  const [busy, setBusy] = useState<Record<string, string>>({});
  const [selected, setSelected] = useState(value);
  const [notice, setNotice] = useState("");
  const playing = usePlaying();
  const alive = useRef(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  const load = useCallback(() => api.voiceCatalog().then(setCat, (e) => setError(e instanceof ApiError ? e.message : "Không tải được danh sách giọng")), []);

  useEffect(() => {
    if (!open) return;
    alive.current = true;
    setSelected(value);
    setNotice("");
    void load();
    closeRef.current?.focus();
    if (videoId) {
      // câu đầu của video (đọc từ máy chủ, không tạo âm thanh ở bước này)
      api.storyboard(videoId).then((d) => setText((t) => t || (d.scenes[0]?.narration ?? "").slice(0, 200)), () => undefined);
    }
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => {
      alive.current = false;
      window.removeEventListener("keydown", onKey);
      stopAll();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // còn giọng nào đang tạo đoạn mẫu -> hỏi lại danh sách
  useEffect(() => {
    if (!open || !cat || !cat.voices.some((v) => v.sample.status === "pending" || v.sample.status === "missing")) return;
    const t = setTimeout(() => void load(), 2000);
    return () => clearTimeout(t);
  }, [open, cat, load]);

  function close() {
    stopAll();
    onClose();
  }

  async function listen(voice: string, own: boolean) {
    const id = `${voice}|${own ? text : ""}`;
    if (playing === id) return stopAll();
    setBusy((b) => ({ ...b, [id]: "Đang chuẩn bị…" }));
    try {
      const p = await fetchUntilReady(
        () => api.voicePreview(voice, own ? text : ""),
        () => alive.current,
        () => setBusy((b) => ({ ...b, [id]: "Đang tạo…" })),
      );
      if (p.status === "ready" && p.url && alive.current) play(id, p.url);
      else if (p.status === "error") setBusy((b) => ({ ...b, [id]: p.error || "Không tạo được" }));
      if (p.status === "ready") setBusy((b) => Object.fromEntries(Object.entries(b).filter(([k]) => k !== id)));
    } catch (e) {
      setBusy((b) => ({ ...b, [id]: e instanceof ApiError ? e.message : "Không tạo được" }));
    }
  }

  async function star(voice: string, fav: boolean) {
    await api.voiceFavorite(voice, fav).catch(() => undefined);
    void load();
  }

  async function makeDefault() {
    if (!selected) return;
    await api.voiceDefault(selected);
    setNotice(`Đã đặt “${selected}” làm giọng mặc định cho video mới.`);
    void load();
  }

  if (!open || typeof document === "undefined") return null;
  const ownId = `${selected}|${text}`;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <button type="button" aria-label="Đóng" className="absolute inset-0 bg-black/60" onClick={close} tabIndex={-1} />
      <div role="dialog" aria-modal="true" aria-labelledby="voice-title" className="relative flex max-h-[92dvh] w-full max-w-xl flex-col rounded-t-[24px] bg-surface shadow-2xl sm:rounded-[24px]">
        <div className="flex items-center gap-3 border-b border-border px-5 py-4">
          <Volume2 size={18} className="text-primary" aria-hidden />
          <h2 id="voice-title" className="min-w-0 flex-1 text-lg font-semibold">
            {title}
          </h2>
          <button ref={closeRef} type="button" onClick={close} aria-label="Đóng bộ chọn giọng" className="grid size-9 place-items-center rounded-full hover:bg-surface-2">
            <X size={18} />
          </button>
        </div>
        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {error && <p className="text-sm text-danger">{error}</p>}
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Nghe thử với lời của bạn</span>
            <textarea
              value={text}
              onChange={(e) => setText(e.target.value.slice(0, cat?.max_text ?? 200))}
              maxLength={cat?.max_text ?? 200}
              rows={2}
              placeholder={cat?.sample_text ?? "Gõ một câu (tối đa 200 ký tự)"}
              className="w-full resize-none rounded-2xl border border-border bg-surface-2 px-3 py-2 text-sm outline-none focus:border-primary"
            />
            <span className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted">
              <span>
                {text.length}/{cat?.max_text ?? 200} ký tự · đọc bằng đúng mô hình dựng video{cat && !cat.speed_supported ? " (mô hình này không chỉnh được tốc độ đọc)" : ""}
              </span>
              <button
                type="button"
                disabled={!selected || !text.trim()}
                onClick={() => void listen(selected, true)}
                className="inline-flex h-8 items-center gap-1.5 rounded-full bg-primary px-3 font-semibold text-on-accent disabled:opacity-50"
              >
                {playing === ownId ? <Pause size={14} /> : <Play size={14} />}
                {playing === ownId ? "Dừng" : `Nghe “${selected || "…"}” đọc câu này`}
              </button>
            </span>
            {busy[ownId] && <span className="block text-xs text-muted" role="status">{busy[ownId]}</span>}
          </label>
          <ul className="space-y-2" aria-label="Danh sách giọng">
            {(cat?.voices ?? []).map((v) => {
              const id = `${v.name}|`;
              const on = playing === id;
              const isSel = selected === v.name;
              const state = busy[id] || (v.sample.status === "pending" || v.sample.status === "missing" ? "đang tạo đoạn mẫu" : v.sample.status === "error" ? v.sample.error : "");
              return (
                <li key={v.name} className={`flex flex-wrap items-center gap-3 rounded-2xl border p-3 ${isSel ? "border-primary bg-primary/8" : "border-border"}`}>
                  <button
                    type="button"
                    aria-pressed={on}
                    aria-label={on ? `Dừng giọng ${v.name}` : `Nghe thử giọng ${v.name}`}
                    onClick={() => void listen(v.name, false)}
                    className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 hover:brightness-110"
                  >
                    {on ? <Pause size={16} /> : <Play size={16} />}
                  </button>
                  <button type="button" onClick={() => setSelected(v.name)} aria-pressed={isSel} className="min-w-0 flex-1 text-left">
                    <span className="block font-medium">
                      {v.name}
                      {cat?.default === v.name && <span className="ml-2 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-muted">mặc định</span>}
                    </span>
                    {meta(v) && <span className="block text-xs text-muted">{meta(v)}</span>}
                    {state && <span className="block text-xs text-muted" role="status">{state}</span>}
                  </button>
                  <button
                    type="button"
                    aria-pressed={v.favorite}
                    aria-label={v.favorite ? `Bỏ sao giọng ${v.name}` : `Gắn sao giọng ${v.name}`}
                    onClick={() => void star(v.name, !v.favorite)}
                    className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-surface-2"
                  >
                    <Star size={16} className={v.favorite ? "fill-amber text-amber" : "text-muted"} />
                  </button>
                </li>
              );
            })}
          </ul>
          {notice && <p className="text-sm text-green" role="status">{notice}</p>}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3">
          <button type="button" disabled={!selected} onClick={() => void makeDefault()} className="rounded-full bg-surface-2 px-4 py-2 text-sm disabled:opacity-50">
            Đặt làm giọng mặc định
          </button>
          <button
            type="button"
            disabled={!selected}
            onClick={() => {
              onPick(selected);
              close();
            }}
            className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-accent disabled:opacity-50"
          >
            Dùng giọng này
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/** Nút "Nghe thử" mở bộ chọn giọng, đặt cạnh mọi ô chọn giọng. */
export function VoiceListenButton({ value, onPick, videoId, label = "Nghe thử giọng", disabled }: { value: string; onPick: (v: string) => void; videoId?: number; label?: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-surface-2 px-3 text-sm hover:brightness-110 disabled:opacity-50"
      >
        <Volume2 size={15} aria-hidden /> {label}
      </button>
      <VoicePickerDialog open={open} value={value} onPick={onPick} onClose={() => setOpen(false)} videoId={videoId} />
    </>
  );
}

/** Ô chọn giọng (dùng được trong form không điều khiển: có `name`) + nút nghe thử. */
export function VoiceField({
  name,
  label,
  ariaLabel,
  emptyLabel,
  voices,
  value: controlled,
  defaultValue = "",
  onChange,
  className,
  disabled,
  videoId,
}: {
  name?: string;
  label?: React.ReactNode;
  ariaLabel: string;
  emptyLabel?: string;
  voices: string[];
  value?: string;
  defaultValue?: string;
  onChange?: (v: string) => void;
  className?: string;
  disabled?: boolean;
  videoId?: number;
}) {
  const [inner, setInner] = useState(defaultValue);
  const value = controlled ?? inner;
  const set = (v: string) => {
    if (controlled === undefined) setInner(v);
    onChange?.(v);
  };
  const select = (
    <div className="flex items-center gap-2">
      <select name={name} aria-label={ariaLabel} className={`min-w-0 flex-1 ${className ?? ""}`} value={value} disabled={disabled} onChange={(e) => set(e.target.value)}>
        {emptyLabel !== undefined && <option value="">{emptyLabel}</option>}
        {voices.map((v) => (
          <option key={v}>{v}</option>
        ))}
      </select>
      <VoiceListenButton value={value} onPick={set} videoId={videoId} label="Nghe thử" disabled={disabled} />
    </div>
  );
  if (!label) return select;
  return (
    <div className="block space-y-1">
      <span className="text-sm font-medium">{label}</span>
      {select}
    </div>
  );
}
