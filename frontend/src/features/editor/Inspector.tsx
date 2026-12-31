"use client";

import { ArrowLeft, ArrowRight, Combine, Copy, ImagePlus, Plus, Scissors, Trash2, X } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/Card";
import { ActingPicker } from "@/features/acting/ActingPicker";
import { HostAvatar } from "@/features/storyboard/HostAvatar";
import { hostDisplayName, isStickman, poseLabel, posesFor, templateInfo, TEMPLATES } from "@/features/storyboard/labels";
import type { HostRig, Look, MascotPose, Scene, SceneEdit, SceneTemplate, Sticker } from "@/lib/types";

import type { SceneDraft } from "./props";

export interface EditorObject {
  kind: "caption" | "subtitle" | "character" | "sticker";
  stickerIndex?: number;
}

export const STICKER_PRESETS = ["🔥 Hot", "✅ Đáng thử", "💡 Mẹo", "😱", "👉 Xem ngay", "⭐"];
const input = "w-full rounded-2xl bg-surface-2 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-60";

export function Inspector({
  scene,
  index,
  count,
  draft,
  templates,
  disabled,
  onDraft,
  onSave,
  onAction,
  onPickBackground,
  hostName,
  hostSpecies,
  hostRig,
  look,
  activeObj,
  extra,
}: {
  scene: Scene;
  index: number;
  count: number;
  draft: SceneDraft;
  templates: SceneTemplate[];
  disabled: boolean;
  onDraft: (d: SceneDraft) => void;
  onSave: (edit: SceneEdit) => void;
  onAction: (a: "duplicate" | "split" | "merge" | "delete" | "left" | "right" | "clear-bg") => void;
  onPickBackground: () => void;
  hostName?: string;
  hostSpecies?: string;
  hostRig?: HostRig | null;
  look?: Look | null;
  activeObj?: EditorObject | null;
  extra?: ReactNode;
}) {
  const [custom, setCustom] = useState("");
  const captionRef = useRef<HTMLInputElement>(null);
  const poseRef = useRef<HTMLSelectElement>(null);
  const extraRef = useRef<HTMLDivElement>(null);
  const stickerRefs = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    if (!activeObj) return;
    if (activeObj.kind === "caption") {
      captionRef.current?.focus();
      captionRef.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
    } else if (activeObj.kind === "character") {
      poseRef.current?.focus();
      poseRef.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
    } else if (activeObj.kind === "subtitle") {
      extraRef.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
    } else if (activeObj.kind === "sticker" && activeObj.stickerIndex != null) {
      const el = stickerRefs.current[activeObj.stickerIndex];
      el?.focus();
      el?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
    }
  }, [activeObj]);

  const caption = draft.caption ?? scene.caption;
  const narration = draft.narration ?? scene.narration;
  const duration = draft.duration ?? scene.duration;
  const stickers = draft.stickers ?? scene.stickers;
  const minDur = Math.max(1, Math.min(scene.audio_duration ?? 1, 20));
  const stick = isStickman(hostSpecies);
  const availPoses = posesFor(hostSpecies);
  const poseSelectVal = availPoses.includes(scene.pose) ? scene.pose : availPoses[0];
  const ring = (match: boolean) => (match ? "rounded-2xl p-2 ring-2 ring-primary bg-primary/5 transition" : "");

  const setStickers = (next: Sticker[], save = false) => {
    onDraft({ ...draft, stickers: next });
    if (save) onSave({ stickers: next });
  };
  const patchSticker = (i: number, p: Partial<Sticker>) => setStickers(stickers.map((s, k) => (k === i ? { ...s, ...p } : s)));
  const commitStickers = () => draft.stickers && onSave({ stickers: draft.stickers });
  const addSticker = (text: string) => {
    if (!text.trim() || stickers.length >= 4) return;
    setStickers([...stickers, { text: text.trim().slice(0, 40), x: 50, y: 40 + stickers.length * 10, size: 1 }], true);
  };

  return (
    <section aria-label={`Chỉnh cảnh ${index + 1}`} className="space-y-4 rounded-3xl bg-surface p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">
          Cảnh {index + 1}/{count}
        </h2>
        {(hostSpecies || hostName) && (
          <span className="inline-flex items-center gap-2 rounded-full bg-surface-2 py-1 pr-3 pl-1 text-xs font-medium">
            <HostAvatar
              hostRig={hostRig}
              hostSpecies={hostSpecies}
              look={look}
              pose={scene.pose}
              action={scene.pose_is_default ? scene.acting?.action : null}
              size={24}
              frameClass="size-6 rounded-full"
            />
            {hostDisplayName(hostName, hostSpecies)} · {stick ? "Người que" : "Linh vật"}
          </span>
        )}
        <span className="text-xs text-muted">{scene.audio_url ? "Đã có giọng đọc" : "Chưa có giọng đọc"}</span>
      </div>

      <label className={`block space-y-1 ${ring(activeObj?.kind === "caption")}`}>
        <span className="text-xs text-muted">Chữ trên màn hình · tự lưu sau 1,5 giây</span>
        <input
          ref={captionRef}
          aria-label="Chữ trên màn hình"
          className={input}
          maxLength={80}
          disabled={disabled}
          value={caption}
          onChange={(e) => onDraft({ ...draft, caption: e.target.value })}
          onBlur={() => draft.caption != null && draft.caption !== scene.caption && onSave({ caption: draft.caption })}
        />
      </label>
      <label className="block space-y-1">
        <span className="text-xs text-muted">Lời đọc (đổi lời sẽ đọc lại giọng cho riêng cảnh này)</span>
        <textarea
          aria-label="Lời đọc"
          className={`${input} min-h-20`}
          maxLength={400}
          disabled={disabled}
          value={narration}
          onChange={(e) => onDraft({ ...draft, narration: e.target.value })}
          onBlur={() => draft.narration != null && draft.narration.trim() && draft.narration !== scene.narration && onSave({ narration: draft.narration.trim() })}
        />
      </label>

      <div className={`space-y-3 ${ring(activeObj?.kind === "character")}`}>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="text-xs text-muted">Mẫu cảnh (bố cục khung hình)</span>
            <select aria-label="Mẫu cảnh" className={input} disabled={disabled} value={scene.template} onChange={(e) => onSave({ template: e.target.value as SceneTemplate })}>
              {TEMPLATES.filter((t) => templates.includes(t.id)).map((t) => (
                <option key={t.id} value={t.id}>
                  {templateInfo(t.id, hostName, hostSpecies).label}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-xs text-muted">
              {stick ? `Tư thế Người que (${hostDisplayName(hostName, hostSpecies)})` : hostSpecies ? `Tư thế ${hostDisplayName(hostName, hostSpecies)}` : "Tư thế nhân vật"}
            </span>
            <select ref={poseRef} aria-label="Tư thế nhân vật" className={input} disabled={disabled} value={poseSelectVal} onChange={(e) => onSave({ pose: e.target.value as MascotPose })}>
              {availPoses.map((p) => (
                <option key={p} value={p}>
                  {poseLabel(p, hostSpecies)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {stick && (
          <div className="space-y-1.5">
            <span className="block text-[11px] text-muted">Chọn nhanh tư thế Người que ({availPoses.length} dáng):</span>
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="Chọn nhanh tư thế Người que">
              {availPoses.map((p) => {
                const active = poseSelectVal === p && !scene.pose_is_default;
                return (
                  <button
                    key={p}
                    type="button"
                    disabled={disabled}
                    onClick={() => onSave({ pose: p })}
                    className={`rounded-full px-2.5 py-1 text-xs transition disabled:opacity-50 ${active ? "bg-primary font-semibold text-on-accent" : "bg-surface-2 hover:text-primary"}`}
                  >
                    {poseLabel(p, hostSpecies)}
                  </button>
                );
              })}
            </div>
          </div>
        )}
        {!["so_sanh", "diem_noi_bat", "cta", "dialogue", "list_tips", "fact_card", "qanda"].includes(scene.template) && (
          <ActingPicker sceneId={scene.id} acting={scene.acting} disabled={disabled} productScene={scene.asset === "product"} onChange={(a) => onSave({ acting: a })} />
        )}
      </div>

      <label className="block space-y-1">
        <span className="text-xs text-muted">
          Thời lượng: {duration.toFixed(1)}s {scene.audio_duration ? `(giọng đọc ${scene.audio_duration.toFixed(1)}s — không cắt ngắn hơn)` : ""}
        </span>
        <input
          aria-label="Thời lượng cảnh"
          type="range"
          min={minDur}
          max={20}
          step={0.1}
          disabled={disabled}
          value={Math.max(duration, minDur)}
          className="w-full"
          onChange={(e) => onDraft({ ...draft, duration: Number(e.target.value) })}
          onPointerUp={() => draft.duration != null && onSave({ duration: Math.round(draft.duration * 10) / 10 })}
          onKeyUp={() => draft.duration != null && onSave({ duration: Math.round(draft.duration * 10) / 10 })}
        />
      </label>

      <div ref={extraRef} className={ring(activeObj?.kind === "subtitle")}>
        {extra}
      </div>

      <div className="space-y-2">
        <p className="text-xs text-muted">Nhãn dán ({stickers.length}/4)</p>
        {stickers.map((s, i) => (
          <div key={i} className={`space-y-2 rounded-2xl bg-surface-2 p-3 ${activeObj?.kind === "sticker" && activeObj.stickerIndex === i ? "ring-2 ring-primary" : ""}`}>
            <div className="flex gap-2">
              <input
                ref={(el) => {
                  stickerRefs.current[i] = el;
                }}
                aria-label={`Chữ nhãn ${i + 1}`}
                className={input}
                maxLength={40}
                disabled={disabled}
                value={s.text}
                onChange={(e) => patchSticker(i, { text: e.target.value })}
                onBlur={commitStickers}
              />
              <button type="button" aria-label={`Xoá nhãn ${i + 1}`} disabled={disabled} onClick={() => setStickers(stickers.filter((_, k) => k !== i), true)} className="rounded-full p-2 hover:bg-surface">
                <X size={14} />
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 text-[11px] text-muted">
              {(
                [
                  ["x", "Ngang", 0, 100, 1],
                  ["y", "Dọc", 0, 100, 1],
                  ["size", "Cỡ", 0.5, 3, 0.1],
                ] as const
              ).map(([k, label, min, max, step]) => (
                <label key={k} className="space-y-1">
                  <span>{label}</span>
                  <input
                    aria-label={`${label} nhãn ${i + 1}`}
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    disabled={disabled}
                    value={s[k]}
                    className="w-full"
                    onChange={(e) => patchSticker(i, { [k]: Number(e.target.value) })}
                    onPointerUp={commitStickers}
                    onKeyUp={commitStickers}
                  />
                </label>
              ))}
            </div>
          </div>
        ))}
        {stickers.length < 4 && (
          <div className="flex flex-wrap gap-2">
            {STICKER_PRESETS.map((p) => (
              <button key={p} type="button" disabled={disabled} onClick={() => addSticker(p)} className="rounded-full bg-surface-2 px-3 py-1 text-xs hover:brightness-125 disabled:opacity-50">
                {p}
              </button>
            ))}
            <form
              className="flex gap-1"
              onSubmit={(e) => {
                e.preventDefault();
                addSticker(custom);
                setCustom("");
              }}
            >
              <input aria-label="Nhãn tự viết" placeholder="Tự viết…" maxLength={40} value={custom} onChange={(e) => setCustom(e.target.value)} className="w-28 rounded-full bg-surface-2 px-3 py-1 text-xs outline-none" />
              <button type="submit" aria-label="Thêm nhãn" disabled={disabled || !custom.trim()} className="rounded-full bg-surface-2 p-1.5 disabled:opacity-50">
                <Plus size={12} />
              </button>
            </form>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="text-muted">Cảnh nền:</span>
        {scene.background ? (
          <>
            <span>
              {scene.background.kind === "video" ? "Video" : "Ảnh"} {scene.background.provider === "pexels" ? "Pexels" : "Pixabay"}
              {scene.background.author ? ` · ${scene.background.author}` : ""}
            </span>
            <button type="button" disabled={disabled} onClick={onPickBackground} className="rounded-full bg-surface-2 px-3 py-1 hover:brightness-125">
              Đổi
            </button>
            <button type="button" disabled={disabled} onClick={() => onAction("clear-bg")} className="rounded-full bg-surface-2 px-3 py-1 hover:brightness-125">
              Bỏ
            </button>
          </>
        ) : (
          <button type="button" disabled={disabled} onClick={onPickBackground} className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-3 py-1 hover:brightness-125">
            <ImagePlus size={12} /> Chọn cảnh nền
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2 border-t border-border pt-3">
        <Button onClick={() => onAction("left")} disabled={disabled || index === 0} aria-label="Dời cảnh sang trái">
          <ArrowLeft size={14} />
        </Button>
        <Button onClick={() => onAction("right")} disabled={disabled || index === count - 1} aria-label="Dời cảnh sang phải">
          <ArrowRight size={14} />
        </Button>
        <Button onClick={() => onAction("duplicate")} disabled={disabled} title="Ctrl+D">
          <Copy size={14} /> Nhân bản
        </Button>
        <Button onClick={() => onAction("split")} disabled={disabled}>
          <Scissors size={14} /> Tách đôi
        </Button>
        <Button onClick={() => onAction("merge")} disabled={disabled || index === count - 1}>
          <Combine size={14} /> Gộp với cảnh sau
        </Button>
        <Button onClick={() => onAction("delete")} disabled={disabled || count <= 1} title="Delete">
          <Trash2 size={14} /> Xoá
        </Button>
      </div>
    </section>
  );
}
