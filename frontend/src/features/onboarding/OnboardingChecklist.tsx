"use client";

import { Check, ChevronRight, Rocket, X } from "lucide-react";
import Link from "next/link";
import { useSyncExternalStore } from "react";

import { api } from "@/lib/api";
import type { Onboarding } from "@/lib/types";
import { useApi } from "@/lib/useApi";

export const ONBOARDING_KEY = "reelaff.onboarding.dismissed";
const listeners = new Set<() => void>();
const read = () => {
  try {
    return window.localStorage.getItem(ONBOARDING_KEY) === "1";
  } catch {
    return false;
  }
};
export function setOnboardingDismissed(v: boolean) {
  try {
    if (v) window.localStorage.setItem(ONBOARDING_KEY, "1");
    else window.localStorage.removeItem(ONBOARDING_KEY);
  } catch {
    /* trình duyệt chặn lưu: chỉ ẩn trong phiên này */
  }
  listeners.forEach((l) => l());
}
const subscribe = (l: () => void) => (listeners.add(l), () => void listeners.delete(l));

/** Việc cần làm khi mới dùng: tài khoản → hồ sơ kênh → Fanpage → ... → video đầu tiên. Ẩn được, nhớ lựa chọn. */
export function OnboardingChecklist({ load = api.onboarding }: { load?: () => Promise<Onboarding> }) {
  const dismissed = useSyncExternalStore(subscribe, read, () => true);
  const { data } = useApi(load);
  if (dismissed || !data) return null;
  const all = data.items.length;
  const done = data.items.filter((i) => i.done).length;
  const pct = Math.round((done / all) * 100);
  const next = data.items.find((i) => !i.done && !i.optional) ?? data.items.find((i) => !i.done);
  return (
    <section aria-labelledby="onboarding-h" className="animate-fade-up rounded-[24px] border border-primary/30 bg-surface p-5">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-primary/15 text-primary">
          <Rocket size={20} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 id="onboarding-h" className="font-semibold">
            Bắt đầu với ReelAff
          </h2>
          <p className="text-sm text-muted">
            {data.complete ? "Đã xong các bước bắt buộc. Các bước tuỳ chọn giúp tự động hơn." : `Còn ${data.total_required - data.done_required} bước bắt buộc để tự đăng Reels.`}{" "}
            <Link href="/guide" className="text-primary hover:underline">
              Xem hướng dẫn chi tiết
            </Link>
          </p>
        </div>
        <button type="button" onClick={() => setOnboardingDismissed(true)} aria-label="Ẩn danh sách bắt đầu" className="rounded-full p-1.5 text-muted hover:bg-surface-2 hover:text-text">
          <X size={18} />
        </button>
      </div>
      <div className="my-4 h-2 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label="Tiến độ bắt đầu" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
        <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${pct}%` }} />
      </div>
      <ol className="grid gap-2 sm:grid-cols-2">
        {data.items.map((i) => (
          <li key={i.key}>
            <Link
              href={i.href}
              title={i.hint}
              className={`flex items-center gap-3 rounded-2xl px-3 py-2 text-sm transition hover:bg-surface-2 ${i.key === next?.key ? "bg-surface-2" : ""}`}
            >
              <span className={`flex size-6 shrink-0 items-center justify-center rounded-full ${i.done ? "bg-green text-on-accent" : "border border-muted/50"}`}>
                {i.done && <Check size={14} strokeWidth={3} aria-hidden />}
              </span>
              <span className={`min-w-0 flex-1 ${i.done ? "text-muted line-through" : ""}`}>
                {i.label}
                {i.optional && <span className="ml-1.5 text-xs text-muted no-underline">(tuỳ chọn)</span>}
                <span className="sr-only">{i.done ? " — đã xong" : " — chưa xong"}</span>
              </span>
              {!i.done && <ChevronRight size={15} className="text-muted" aria-hidden />}
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
