"use client";

import { Clapperboard, RefreshCw, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { api } from "@/lib/api";
import type { Acting, ActingCatalog } from "@/lib/types";

let cached: Promise<ActingCatalog> | null = null;
/** Danh mục hoạt cảnh tải một lần cho cả trang. */
export function loadActingCatalog(): Promise<ActingCatalog> {
  cached ??= api.actingCatalog().catch((e) => {
    cached = null;
    throw e;
  });
  return cached;
}
export function resetActingCatalog() {
  cached = null;
}

export function useActingCatalog(enabled = true): ActingCatalog | null {
  const [cat, setCat] = useState<ActingCatalog | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    loadActingCatalog()
      .then((c) => alive && Array.isArray(c?.actions) && setCat(c))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [enabled]);
  return cat;
}

/** Ô xem trước nhỏ: emoji chuyển động theo kiểu hoạt cảnh (CSS, nhẹ). */
export function ActingThumb({ emoji, motion, size = 40 }: { emoji: string; motion: string; size?: number }) {
  const anim =
    motion === "lie" ? "acting-lie" : motion === "run" || motion === "walk" || motion === "jump" || motion === "bounce" ? "acting-hop" : motion === "shake" || motion === "sway" ? "acting-sway" : "acting-bob";
  return (
    <span aria-hidden className="grid shrink-0 place-items-center rounded-xl bg-surface-2" style={{ width: size, height: size }}>
      <span className={anim} style={{ fontSize: size * 0.55, lineHeight: 1 }}>
        {emoji}
      </span>
    </span>
  );
}

export function ActingPicker({
  sceneId,
  acting,
  disabled,
  productScene,
  onChange,
}: {
  sceneId: number;
  acting: Acting | null | undefined;
  disabled: boolean;
  productScene: boolean;
  onChange: (a: Acting | null) => void;
}) {
  const [open, setOpen] = useState(false);
  // Chỉ tải danh mục khi cảnh đã có hoạt cảnh hoặc người dùng mở bảng chọn.
  const cat = useActingCatalog(Boolean(acting) || open);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const current = cat?.actions.find((a) => a.id === acting?.action);
  const stageLabel = (id?: string) => cat?.stages.find((s) => s.id === id)?.label;
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    const all = cat?.actions ?? [];
    const sorted = productScene ? [...all.filter((a) => a.product), ...all.filter((a) => !a.product)] : all;
    return t ? sorted.filter((a) => a.label.toLowerCase().includes(t) || a.id.includes(t)) : sorted;
  }, [cat, q, productScene]);

  const suggest = async () => {
    setBusy(true);
    try {
      onChange(await api.suggestActing(sceneId));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2" data-testid={`acting-${sceneId}`}>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="text-xs text-muted">Hoạt cảnh:</span>
        {current ? (
          <span className="inline-flex items-center gap-2 rounded-full bg-surface px-2.5 py-1 text-xs">
            <ActingThumb emoji={current.emoji} motion={current.motion} size={22} />
            {current.label}
            {stageLabel(acting?.setting ?? current.stage) ? <span className="text-muted">· {stageLabel(acting?.setting ?? current.stage)}</span> : null}
          </span>
        ) : (
          <span className="text-xs text-muted">Đứng nói (mẫu cảnh thường)</span>
        )}
        <button type="button" disabled={disabled} onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-1 rounded-full bg-surface px-3 py-1 text-xs whitespace-nowrap hover:brightness-125 disabled:opacity-50">
          <Clapperboard size={13} aria-hidden /> {current ? "Đổi hoạt cảnh" : "Thêm hoạt cảnh"}
        </button>
        <button type="button" disabled={disabled || busy} onClick={suggest} className="inline-flex items-center gap-1 text-xs whitespace-nowrap text-primary underline disabled:opacity-50">
          <RefreshCw size={12} aria-hidden className={busy ? "animate-spin" : ""} /> Gợi ý lại
        </button>
        {current && (
          <button type="button" disabled={disabled} onClick={() => onChange(null)} className="text-xs whitespace-nowrap text-danger underline disabled:opacity-50">
            Tắt
          </button>
        )}
      </div>
      {open && !disabled && (
        <section aria-label="Chọn hoạt cảnh" className="animate-fade-up space-y-3 rounded-2xl border border-border bg-surface p-3">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-semibold">Chọn hoạt cảnh</h3>
            <label className="relative ml-auto min-w-0 flex-1 sm:max-w-56">
              <Search size={14} aria-hidden className="absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" />
              <input aria-label="Tìm hoạt cảnh" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm: nắng, ngủ, tạ…" className="w-full rounded-xl bg-surface-2 py-1.5 pr-2 pl-8 text-sm outline-none focus:ring-1 focus:ring-primary/60" />
            </label>
            <button type="button" aria-label="Đóng" onClick={() => setOpen(false)} className="grid size-8 place-items-center rounded-full hover:bg-surface-2">
              <X size={16} aria-hidden />
            </button>
          </div>
          {!cat ? (
            <p className="text-sm text-muted">Đang tải danh mục…</p>
          ) : list.length === 0 ? (
            <p className="text-sm text-muted">Không có hoạt cảnh khớp “{q}”.</p>
          ) : (
            <div className="grid grid-cols-[repeat(auto-fill,minmax(130px,1fr))] gap-2">
              {list.map((a) => {
                const active = a.id === acting?.action;
                return (
                  <button
                    key={a.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => {
                      onChange({ action: a.id, camera: acting?.camera ?? "zoom_in" });
                      setOpen(false);
                    }}
                    className={`flex items-center gap-2 rounded-xl border p-2 text-left text-xs hover:border-primary/60 ${active ? "border-primary bg-primary/10" : "border-border"}`}
                  >
                    <ActingThumb emoji={a.emoji} motion={a.motion} size={34} />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{a.label}</span>
                      <span className="block truncate text-muted">{stageLabel(a.stage)}{a.product ? " · sản phẩm" : ""}</span>
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          <p className="text-xs text-muted">Nhân vật diễn đúng điều đang nói, ví dụ “phơi nắng” → nằm dưới nắng ở bãi biển. Cảnh sản phẩm giữ ảnh thật làm trung tâm.</p>
        </section>
      )}
    </div>
  );
}
