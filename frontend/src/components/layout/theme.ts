"use client";

import { useSyncExternalStore } from "react";

import { THEME_INIT, THEME_KEY } from "./theme-constants";

/** Giao diện tối (mặc định) / sáng — nhớ trong localStorage, đặt `data-theme` trên <html>. */
export type Theme = "dark" | "light";
export { THEME_INIT, THEME_KEY };

const listeners = new Set<() => void>();

function read(): Theme {
  try {
    return window.localStorage.getItem(THEME_KEY) === "light" ? "light" : "dark";
  } catch {
    return "dark";
  }
}

function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}

export function applyTheme(t: Theme) {
  if (t === "light") document.documentElement.dataset.theme = "light";
  else delete document.documentElement.dataset.theme;
}

export function setTheme(t: Theme) {
  try {
    window.localStorage.setItem(THEME_KEY, t);
  } catch {
    /* localStorage bị chặn: chỉ đổi trong phiên này */
  }
  applyTheme(t);
  listeners.forEach((l) => l());
}

export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, read, () => "dark");
}
