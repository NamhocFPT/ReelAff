"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { ApiError } from "./api";

export interface Resource<T> {
  data: T | undefined;
  error: ApiError | undefined;
  loading: boolean;
  reload: () => Promise<void>;
  setData: (fn: (prev: T | undefined) => T | undefined) => void;
}

interface State<T> {
  key: string | null; // khoá deps của lần tải gần nhất đã xong
  data?: T;
  error?: ApiError;
  reloading: boolean;
}

const toError = (e: unknown) => (e instanceof ApiError ? e : new ApiError(String(e), 0));

/**
 * Tải dữ liệu phía client, có loading/error và hàm tải lại.
 * `loading` tự bật khi `deps` đổi (ví dụ đổi từ khoá tìm kiếm) cho tới khi có kết quả mới.
 */
export function useApi<T>(fetcher: () => Promise<T>, deps: unknown[] = []): Resource<T> {
  const key = JSON.stringify(deps);
  const [state, setState] = useState<State<T>>({ key: null, reloading: false });
  const fetcherRef = useRef(fetcher);
  useLayoutEffect(() => {
    fetcherRef.current = fetcher;
  });

  useEffect(() => {
    let cancelled = false;
    fetcherRef.current().then(
      (data) => !cancelled && setState({ key, data, error: undefined, reloading: false }),
      (e) => !cancelled && setState((s) => ({ ...s, key, error: toError(e), reloading: false })),
    );
    return () => {
      cancelled = true;
    };
  }, [key]);

  const reload = useCallback(async () => {
    setState((s) => ({ ...s, reloading: true }));
    try {
      const data = await fetcherRef.current();
      setState((s) => ({ ...s, data, error: undefined, reloading: false }));
    } catch (e) {
      setState((s) => ({ ...s, error: toError(e), reloading: false }));
    }
  }, []);

  const setData = useCallback(
    (fn: (prev: T | undefined) => T | undefined) => setState((s) => ({ ...s, data: fn(s.data) })),
    [],
  );

  return {
    data: state.data,
    error: state.error,
    loading: state.key !== key || state.reloading,
    reload,
    setData,
  };
}
