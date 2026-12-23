"use client";

import { useEffect, useState } from "react";

import { Parrot } from "@video/mascot/Parrot";
import type { Pose } from "@video/mascot/pose";

/** Vẹt cử động thật (cùng component Remotion dùng khi dựng video). */
export function MascotPreview({
  color,
  accent,
  pose = "wave",
  size = 140,
  animate = true,
}: {
  color: string;
  accent: string;
  pose?: Pose;
  size?: number;
  animate?: boolean;
}) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!animate) return;
    const reduce = typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      setT((now - start) / 1000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animate]);
  // Mỏ mấp máy như đang nói để thấy rõ cử động
  const words = [{ text: "xin chào", start: Math.floor(t), end: Math.floor(t) + 0.7 }];
  return <Parrot t={t} pose={pose} size={size} color={color} accent={accent} words={words} />;
}
