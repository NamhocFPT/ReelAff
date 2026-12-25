import type { ReactNode } from "react";

/** Nút trong thẻ: cao bằng nhau, chữ không bao giờ xuống dòng. */
export const cardBtn =
  "inline-flex h-9 min-w-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-surface-2 px-3 text-xs font-semibold transition hover:brightness-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70 disabled:opacity-50";
export const cardBtnPrimary =
  "inline-flex h-9 min-w-0 cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-full bg-primary/15 px-3 text-xs font-semibold text-primary transition hover:bg-primary hover:text-on-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70";
export const cardIconBtn =
  "inline-flex h-8 cursor-pointer items-center justify-center rounded-full border border-border bg-surface-2 transition hover:brightness-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70 disabled:opacity-50";

/** Lưới thẻ chung: cột tự co theo bề rộng, thẻ cao bằng nhau trong một hàng. */
export function CardGrid({ label, min = 260, children }: { label: string; min?: number; children: ReactNode }) {
  return (
    <ul className="grid items-stretch gap-4" style={{ gridTemplateColumns: `repeat(auto-fill, minmax(min(${min}px, 100%), 1fr))` }} aria-label={label}>
      {children}
    </ul>
  );
}

/**
 * Chân thẻ dạng lưới 2 hàng: hàng 1 là tối đa 2 nút chính chia đều, hàng 2 là các nút biểu tượng
 * chia đều một hàng. Luôn nằm sát đáy thẻ.
 */
export function CardActions({ primary, icons }: { primary: ReactNode; icons?: ReactNode }) {
  return (
    <div className="mt-auto grid gap-2 border-t border-border pt-3">
      <div className="grid grid-cols-2 gap-2 [&>*:only-child]:col-span-2">{primary}</div>
      {icons && <div className="grid auto-cols-fr grid-flow-col gap-1.5">{icons}</div>}
    </div>
  );
}
