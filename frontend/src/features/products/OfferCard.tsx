import { Check, Plus, Star } from "lucide-react";
import Image from "next/image";

import { formatNumber, formatPercent, formatVnd } from "@/lib/format";
import type { Offer } from "@/lib/types";

/** Thẻ sản phẩm Shopee: ảnh lazy-load, giá, hoa hồng (tiền + %), đã bán, sao. */
export function OfferCard({
  offer,
  busy,
  onSave,
}: {
  offer: Offer;
  busy: boolean;
  onSave: (o: Offer) => void;
}) {
  return (
    <article className="lift flex flex-col overflow-hidden rounded-[20px] bg-surface-2">
      <div className="relative aspect-square bg-surface">
        {offer.image_url && (
          <Image
            src={offer.image_url}
            alt={offer.name}
            fill
            sizes="(min-width: 1280px) 20vw, (min-width: 768px) 33vw, 50vw"
            className="object-cover"
            loading="lazy"
          />
        )}
        {offer.discount_rate > 0 && (
          <span className="absolute left-3 top-3 rounded-full bg-danger px-2 py-0.5 text-xs font-semibold text-white">
            -{offer.discount_rate}%
          </span>
        )}
        <span className="absolute right-3 top-3 rounded-full bg-primary px-2 py-0.5 text-xs font-bold text-on-accent">
          HH {formatPercent(offer.commission_rate)}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <h3 className="line-clamp-2 text-sm font-medium" title={offer.name}>
          {offer.name}
        </h3>
        <p className="text-xs text-muted">{offer.shop_name}</p>
        <div className="mt-auto flex items-end justify-between">
          <div>
            <p className="font-semibold">{formatVnd(offer.price)}</p>
            <p className="text-xs text-mint">≈ {formatVnd(offer.commission)} / đơn</p>
          </div>
          <div className="text-right text-xs text-muted">
            <p className="flex items-center justify-end gap-1">
              <Star size={12} className="fill-primary text-primary" /> {offer.rating.toFixed(1)}
            </p>
            <p>Đã bán {formatNumber(offer.sales)}</p>
          </div>
        </div>
        <button
          type="button"
          disabled={offer.saved || busy}
          onClick={() => onSave(offer)}
          className={`mt-2 inline-flex items-center justify-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition ${
            offer.saved ? "bg-surface text-mint" : "bg-primary text-on-accent hover:brightness-95 disabled:opacity-60"
          }`}
        >
          {offer.saved ? <Check size={16} /> : <Plus size={16} />}
          {offer.saved ? "Đã lưu" : busy ? "Đang lưu..." : "Lưu sản phẩm"}
        </button>
      </div>
    </article>
  );
}
