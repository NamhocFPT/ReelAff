"use client";

import { useEffect, useState, type FormEvent } from "react";

import { Button, Card } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Feedback";
import { SubmitButton, TextField } from "@/components/ui/Form";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import type { BrandKit } from "@/lib/types";

import { MascotPreview } from "./MascotPreview";

export const DEFAULT_BRAND: BrandKit = { mascot_name: "Vẹt Vàng", color: "#FAD85D", accent: "#2BB673", show_mascot: true };
const PRESETS = [
  { name: "Vàng", color: "#FAD85D", accent: "#2BB673" },
  { name: "Xanh lá", color: "#5DD39E", accent: "#F5A623" },
  { name: "Xanh dương", color: "#6EC6FF", accent: "#FF7A59" },
  { name: "Hồng", color: "#FF9EC7", accent: "#7B61FF" },
];
const HEX = /^#[0-9a-fA-F]{6}$/;

export function validateBrand(b: BrandKit): string | null {
  if (!b.mascot_name.trim()) return "Vui lòng đặt tên cho linh vật";
  if (b.mascot_name.trim().length > 40) return "Tên linh vật tối đa 40 ký tự";
  if (!HEX.test(b.color) || !HEX.test(b.accent)) return "Màu phải ở dạng #RRGGBB, ví dụ #FAD85D";
  return null;
}

/** Bộ nhận diện: linh vật vẹt xuất hiện xuyên suốt mọi video của tài khoản. */
export function BrandKitCard() {
  const toast = useToast();
  const [brand, setBrand] = useState<BrandKit>(DEFAULT_BRAND);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.brand().then(
      (b) => {
        setBrand(b);
        setLoaded(true);
      },
      () => setLoaded(true),
    );
  }, []);

  const set = (patch: Partial<BrandKit>) => setBrand((b) => ({ ...b, ...patch }));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const err = validateBrand(brand);
    if (err) return setError(err);
    setBusy(true);
    setError(null);
    try {
      setBrand(await api.saveBrand(brand));
      toast({ kind: "success", title: "Đã lưu bộ nhận diện", body: "Áp dụng cho các cảnh tạo từ bây giờ." });
    } catch (e2) {
      setError((e2 as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card
      title="Bộ nhận diện"
      subtitle="Linh vật vẹt xuất hiện xuyên suốt mọi video (nhân vật tự vẽ, không dùng hình có bản quyền)."
    >
      <form onSubmit={onSubmit} className="grid gap-6 md:grid-cols-[180px_1fr]" aria-busy={!loaded}>
        <div
          className="grid place-items-center rounded-2xl bg-surface-2 p-4"
          data-testid="mascot-preview"
          aria-label={`Xem trước linh vật ${brand.mascot_name}`}
        >
          <div className={brand.show_mascot ? "" : "opacity-30"}>
            <MascotPreview color={HEX.test(brand.color) ? brand.color : DEFAULT_BRAND.color} accent={HEX.test(brand.accent) ? brand.accent : DEFAULT_BRAND.accent} />
          </div>
          <p className="mt-2 text-sm font-semibold">{brand.mascot_name || "…"}</p>
        </div>
        <div className="space-y-4">
          {error && <Notice kind="error">{error}</Notice>}
          <TextField
            label="Tên linh vật"
            name="mascot_name"
            value={brand.mascot_name}
            maxLength={40}
            onChange={(e) => set({ mascot_name: e.target.value })}
          />
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 text-sm">
              <input type="color" aria-label="Màu chính" value={brand.color} onChange={(e) => set({ color: e.target.value.toUpperCase() })} className="h-9 w-12 cursor-pointer rounded-lg border border-border bg-transparent" />
              Màu chính <span className="font-mono text-xs text-muted">{brand.color}</span>
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="color" aria-label="Màu phụ" value={brand.accent} onChange={(e) => set({ accent: e.target.value.toUpperCase() })} className="h-9 w-12 cursor-pointer rounded-lg border border-border bg-transparent" />
              Màu phụ (mào, cánh) <span className="font-mono text-xs text-muted">{brand.accent}</span>
            </label>
          </div>
          <div className="flex flex-wrap gap-2" role="group" aria-label="Bộ màu gợi ý">
            {PRESETS.map((p) => (
              <Button key={p.name} onClick={() => set({ color: p.color, accent: p.accent })} className="!px-3 !py-1.5 text-xs">
                <span className="inline-block h-3 w-3 rounded-full" style={{ background: p.color }} />
                <span className="inline-block h-3 w-3 rounded-full" style={{ background: p.accent }} /> {p.name}
              </Button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={brand.show_mascot} onChange={(e) => set({ show_mascot: e.target.checked })} />
            Hiện linh vật trong video
          </label>
          <SubmitButton busy={busy}>Lưu bộ nhận diện</SubmitButton>
        </div>
      </form>
    </Card>
  );
}
