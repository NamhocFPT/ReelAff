"use client";

import type { StockMode } from "@/lib/types";

export const STOCK_MODES: { id: StockMode; label: string }[] = [
  { id: "auto", label: "Tự động (kho nào có khoá)" },
  { id: "pixabay", label: "Pixabay" },
  { id: "pexels", label: "Pexels" },
  { id: "off", label: "Tắt (nền màu)" },
];

const cls = "w-full rounded-2xl bg-surface-2 px-4 py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary";

/** "Tự chọn cảnh nền": video/ảnh miễn phí làm nền mờ cho các cảnh không phải ảnh sản phẩm. */
export function StockModeSelect({ value, onChange, inherit }: { value: StockMode | null | undefined; onChange: (v: StockMode | null) => void; inherit?: string }) {
  return (
    <label className="block space-y-2">
      <span className="text-sm text-muted">Tự chọn cảnh nền</span>
      <select aria-label="Tự chọn cảnh nền" className={cls} value={value ?? ""} onChange={(e) => onChange((e.target.value || null) as StockMode | null)}>
        {inherit && <option value="">{inherit}</option>}
        {STOCK_MODES.map((m) => (
          <option key={m.id} value={m.id}>
            {m.label}
          </option>
        ))}
      </select>
    </label>
  );
}
