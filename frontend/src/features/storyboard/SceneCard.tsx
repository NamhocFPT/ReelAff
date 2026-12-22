"use client";

import {
  ArrowDown,
  ArrowUp,
  Check,
  Image as ImageIcon,
  Loader2,
  Merge,
  RefreshCw,
  RotateCcw,
  Scissors,
  Smile,
  Trash2,
} from "lucide-react";
import { useState } from "react";

import type { ProductImage, Scene, SceneEdit } from "@/lib/types";

import { isBusy, ROLE_LABEL, SCENE_STATUS } from "./labels";

export interface SceneActions {
  edit: (id: number, b: SceneEdit) => void;
  move: (id: number, dir: -1 | 1) => void;
  split: (id: number) => void;
  mergeNext: (id: number) => void;
  remove: (id: number) => void;
  retry: (id: number) => void;
  regenerate: (id: number) => void;
}

const field = "w-full rounded-xl bg-surface px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-primary/60 disabled:opacity-60";
const iconBtn = "grid size-8 place-items-center rounded-full bg-surface hover:brightness-125 disabled:opacity-40";

export function SceneStatusBadge({ scene }: { scene: Scene }) {
  const s = SCENE_STATUS[scene.status];
  return (
    <span className={`inline-flex items-center gap-1.5 text-xs font-medium ${s.tone}`} data-testid={`status-${scene.id}`}>
      {isBusy(scene.status) ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <span className="size-2 rounded-full bg-current" aria-hidden />}
      {s.label}
      {s.step ? <span className="text-muted">({s.step}/3)</span> : null}
    </span>
  );
}

/** Ô sửa nhanh: lưu khi rời ô (blur) và chỉ khi nội dung thật sự đổi. */
function InlineText({
  label,
  value,
  disabled,
  multiline,
  maxLength,
  onSave,
}: {
  label: string;
  value: string;
  disabled: boolean;
  multiline?: boolean;
  maxLength: number;
  onSave: (v: string) => void;
}) {
  const [draft, setDraft] = useState(value);
  const [synced, setSynced] = useState(value);
  if (value !== synced) {
    // Dữ liệu mới từ máy chủ (ví dụ sau khi tách cảnh) -> cập nhật ô
    setSynced(value);
    setDraft(value);
  }
  const commit = () => {
    const v = draft.trim();
    if (v !== value.trim()) onSave(v);
  };
  const common = {
    "aria-label": label,
    value: draft,
    disabled,
    maxLength,
    onChange: (e: { target: { value: string } }) => setDraft(e.target.value),
    onBlur: commit,
    className: field,
  };
  return (
    <label className="block space-y-1">
      <span className="text-xs text-muted">{label}</span>
      {multiline ? <textarea rows={2} {...common} /> : <input {...common} />}
    </label>
  );
}

function Preview({ scene, productImage, images }: { scene: Scene; productImage: string | null; images: ProductImage[] }) {
  if (scene.preview_url) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={scene.preview_url} alt={`Xem trước cảnh ${scene.position + 1}`} className="h-full w-full object-cover" />;
  }
  if (scene.asset === "icon" && scene.icon) return <span className="text-5xl">{scene.icon}</span>;
  if (scene.asset === "mascot") return <Smile size={48} className="text-primary" aria-hidden />;
  const chosen = images.find((i) => i.name === scene.image)?.url ?? productImage;
  if (chosen) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={chosen} alt="" className="h-full w-full object-cover opacity-60" />;
  }
  return <ImageIcon size={40} className="text-muted" aria-hidden />;
}

export function SceneCard({
  scene,
  index,
  count,
  productImage,
  images = [],
  locked,
  requeueLocked = locked,
  actions,
}: {
  scene: Scene;
  index: number;
  count: number;
  productImage: string | null;
  /** Ảnh sản phẩm đã tải lên (sản phẩm thủ công) để chọn riêng cho cảnh. */
  images?: ProductImage[];
  /** Đang tạo cảnh / dựng video: khoá sửa cấu trúc. */
  locked: boolean;
  /** Thử lại / tạo lại một cảnh vẫn được khi cảnh khác đang chạy. */
  requeueLocked?: boolean;
  actions: SceneActions;
}) {
  const busy = isBusy(scene.status);
  const disabled = locked || busy;
  return (
    <article
      aria-label={`Cảnh ${index + 1}`}
      className={`animate-fade-up grid gap-4 rounded-2xl bg-surface-2 p-4 md:grid-cols-[120px_1fr] ${scene.status === "failed" ? "ring-1 ring-danger/50" : ""}`}
    >
      <div className="relative grid aspect-[9/16] w-full max-w-[120px] place-items-center overflow-hidden rounded-xl bg-surface">
        <Preview scene={scene} productImage={productImage} images={images} />
        {busy && <div className="absolute inset-0 animate-pulse bg-primary/10" aria-hidden />}
      </div>

      <div className="min-w-0 space-y-3">
        <header className="flex flex-wrap items-center gap-2">
          <span className="rounded-full bg-primary px-2.5 py-0.5 text-xs font-bold text-on-accent">#{index + 1}</span>
          <span className="rounded-full bg-surface px-2.5 py-0.5 text-xs text-muted">{ROLE_LABEL[scene.role]}</span>
          <SceneStatusBadge scene={scene} />
          <span className="text-xs text-muted">
            {scene.effective_duration.toFixed(1)}s
            {scene.elapsed_seconds != null && (busy || scene.status === "done" || scene.status === "failed")
              ? ` · ${busy ? "đã chạy" : "mất"} ${Math.round(scene.elapsed_seconds)}s`
              : ""}
            {scene.attempts > 1 ? ` · lần ${scene.attempts}` : ""}
          </span>
          <div className="ml-auto flex gap-1.5">
            <button type="button" aria-label={`Đưa cảnh ${index + 1} lên`} className={iconBtn} disabled={disabled || index === 0} onClick={() => actions.move(scene.id, -1)}>
              <ArrowUp size={15} />
            </button>
            <button type="button" aria-label={`Đưa cảnh ${index + 1} xuống`} className={iconBtn} disabled={disabled || index === count - 1} onClick={() => actions.move(scene.id, 1)}>
              <ArrowDown size={15} />
            </button>
            <button type="button" aria-label={`Tách cảnh ${index + 1}`} title="Tách đôi" className={iconBtn} disabled={disabled} onClick={() => actions.split(scene.id)}>
              <Scissors size={15} />
            </button>
            <button type="button" aria-label={`Gộp cảnh ${index + 1} với cảnh sau`} title="Gộp với cảnh sau" className={iconBtn} disabled={disabled || index === count - 1} onClick={() => actions.mergeNext(scene.id)}>
              <Merge size={15} />
            </button>
            <button type="button" aria-label={`Xoá cảnh ${index + 1}`} className={`${iconBtn} text-danger`} disabled={disabled || count <= 1} onClick={() => actions.remove(scene.id)}>
              <Trash2 size={15} />
            </button>
          </div>
        </header>

        {scene.error && (
          <p role="alert" className="rounded-xl bg-danger/10 px-3 py-2 text-sm text-danger">
            {scene.error}
          </p>
        )}

        <InlineText label="Lời đọc" multiline maxLength={400} value={scene.narration} disabled={disabled} onSave={(v) => v && actions.edit(scene.id, { narration: v })} />
        {scene.asset === "product" && images.length > 1 && (
          <div className="space-y-1" role="radiogroup" aria-label={`Ảnh cho cảnh ${index + 1}`}>
            <span className="text-xs text-muted">Ảnh sản phẩm cho cảnh</span>
            <div className="flex flex-wrap gap-1.5">
              {images.map((img, i) => {
                const active = (scene.image ?? images[0].name) === img.name;
                return (
                  <button
                    key={img.name}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    aria-label={`Ảnh ${i + 1}`}
                    disabled={disabled}
                    onClick={() => !active && actions.edit(scene.id, { image: i === 0 ? null : img.name })}
                    className={`size-10 overflow-hidden rounded-lg disabled:opacity-50 ${active ? "ring-2 ring-primary" : "opacity-70 hover:opacity-100"}`}
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={img.url} alt="" className="h-full w-full object-cover" />
                  </button>
                );
              })}
            </div>
          </div>
        )}
        <div className="grid gap-3 md:grid-cols-[1fr_1fr_110px]">
          <InlineText label="Chữ trên màn hình" maxLength={80} value={scene.caption} disabled={disabled} onSave={(v) => actions.edit(scene.id, { caption: v })} />
          <InlineText label="Mô tả hình" maxLength={300} value={scene.visual} disabled={disabled} onSave={(v) => actions.edit(scene.id, { visual: v })} />
          <label className="block space-y-1">
            <span className="text-xs text-muted">Thời lượng (giây)</span>
            <select
              aria-label="Thời lượng (giây)"
              className={field}
              disabled={disabled}
              value={String(scene.duration)}
              onChange={(e) => actions.edit(scene.id, { duration: Number(e.target.value) })}
            >
              {[3, 3.5, 4, 4.5, 5, 5.5, 6, 6.5, 7, 7.5, 8].map((d) => (
                <option key={d} value={String(d)}>
                  {d}s
                </option>
              ))}
            </select>
          </label>
        </div>

        <footer className="flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={scene.approved}
              disabled={disabled}
              onChange={(e) => actions.edit(scene.id, { approved: e.target.checked })}
              className="size-4 accent-[var(--color-primary)]"
            />
            Đã duyệt
          </label>
          {scene.audio_url && <audio controls src={scene.audio_url} className="h-8 max-w-[220px]" aria-label={`Giọng đọc cảnh ${index + 1}`} />}
          {scene.timing_source === "estimated" && <span className="text-xs text-muted" title="Chưa cài faster-whisper">phụ đề ước lượng</span>}
          <div className="ml-auto flex gap-2">
            {scene.status === "failed" && (
              <button type="button" onClick={() => actions.retry(scene.id)} disabled={requeueLocked} className="inline-flex items-center gap-1.5 rounded-full bg-danger px-3 py-1.5 text-sm font-medium text-white hover:brightness-110 disabled:opacity-50">
                <RotateCcw size={14} /> Thử lại
              </button>
            )}
            {scene.status === "done" && (
              <button type="button" onClick={() => actions.regenerate(scene.id)} disabled={requeueLocked} className="inline-flex items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-sm hover:brightness-125 disabled:opacity-50">
                <RefreshCw size={14} /> Tạo lại cảnh này
              </button>
            )}
            {scene.status === "done" && <Check size={18} className="self-center text-green" aria-label="Cảnh đã xong" />}
          </div>
        </footer>
      </div>
    </article>
  );
}
