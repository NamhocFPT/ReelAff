/** Biểu tượng ReelAff: đầu Vẹt trong ô bo góc + nút play (file gốc: public/brand/). */
export function BrandMark({ size = 40, className = "" }: { size?: number; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- SVG tĩnh nhỏ, không cần tối ưu ảnh
    <img src="/brand/reelaff-mark.svg" alt="" width={size} height={size} className={`shrink-0 rounded-[26%] shadow-md shadow-primary/25 ${className}`} />
  );
}
