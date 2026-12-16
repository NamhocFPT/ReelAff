"use client";

import { useEffect, useState, useSyncExternalStore } from "react";

const QUERY = "(prefers-reduced-motion: reduce)";
const hasMatchMedia = () => typeof window !== "undefined" && typeof window.matchMedia === "function";

function subscribe(cb: () => void) {
  if (!hasMatchMedia()) return () => {};
  const mq = window.matchMedia(QUERY);
  mq.addEventListener?.("change", cb);
  return () => mq.removeEventListener?.("change", cb);
}

// Server luôn trả `true` (hiện số cuối) và React dùng đúng giá trị này khi hydrate,
// nên HTML từ server và lần render đầu trên trình duyệt luôn khớp nhau.
const getSnapshot = () => !hasMatchMedia() || window.matchMedia(QUERY).matches;
const getServerSnapshot = () => true;

/** Số chạy từ 0 tới `value` (~0.8s). Hiện ngay giá trị cuối khi người dùng bật giảm chuyển động. */
export function CountUp({ value, format }: { value: number; format: (n: number) => string }) {
  const reduce = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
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
