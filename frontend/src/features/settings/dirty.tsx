"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";

type Ctx = { dirty: Record<string, boolean>; set: (key: string, v: boolean) => void };
const DirtyContext = createContext<Ctx>({ dirty: {}, set: () => undefined });

/** Ghi nhớ phần nào đang có thay đổi chưa lưu; chặn rời trang khi còn thay đổi. */
export function DirtyProvider({ children }: { children: ReactNode }) {
  const [dirty, setDirty] = useState<Record<string, boolean>>({});
  const set = useCallback((key: string, v: boolean) => setDirty((d) => (!!d[key] === v ? d : { ...d, [key]: v })), []);
  const any = Object.values(dirty).some(Boolean);

  useEffect(() => {
    if (!any) return;
    const onUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    // Link trong app (Next không có sự kiện chặn điều hướng): hỏi trước khi rời trang Cài đặt
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || e.defaultPrevented) return;
      const url = new URL(a.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname === window.location.pathname) return;
      if (!window.confirm("Bạn có thay đổi chưa lưu. Rời trang và bỏ các thay đổi này?")) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [any]);

  const value = useMemo(() => ({ dirty, set }), [dirty, set]);
  return <DirtyContext.Provider value={value}>{children}</DirtyContext.Provider>;
}

export const useDirtyMap = () => useContext(DirtyContext).dirty;

/** Phần cài đặt báo mình có thay đổi chưa lưu. */
export function useDirty(key: string, isDirty: boolean) {
  const { set } = useContext(DirtyContext);
  useEffect(() => {
    set(key, isDirty);
    return () => set(key, false);
  }, [key, isDirty, set]);
}

export function UnsavedBadge({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber/15 px-2.5 py-0.5 text-xs font-semibold text-amber" role="status">
      <span className="size-1.5 rounded-full bg-amber" aria-hidden /> Chưa lưu
    </span>
  );
}
