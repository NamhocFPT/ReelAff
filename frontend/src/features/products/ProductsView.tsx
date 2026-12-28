"use client";

import { Flame, PackageSearch, Search } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";

import { Button, Card } from "@/components/ui/Card";
import { EmptyState, Notice, Skeleton } from "@/components/ui/Feedback";
import { LoadError } from "@/components/ui/PageState";
import { ConnectionBanner } from "@/features/connections/ConnectionStatus";
import { api, ApiError } from "@/lib/api";
import type { Offer, OfferSort } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { OfferCard } from "./OfferCard";
import { SavedProducts } from "./SavedProducts";

const SORTS: { value: OfferSort; label: string }[] = [
  { value: "commission", label: "Hoa hồng cao" },
  { value: "sales", label: "Bán chạy" },
  { value: "relevance", label: "Liên quan" },
  { value: "price_asc", label: "Giá tăng dần" },
  { value: "price_desc", label: "Giá giảm dần" },
];

export function ProductsView() {
  const params = useSearchParams();
  const initialQ = params.get("q") ?? "";
  const initialSort = params.get("sort");
  const [query, setQuery] = useState({
    keyword: initialQ,
    sort: (["relevance", "sales", "commission", "price_asc", "price_desc"].includes(initialSort ?? "") ? initialSort : "commission") as OfferSort,
    top: params.get("top") === "1",
    page: 1,
  });
  const [savingId, setSavingId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const offers = useApi(() => api.searchOffers(query), [query]);
  const saved = useApi(api.products);
  const voices = useApi(api.voices);

  function onSearch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setQuery({
      keyword: String(f.get("keyword") ?? "").trim(),
      sort: String(f.get("sort")) as OfferSort,
      top: f.get("top") === "on",
      page: 1,
    });
  }

  async function save(o: Offer) {
    setSavingId(o.item_id);
    setSaveError(null);
    try {
      const p = await api.saveProduct(o);
      offers.setData((prev) =>
        prev && { ...prev, items: prev.items.map((x) => (x.item_id === o.item_id ? { ...x, saved: true } : x)) },
      );
      saved.setData((prev) => [p, ...(prev ?? []).filter((x) => x.id !== p.id)]);
    } catch (e) {
      setSaveError((e as ApiError).message);
    } finally {
      setSavingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <ConnectionBanner providers={["shopee"]} />
      <Card title="Tìm sản phẩm Shopee" subtitle="Dữ liệu trực tiếp từ Shopee Affiliate Open API (productOfferV2)">
        <form onSubmit={onSearch} className="mb-6 flex flex-wrap items-center gap-3" key={initialQ}>
          <label className="flex min-w-64 flex-1 items-center gap-3 rounded-full bg-surface-2 px-5 py-3 text-sm text-muted focus-within:ring-1 focus-within:ring-primary/60">
            <Search size={18} />
            <input
              name="keyword"
              defaultValue={initialQ}
              aria-label="Từ khoá"
              placeholder="Từ khoá, ví dụ: bình giữ nhiệt"
              className="w-full bg-transparent text-text outline-none placeholder:text-muted"
            />
          </label>
          <select
            name="sort"
            aria-label="Sắp xếp"
            defaultValue={query.sort}
            className="rounded-full bg-surface-2 px-4 py-3 text-sm outline-none"
          >
            {SORTS.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
          <label className="flex cursor-pointer items-center gap-2 rounded-full bg-surface-2 px-4 py-3 text-sm">
            <input type="checkbox" name="top" defaultChecked={query.top} className="accent-[var(--c-primary)]" />
            <Flame size={16} className="text-amber" /> Top bán chạy
          </label>
          <button
            type="submit"
            className="rounded-full bg-primary px-6 py-3 text-sm font-semibold text-on-accent transition hover:brightness-95"
          >
            Tìm
          </button>
        </form>

        {saveError && (
          <div className="mb-4">
            <Notice kind="error">{saveError}</Notice>
          </div>
        )}

        {offers.error ? (
          <LoadError error={offers.error} onRetry={offers.reload} />
        ) : offers.loading || !offers.data ? (
          <div role="status" aria-label="Đang tải sản phẩm" className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
            {Array.from({ length: 10 }, (_, i) => (
              <Skeleton key={i} className="aspect-[3/4] rounded-[20px]" />
            ))}
          </div>
        ) : offers.data.items.length === 0 ? (
          <EmptyState icon={PackageSearch} title="Không tìm thấy sản phẩm" description="Thử từ khoá khác hoặc bỏ lọc." />
        ) : (
          <>
            <div className="stagger grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
              {offers.data.items.map((o, i) => (
                <div key={o.item_id} style={{ "--i": i } as React.CSSProperties}>
                  <OfferCard offer={o} busy={savingId === o.item_id} onSave={save} />
                </div>
              ))}
            </div>
            <div className="mt-6 flex items-center justify-center gap-3 text-sm">
              <Button disabled={query.page <= 1} onClick={() => setQuery((q) => ({ ...q, page: q.page - 1 }))}>
                Trang trước
              </Button>
              <span className="text-muted">Trang {offers.data.page}</span>
              <Button disabled={!offers.data.has_next} onClick={() => setQuery((q) => ({ ...q, page: q.page + 1 }))}>
                Trang sau
              </Button>
            </div>
          </>
        )}
      </Card>

      <SavedProducts resource={saved} voices={voices.data ?? []} />
    </div>
  );
}
