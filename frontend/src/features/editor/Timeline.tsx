"use client";

import type { PlayerRef } from "@remotion/player";
import { Music2, Trash2, Upload } from "lucide-react";
import { type RefObject, useEffect, useRef, useState } from "react";

import { SCENE_STATUS, TEMPLATE_LABEL } from "@/features/storyboard/labels";
import type { Scene } from "@/lib/types";

const PX = 56; // điểm ảnh cho mỗi giây
const FPS = 30;

export interface Clip {
  scene: Scene;
  start: number;
  duration: number;
}

export function Timeline({
  clips,
  selectedId,
  onSelect,
  onReorder,
  playerRef,
  music,
  disabled,
}: {
  clips: Clip[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  onReorder: (ids: number[]) => void;
  playerRef: RefObject<PlayerRef | null>;
  music: { name: string; volume: number; onUpload: (f: File) => void; onVolume: (v: number) => void; onRemove: () => void };
  disabled: boolean;
}) {
  const [t, setT] = useState(0);
  const [dragId, setDragId] = useState<number | null>(null);
  const [volume, setVolume] = useState<number | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const total = clips.reduce((s, c) => s + c.duration, 0);

  useEffect(() => {
    const p = playerRef.current;
    if (!p) return;
    const onFrame = (e: { detail: { frame: number } }) => setT(e.detail.frame / FPS);
    p.addEventListener("frameupdate", onFrame);
    return () => p.removeEventListener("frameupdate", onFrame);
  }, [playerRef, clips.length]);

  const drop = (targetId: number) => {
    if (dragId == null || dragId === targetId) return;
    const ids = clips.map((c) => c.scene.id).filter((id) => id !== dragId);
    ids.splice(ids.indexOf(targetId) + (clips.findIndex((c) => c.scene.id === dragId) < clips.findIndex((c) => c.scene.id === targetId) ? 1 : 0), 0, dragId);
    setDragId(null);
    onReorder(ids);
  };

  const seek = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const sec = Math.max(0, Math.min(total, (e.clientX - rect.left) / PX));
    playerRef.current?.seekTo(Math.round(sec * FPS));
  };

  return (
    <section aria-label="Dòng thời gian" className="rounded-3xl bg-surface p-4">
      <div className="mb-2 flex items-center justify-between text-xs text-muted">
        <span>
          Dòng thời gian · {t.toFixed(1)}s / {total.toFixed(1)}s
        </span>
        <span>Kéo thả để đổi thứ tự cảnh</span>
      </div>
      <div data-allow-hscroll className="overflow-x-auto pb-2">
        <div className="relative" style={{ width: Math.max(total * PX, 320) }}>
          <div role="slider" aria-label="Tua video" aria-valuemin={0} aria-valuemax={Math.round(total)} aria-valuenow={Math.round(t)} tabIndex={-1} onClick={seek} className="relative h-5 cursor-pointer border-b border-border">
            {Array.from({ length: Math.floor(total) + 1 }, (_, s) => (
              <span key={s} className="absolute top-0 text-[10px] text-muted" style={{ left: s * PX }}>
                {s % 2 === 0 ? `${s}s` : "·"}
              </span>
            ))}
          </div>
          <ol className="mt-2 flex">
            {clips.map((c, i) => {
              const st = SCENE_STATUS[c.scene.status];
              const sel = c.scene.id === selectedId;
              return (
                <li key={c.scene.id} style={{ width: c.duration * PX }} className="shrink-0 pr-1">
                  <button
                    type="button"
                    draggable={!disabled}
                    onDragStart={() => setDragId(c.scene.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => drop(c.scene.id)}
                    onClick={() => onSelect(c.scene.id)}
                    aria-pressed={sel}
                    aria-label={`Cảnh ${i + 1}: ${TEMPLATE_LABEL[c.scene.template]}`}
                    className={`h-20 w-full overflow-hidden rounded-xl bg-surface-2 p-2 text-left text-xs transition hover:brightness-125 ${sel ? "ring-2 ring-primary" : ""} ${dragId === c.scene.id ? "opacity-50" : ""}`}
                  >
                    <span className="flex items-center gap-1 font-semibold">
                      <span>{i + 1}</span>
                      <span className="truncate">{TEMPLATE_LABEL[c.scene.template]}</span>
                    </span>
                    <span className="block truncate text-muted">{c.scene.caption || c.scene.narration}</span>
                    <span className={`block truncate ${st.tone}`}>
                      {st.label}
                      {c.scene.stickers.length ? ` · ${c.scene.stickers.length} nhãn` : ""}
                      {c.scene.background ? " · nền" : ""}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <div aria-hidden className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-primary" style={{ left: t * PX }} />
          <div className="mt-2 flex h-10 items-center gap-3 rounded-xl bg-surface-2/60 px-3 text-xs">
            <Music2 size={14} />
            {music.name ? (
              <>
                <span className="max-w-48 truncate">{music.name}</span>
                <label className="flex items-center gap-2">
                  <span className="text-muted">Âm lượng</span>
                  <input
                    aria-label="Âm lượng nhạc nền"
                    type="range"
                    min={0}
                    max={100}
                    disabled={disabled}
                    value={Math.round((volume ?? music.volume) * 100)}
                    onChange={(e) => setVolume(Number(e.target.value) / 100)}
                    onPointerUp={() => volume != null && music.onVolume(volume)}
                    onKeyUp={() => volume != null && music.onVolume(volume)}
                  />
                  <span className="w-8">{Math.round((volume ?? music.volume) * 100)}%</span>
                </label>
                <button type="button" disabled={disabled} onClick={music.onRemove} aria-label="Bỏ nhạc nền" className="rounded-full p-1 hover:bg-surface">
                  <Trash2 size={14} />
                </button>
              </>
            ) : (
              <button type="button" disabled={disabled} onClick={() => fileRef.current?.click()} className="inline-flex items-center gap-1 rounded-full bg-surface px-3 py-1 hover:brightness-125 disabled:opacity-50">
                <Upload size={12} /> Thêm nhạc nền (file của bạn: MP3, WAV, M4A)
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/x-m4a,audio/ogg,.mp3,.wav,.m4a,.ogg"
              aria-label="Chọn file nhạc nền"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) music.onUpload(f);
                e.target.value = "";
              }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
