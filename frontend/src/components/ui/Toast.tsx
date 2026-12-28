"use client";

import { CheckCircle2, CircleAlert, TriangleAlert, X } from "lucide-react";
import Link from "next/link";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

type Kind = "success" | "warning" | "error";
interface Toast {
  id: number;
  kind: Kind;
  title: string;
  body?: string;
  /** Nút đi thẳng tới kết quả / bước tiếp theo */
  action?: { href: string; label: string };
}

const ToastContext = createContext<(t: Omit<Toast, "id">) => void>(() => {});

const ICON = { success: CheckCircle2, warning: TriangleAlert, error: CircleAlert };
const TONE = { success: "border-green/40 text-green", warning: "border-amber/40 text-amber", error: "border-danger/40 text-danger" };

/** Thông báo nổi góc dưới phải, tự ẩn sau 5 giây. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const dismiss = useCallback((id: number) => setItems((xs) => xs.filter((x) => x.id !== id)), []);
  const push = useCallback(
    (t: Omit<Toast, "id">) => {
      const id = Date.now() + Math.random();
      setItems((xs) => [...xs.slice(-2), { ...t, id }]);
      setTimeout(() => dismiss(id), t.action ? 9000 : 5000);
    },
    [dismiss],
  );

  return (
    <ToastContext.Provider value={push}>
      {children}
      <div aria-live="polite" className="fixed bottom-6 right-6 z-50 flex w-80 flex-col gap-3">
        {items.map((t) => {
          const Icon = ICON[t.kind];
          return (
            <div
              key={t.id}
              role={t.kind === "error" ? "alert" : "status"}
              className={`animate-pop flex gap-3 rounded-2xl border bg-surface-2 p-4 shadow-2xl shadow-black/40 ${TONE[t.kind]}`}
            >
              <Icon size={20} className="mt-0.5 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{t.title}</p>
                {t.body && <p className="mt-0.5 text-xs text-muted">{t.body}</p>}
                {t.action && (
                  <Link href={t.action.href} onClick={() => dismiss(t.id)} className="mt-1.5 inline-block text-xs font-semibold text-primary hover:underline">
                    {t.action.label} →
                  </Link>
                )}
              </div>
              <button type="button" aria-label="Đóng thông báo" onClick={() => dismiss(t.id)} className="text-muted hover:text-text">
                <X size={16} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);
