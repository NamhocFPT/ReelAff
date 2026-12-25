"use client";

import { useCallback, useEffect, useRef, useSyncExternalStore } from "react";

import { activeFor, fetchTask, snapshotVersion, subscribe, takeUndelivered, withOwner } from "./tasks";

/**
 * Nối một trang với tác vụ nền theo `key`.
 * - `run(() => api.x(...))`: bắt đầu tác vụ; trang còn mở thì nhận kết quả qua `await` như cũ.
 * - Rời trang lúc đang chạy rồi quay lại: `running` = true; khi xong, `onResult` được gọi (một lần).
 */
export function useBgTask<T>(key: string, onResult: (r: T) => void, onError?: (message: string) => void) {
  const alive = useRef(false);
  const cbs = useRef({ onResult, onError });
  useEffect(() => {
    cbs.current = { onResult, onError };
  });
  const version = useSyncExternalStore(subscribe, snapshotVersion, snapshotVersion);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  useEffect(() => {
    if (!key) return;
    const e = takeUndelivered(key);
    if (!e) return;
    if (e.status === "done") {
      if (e.result !== undefined) cbs.current.onResult(e.result as T);
      else void fetchTask(e.id).then((f) => cbs.current.onResult(f.result as T)).catch(() => {});
    } else if (e.error) cbs.current.onError?.(e.error);
  }, [key, version]);

  const run = useCallback(<R>(fn: () => Promise<R>) => withOwner({ key, alive: () => alive.current }, fn), [key]);
  return { run, running: !!(key && activeFor(key)) };
}
