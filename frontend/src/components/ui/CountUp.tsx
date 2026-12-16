"use client";

import { useEffect, useState } from "react";

const prefersReducedMotion = () =>
  typeof window === "undefined" ||
  typeof window.matchMedia !== "function" ||
  window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Số chạy từ 0 tới `value` (~0.8s). Hiện ngay giá trị cuối khi người dùng bật giảm chuyển động. */
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const [reduce] = useState(prefersReducedMotion);
  const [shown, setShown] = useState(0);

  useEffect(() => {
    if (reduce || value === 0) return;
    let frame = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / 800);
      setShown(Math.round(value * (1 - Math.pow(1 - t, 3))));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [value, reduce]);

  return <>{format(reduce || value === 0 ? value : shown)}</>;
}
