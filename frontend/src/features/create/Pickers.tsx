"use client";

import { Plus, Search, UserRound, X } from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";

import { AddReference } from "@/features/references/ReferencesView";
import { api } from "@/lib/api";
import type { Character, CharacterInput, Reference, Rewrite, Series, Species } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import type { Flow } from "./flow";

const fieldCls = "w-full rounded-xl bg-surface-2 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary";

/** Ngăn kéo bên phải: chọn nhân vật / mẫu / tìm mẫu mà không rời luồng Tạo video. */
export function Drawer({ open, title, onClose, children }: { open: boolean; title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <button type="button" aria-label="Đóng" className="absolute inset-0 bg-black/40" onClick={onClose} />
      <aside role="dialog" aria-modal="true" aria-label={title} className="relative flex h-full w-full max-w-3xl flex-col bg-background shadow-2xl">
        <header className="flex items-center justify-between gap-3 border-b border-border px-5 py-4">
          <h2 className="min-w-0 truncate text-lg font-bold">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Đóng ngăn" className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-surface-2">
            <X size={18} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto p-5">{children}</div>
      </aside>
    </div>
  );
}

export const REWRITE_INFO: Record<Rewrite, { title: string; text: string }> = {
  close: { title: "Bám sát", text: "Kể lại trọn câu chuyện, đúng thứ tự ý, lời mới hoàn toàn." },
  balanced: { title: "Cân bằng", text: "Giữ chủ đề, cú mở và twist; sắp lại cho nhịp nhanh hơn." },
  creative: { title: "Sáng tạo", text: "Cùng sự thật, góc kể mới, vẫn giữ cú mở và twist." },
};

/** Chọn video mẫu ngay ở bước 1: một mẫu (1 video) hoặc nhiều mẫu (hàng loạt), thêm mẫu mới tại chỗ. */
export function SamplePanel({ flow, set, onFind }: { flow: Flow; set: (p: Partial<Flow>) => void; onFind: () => void }) {
  const list = useApi(api.references);
  const [adding, setAdding] = useState(false);
  const multi = flow.count === "batch";
  const chosen = multi ? (flow.refs.length ? flow.refs : flow.ref ? [flow.ref] : []) : flow.ref ? [flow.ref] : [];
  const toggle = (r: Reference) => {
    if (!multi) return set({ ref: r.id, refs: [] });
    const next = chosen.includes(r.id) ? chosen.filter((x) => x !== r.id) : [...chosen, r.id].slice(0, 20);
    set({ refs: next, ref: next[0] });
  };
  const refs = list.data ?? [];
  return (
    <div className="space-y-4 rounded-2xl border border-border bg-surface-2/40 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">{multi ? `Chọn các video mẫu (${chosen.length})` : "Chọn video mẫu"}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setAdding((x) => !x)} className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-border px-3 text-sm hover:bg-surface">
            <Plus size={14} /> Thêm mẫu mới
          </button>
          <button type="button" onClick={onFind} className="inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-border px-3 text-sm hover:bg-surface">
            <Search size={14} /> Tìm ở Xu hướng / Nghiên cứu
          </button>
        </div>
      </div>
      {adding && (
        <AddReference
          onAdded={(r) => {
            setAdding(false);
            list.reload();
            if (multi) set({ refs: [...chosen, r.id].slice(0, 20), ref: chosen[0] ?? r.id });
            else set({ ref: r.id, refs: [] });
          }}
        />
      )}
      {list.loading && !list.data ? (
        <p className="text-sm text-muted">Đang tải mẫu…</p>
      ) : refs.length === 0 ? (
        <p className="text-sm text-muted">Chưa có mẫu nào. Bấm “Thêm mẫu mới” để dán link YouTube, tải video hoặc dán lời thoại.</p>
      ) : (
        <ul role={multi ? "group" : "radiogroup"} aria-label="Video mẫu" className="grid max-h-72 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
          {refs.map((r) => {
            const on = chosen.includes(r.id);
            return (
              <li key={r.id} className="min-w-0">
                <button
                  type="button"
                  role={multi ? "checkbox" : "radio"}
                  aria-checked={on}
                  onClick={() => toggle(r)}
                  className={`w-full min-w-0 rounded-xl border px-3 py-2 text-left text-sm transition ${on ? "border-primary bg-primary/10" : "border-border bg-surface hover:border-primary/40"}`}
                >
                  <span className="block truncate font-semibold">{r.title}</span>
                  <span className="block truncate text-xs text-muted">{r.attribution || r.source_kind}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <div>
        <p className="mb-2 text-sm font-semibold">Cách viết lại</p>
        <div role="radiogroup" aria-label="Cách viết lại" className="grid gap-2 sm:grid-cols-3">
          {(Object.keys(REWRITE_INFO) as Rewrite[]).map((k) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={flow.rewrite === k}
              onClick={() => set({ rewrite: k })}
              className={`min-w-0 rounded-xl border px-3 py-2 text-left text-sm ${flow.rewrite === k ? "border-primary bg-primary/10" : "border-border bg-surface hover:border-primary/40"}`}
            >
              <span className="block font-semibold">{REWRITE_INFO[k].title}</span>
              <span className="block text-xs text-muted">{REWRITE_INFO[k].text}</span>
            </button>
          ))}
        </div>
        <p className="mt-2 text-xs text-muted">Chỉ học nội dung của video người khác — không dùng lại hình của họ. Cảnh quay chỉ dùng lại khi là video bạn tự tải lên và có quyền sử dụng.</p>
      </div>
    </div>
  );
}

/** Tên hiển thị của lựa chọn người dẫn */
export function castLabel(flow: Flow, chars: Character[], series: Series[]): string {
  if (flow.series) return `Chuỗi: ${series.find((s) => s.id === flow.series)?.name ?? "đã chọn"}`;
  if (flow.host) return chars.find((c) => c.id === flow.host)?.name ?? "Nhân vật đã chọn";
  return flow.style === "stickman" ? "Người que “Que”" : "Tự chọn theo phong cách";
}

/** Ngăn chọn người dẫn / chuỗi, có tạo nhân vật mới tại chỗ. */
export function CastDrawer({ open, onClose, flow, set }: { open: boolean; onClose: () => void; flow: Flow; set: (p: Partial<Flow>) => void }) {
  const lib = useApi(api.characters);
  const seriesApi = useApi(api.series);
  const [name, setName] = useState("");
  const [species, setSpecies] = useState<Species>("stickman");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const chars = (lib.data?.characters ?? []).filter((c) => !c.archived);
  // Chuyện nhiều tập viết và dựng tập ngay trong chuỗi; ở đây chỉ còn chuỗi cũ (theo chủ đề)
  const series = (seriesApi.data ?? []).filter((s) => !s.archived && s.kind !== "story");
  const pickHost = (id: number, stick?: boolean) => {
    set({ host: id, series: 0, ...(stick ? { style: "stickman" as const } : {}) });
    onClose();
  };

  async function create() {
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    try {
      const c = await api.createCharacter({ name: name.trim(), species } as CharacterInput);
      lib.reload();
      setName("");
      pickHost(c.id, c.species === "stickman");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const row = (on: boolean) => `flex w-full min-w-0 items-center gap-3 rounded-xl border px-3 py-2.5 text-left text-sm ${on ? "border-primary bg-primary/10" : "border-border hover:border-primary/40"}`;
  return (
    <Drawer open={open} title="Người dẫn & chuỗi" onClose={onClose}>
      <div className="space-y-6">
        <section>
          <h3 className="mb-2 text-sm font-semibold">Người dẫn</h3>
          <ul role="radiogroup" aria-label="Người dẫn" className="grid gap-2 sm:grid-cols-2">
            <li>
              <button type="button" role="radio" aria-checked={!flow.host && !flow.series} onClick={() => pickHost(0)} className={row(!flow.host && !flow.series)}>
                <UserRound size={18} className="shrink-0 text-primary" />
                <span className="min-w-0">
                  <span className="block font-semibold">Tự chọn theo phong cách</span>
                  <span className="block text-xs text-muted">Người que cho kể chuyện, linh vật kênh cho sản phẩm</span>
                </span>
              </button>
            </li>
            {chars.map((c) => (
              <li key={c.id}>
                <button type="button" role="radio" aria-checked={flow.host === c.id && !flow.series} onClick={() => pickHost(c.id, c.species === "stickman")} className={row(flow.host === c.id && !flow.series)}>
                  <span className="grid size-8 shrink-0 place-items-center rounded-full text-xs font-bold text-white" style={{ background: c.color }} aria-hidden>
                    {c.name.slice(0, 1)}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">
                      {c.name}
                      {c.is_host ? " · mặc định" : ""}
                    </span>
                    <span className="block truncate text-xs text-muted">{c.species_label}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section className="space-y-2 rounded-2xl border border-dashed border-border p-4">
          <h3 className="text-sm font-semibold">Tạo nhân vật mới</h3>
          <div className="flex flex-wrap gap-2">
            <input aria-label="Tên nhân vật mới" className={`${fieldCls} min-w-0 flex-1`} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ví dụ: Que, Mèo Mun" />
            <select aria-label="Loài" className={`${fieldCls} w-auto`} value={species} onChange={(e) => setSpecies(e.target.value as Species)}>
              {(lib.data?.species ?? []).map((o) => (
                <option key={o.id} value={o.id}>
                  {o.label}
                </option>
              ))}
            </select>
            <button type="button" disabled={busy || !name.trim()} onClick={() => void create()} className="inline-flex h-10 items-center gap-1.5 whitespace-nowrap rounded-full bg-primary px-4 text-sm font-semibold text-on-accent disabled:opacity-50">
              <Plus size={14} /> {busy ? "Đang tạo…" : "Tạo và chọn"}
            </button>
          </div>
          {error && <p className="text-sm text-danger">{error}</p>}
          <p className="text-xs text-muted">Video lẻ đọc bằng giọng của từng nhân vật đã chọn. Chỉnh màu, phụ kiện, giọng trong Nhân vật & chuỗi. Chuyện nhiều tập làm ở Nhân vật & chuỗi → Chuỗi video.</p>
        </section>
        {series.length > 0 && (
          <section>
            <h3 className="mb-2 text-sm font-semibold">Hoặc làm tập mới của một chuỗi cũ (theo chủ đề)</h3>
            <ul role="radiogroup" aria-label="Chuỗi video" className="grid gap-2 sm:grid-cols-2">
              {series.map((s) => (
                <li key={s.id}>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={flow.series === s.id}
                    onClick={() => {
                      set({ series: s.id, host: 0 });
                      onClose();
                    }}
                    className={row(flow.series === s.id)}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{s.name}</span>
                      <span className="block text-xs text-muted">
                        Tập tiếp theo: {s.next_episode} · giữ nhân vật, bối cảnh
                        {Object.keys(s.voices ?? {}).length ? ", giọng từng nhân vật" : ""}
                        {s.look ? ", phong cách hình" : ""} của chuỗi
                      </span>
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </div>
    </Drawer>
  );
}
