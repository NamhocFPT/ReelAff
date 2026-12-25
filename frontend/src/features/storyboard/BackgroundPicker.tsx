"use client";

import { Loader2, Search, X } from "lucide-react";
import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { Notice } from "@/components/ui/Feedback";
import { api } from "@/lib/api";
import type { StockItem, StockProvider } from "@/lib/types";

const NAME: Record<StockProvider, string> = { pexels: "Pexels", pixabay: "Pixabay" };

/** Tìm cảnh nền trên Pexels / Pixabay theo từ khoá gợi ý từ mô tả cảnh rồi chọn một mục. */
export function BackgroundPicker({
  sceneId,
  onPick,
  onClose,
}: {
  sceneId: number;
  onPick: (item: StockItem, query: string) => Promise<void>;
  onClose: () => void;
}) {
  const [providers, setProviders] = useState<StockProvider[] | null>(null);
  const [provider, setProvider] = useState<StockProvider>("pexels");
  const [kind, setKind] = useState<"video" | "image">("video");
  const [suggest, setSuggest] = useState<string[]>([]);
  const [query, setQuery] = useState("");
  const [items, setItems] = useState<StockItem[] | null>(null);
  const [busy, setBusy] = useState<"search" | string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (async () => {
      try {
        const [ps, kw] = await Promise.all([api.stockProviders(), api.stockKeywords(sceneId)]);
        if (!alive) return;
        const connected = ps.filter((p) => p.connected).map((p) => p.provider);
        setProviders(connected);
        setSuggest(kw.keywords);
        if (connected.length) {
          setProvider(connected[0]);
          setQuery(kw.keywords[0] ?? "");
          if (kw.keywords[0]) void search(connected[0], kw.keywords[0], "video");
        }
      } catch (e) {
        if (alive) setError((e as Error).message);
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sceneId]);

  async function search(p = provider, q = query, k = kind) {
    if (q.trim().length < 2) return setError("Nhập ít nhất 2 ký tự để tìm");
    setBusy("search");
    setError(null);
    try {
      setItems((await api.stockSearch(p, q.trim(), k)).items);
    } catch (e) {
      setError((e as Error).message);
      setItems(null);
    } finally {
      setBusy(null);
    }
  }

  async function pick(item: StockItem) {
    setBusy(item.id);
    setError(null);
    try {
      await onPick(item, query.trim());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <section aria-label="Chọn cảnh nền" className="animate-fade-up space-y-3 rounded-2xl border border-border bg-surface p-3">
      <header className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">Chọn cảnh nền</h3>
        <button type="button" aria-label="Đóng chọn cảnh nền" onClick={onClose} className="grid size-7 place-items-center rounded-full hover:bg-surface-2">
          <X size={15} />
        </button>
      </header>
      {providers === null && !error && <p className="text-sm text-muted">Đang tải…</p>}
      {providers?.length === 0 && (
        <p role="status" className="rounded-xl bg-amber/10 px-3 py-2 text-sm">
          Chưa có API key Pexels hoặc Pixabay (miễn phí).{" "}
          <Link href="/settings?tab=video#pexels" className="font-semibold underline">
            Vào Cài đặt → Video
          </Link>{" "}
          để nhập.
        </p>
      )}
      {error && <Notice kind="error">{error}</Notice>}
      {!!providers?.length && (
        <>
          <form
            className="flex flex-wrap items-center gap-2"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              void search();
            }}
          >
            {providers.length > 1 && (
              <select aria-label="Kho" value={provider} onChange={(e) => setProvider(e.target.value as StockProvider)} className="rounded-xl bg-surface-2 px-2 py-1.5 text-sm">
                {providers.map((p) => (
                  <option key={p} value={p}>
                    {NAME[p]}
                  </option>
                ))}
              </select>
            )}
            <select aria-label="Loại" value={kind} onChange={(e) => setKind(e.target.value as "video" | "image")} className="rounded-xl bg-surface-2 px-2 py-1.5 text-sm">
              <option value="video">Video</option>
              <option value="image">Ảnh</option>
            </select>
            <input
              aria-label="Từ khoá (tiếng Anh)"
              value={query}
              maxLength={80}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="vd. ice cubes"
              className="min-w-0 flex-1 rounded-xl bg-surface-2 px-3 py-1.5 text-sm outline-none focus:ring-1 focus:ring-primary/60"
            />
            <button type="submit" disabled={busy === "search"} className="inline-flex items-center gap-1.5 rounded-full bg-primary px-3 py-1.5 text-sm font-medium text-on-accent disabled:opacity-50">
              {busy === "search" ? <Loader2 size={14} className="animate-spin" /> : <Search size={14} />} Tìm
            </button>
          </form>
          {suggest.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="text-muted">Gợi ý:</span>
              {suggest.map((k) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setQuery(k);
                    void search(provider, k);
                  }}
                  className="rounded-full bg-surface-2 px-2.5 py-1 hover:brightness-125"
                >
                  {k}
                </button>
              ))}
            </div>
          )}
          {items && items.length === 0 && <p className="text-sm text-muted">Không có kết quả. Thử từ khoá khác (tiếng Anh tìm tốt hơn).</p>}
          {items && items.length > 0 && (
            <ul className="grid max-h-80 grid-cols-3 gap-2 overflow-y-auto sm:grid-cols-4" aria-label="Kết quả cảnh nền">
              {items.map((it) => (
                <li key={`${it.provider}-${it.id}`}>
                  <button
                    type="button"
                    disabled={busy !== null}
                    onClick={() => void pick(it)}
                    aria-label={`Chọn ${it.kind === "video" ? "video" : "ảnh"} của ${it.author || NAME[it.provider]}`}
                    className="group relative block aspect-[9/16] w-full overflow-hidden rounded-xl bg-surface-2 disabled:opacity-60"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={it.thumb} alt="" loading="lazy" className="h-full w-full object-cover transition group-hover:scale-105" />
                    {it.duration ? <span className="absolute right-1 top-1 rounded bg-black/60 px-1 text-[10px] text-white">{Math.round(it.duration)}s</span> : null}
                    {!it.portrait && <span className="absolute left-1 top-1 rounded bg-black/60 px-1 text-[10px] text-white">ngang</span>}
                    {it.kind === "video" && Math.min(it.width, it.height) > 0 ? (
                      <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[10px] text-white">{Math.min(it.width, it.height)}p</span>
                    ) : null}
                    <span className="absolute inset-x-0 bottom-0 truncate bg-black/55 px-1 py-0.5 text-[10px] text-white">{it.author || NAME[it.provider]}</span>
                    {busy === it.id && (
                      <span className="absolute inset-0 grid place-items-center bg-black/50">
                        <Loader2 className="animate-spin text-white" size={20} />
                      </span>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
          <p className="text-xs text-muted">
            Nội dung miễn phí theo giấy phép của {NAME[provider]}. Tên tác giả tự thêm vào cuối mô tả bài đăng.
          </p>
        </>
      )}
    </section>
  );
}
