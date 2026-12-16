"use client";

import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";

import { api } from "@/lib/api";
import type { Integration, Provider } from "@/lib/types";

/** Tình trạng một kết nối, dùng chung cho Sidebar, banner và trang Cài đặt. */
export type Health = "missing" | "unchecked" | "checking" | "ok" | "warning" | "error";

export function healthOf(it: Integration | undefined, checking = false): Health {
  if (!it || !it.connected) return "missing";
  if (checking) return "checking";
  return it.last_check?.status ?? "unchecked";
}

interface State {
  items: Integration[] | undefined;
  checking: Partial<Record<Provider, boolean>>;
  update: (it: Integration) => void;
  setChecking: (p: Provider, v: boolean) => void;
  refresh: () => Promise<void>;
  health: (p: Provider) => Health;
}

const Ctx = createContext<State>({
  items: undefined,
  checking: {},
  update: () => {},
  setChecking: () => {},
  refresh: async () => {},
  health: () => "unchecked",
});

export function ConnectionsProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Integration[]>();
  const [checking, setCheckingState] = useState<Partial<Record<Provider, boolean>>>({});

  const refresh = useCallback(async () => {
    try {
      setItems(await api.integrations());
    } catch {
      /* lỗi tải danh sách hiển thị ở trang Cài đặt */
    }
  }, []);

  useEffect(() => {
    api.integrations().then(setItems, () => undefined);
  }, []);

  const update = useCallback(
    (it: Integration) => setItems((xs) => xs?.map((x) => (x.provider === it.provider ? it : x)) ?? [it]),
    [],
  );
  const setChecking = useCallback(
    (p: Provider, v: boolean) => setCheckingState((c) => ({ ...c, [p]: v })),
    [],
  );
  const health = useCallback(
    (p: Provider) =>
      items ? healthOf(items.find((i) => i.provider === p), checking[p]) : ("unchecked" as Health),
    [items, checking],
  );

  return (
    <Ctx.Provider value={{ items, checking, update, setChecking, refresh, health }}>{children}</Ctx.Provider>
  );
}

export const useConnections = () => useContext(Ctx);
