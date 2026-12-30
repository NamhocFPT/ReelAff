"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import type { HostRig, Look, SceneTemplate } from "@/lib/types";

import { HostAvatar } from "./HostAvatar";
import { DEFAULT_POSE, templateInfo, TEMPLATE_LABEL, TEMPLATES } from "./labels";

export const templateThumb = (id: SceneTemplate) => `/templates/${id}.png`;

/** Chọn mẫu cảnh: nút xổ xuống có ảnh thu nhỏ của từng mẫu (đúng nhân vật đang chọn). */
export function TemplatePicker({
  value,
  disabled,
  label,
  allowed,
  hostName,
  hostSpecies,
  hostRig,
  look,
  onChange,
}: {
  value: SceneTemplate;
  disabled?: boolean;
  label: string;
  /** Chỉ hiện các mẫu này (video tự do không có mẫu Sản phẩm / Kêu gọi). */
  allowed?: SceneTemplate[];
  hostName?: string;
  hostSpecies?: string;
  hostRig?: HostRig | null;
  look?: Look | null;
  onChange: (t: SceneTemplate) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  const customChar = Boolean((hostSpecies && hostSpecies !== "parrot") || look === "whiteboard" || look === "mono");
  const cur = templateInfo(value, hostName, hostSpecies);
  const thumb = (id: SceneTemplate, size: number, cls: string) =>
    customChar ? (
      <HostAvatar hostRig={hostRig} hostSpecies={hostSpecies} look={look} pose={DEFAULT_POSE[id]} size={size} frameClass={cls} />
    ) : (
      /* eslint-disable-next-line @next/next/no-img-element */
      <img src={templateThumb(id)} alt="" className={cls} />
    );

  return (
    <div className="relative" ref={ref}>
      <span className="mb-1 block text-xs text-muted">Mẫu cảnh</span>
      <button
        type="button"
        aria-label={`${label}: ${TEMPLATE_LABEL[value]}`}
        aria-haspopup="listbox"
        aria-expanded={open}
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className="flex w-full items-center gap-2 rounded-xl bg-surface px-2 py-1.5 text-sm disabled:opacity-60"
      >
        {thumb(value, 22, "h-9 w-5 shrink-0 rounded object-cover")}
        <span className="flex-1 text-left">{cur.label}</span>
        <ChevronDown size={14} className={open ? "rotate-180" : ""} aria-hidden />
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label={label}
          className="animate-pop absolute z-20 mt-1 grid w-[min(92vw,420px)] grid-cols-3 gap-2 rounded-2xl border border-border bg-surface-2 p-2 shadow-xl sm:grid-cols-4"
        >
          {TEMPLATES.filter((t) => t.id === value || (t.id !== "cast" && (!allowed || allowed.includes(t.id)))).map((t) => {
            const info = templateInfo(t.id, hostName, hostSpecies);
            return (
              <li key={t.id} role="option" aria-selected={t.id === value}>
                <button
                  type="button"
                  title={info.hint}
                  onClick={() => {
                    setOpen(false);
                    if (t.id !== value) onChange(t.id);
                  }}
                  className={`w-full rounded-xl p-1.5 text-center text-xs hover:bg-surface ${t.id === value ? "ring-2 ring-primary" : ""}`}
                >
                  {thumb(t.id, 52, "mx-auto mb-1 flex aspect-[9/16] w-full rounded-lg object-cover")}
                  {info.label}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
