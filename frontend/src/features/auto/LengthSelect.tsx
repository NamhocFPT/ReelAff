"use client";

import type { ContentLength } from "@/lib/types";

export const LENGTH_OPTIONS: { id: ContentLength; label: string }[] = [
  { id: "short", label: "Ngắn ~20 giây (3 ý chính)" },
  { id: "medium", label: "Vừa ~40 giây (4 ý chính)" },
  { id: "long", label: "Dài ~60 giây (5 ý chính)" },
];

const cls = "w-full rounded-2xl bg-surface-2 px-4 py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary";

/** Độ dài nội dung chính AI viết (mở đầu, ý chính, ví dụ, mẹo, kêu gọi). */
export function LengthSelect({ value, onChange }: { value: ContentLength; onChange: (v: ContentLength) => void }) {
  return (
    <label className="block space-y-2">
      <span className="text-sm text-muted">Độ dài nội dung</span>
      <select aria-label="Độ dài nội dung" className={cls} value={value} onChange={(e) => onChange(e.target.value as ContentLength)}>
        {LENGTH_OPTIONS.map((m) => (
          <option key={m.id} value={m.id}>
            {m.label}
          </option>
        ))}
      </select>
    </label>
  );
}
