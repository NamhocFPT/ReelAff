"use client";

import { CheckCircle2, CircleAlert, CircleDashed, Loader2, PlugZap, TriangleAlert } from "lucide-react";
import Link from "next/link";

import type { Provider } from "@/lib/types";

import { useConnections, type Health } from "./ConnectionsProvider";

export const PROVIDER_NAME: Record<Provider, string> = {
  shopee: "Shopee Affiliate",
  facebook: "Fanpage Facebook",
  pexels: "Pexels",
  pixabay: "Pixabay",
  anthropic: "Claude (Anthropic)",
  gemini: "Gemini (Google AI Studio)",
  youtube: "YouTube Data API",
};

const BADGE: Record<Health, { label: string; cls: string; Icon: typeof CheckCircle2; spin?: boolean }> = {
  missing: { label: "Chưa kết nối", cls: "bg-surface-2 text-muted", Icon: CircleDashed },
  unchecked: { label: "Chưa kiểm tra", cls: "bg-amber/15 text-amber", Icon: PlugZap },
  checking: { label: "Đang kiểm tra…", cls: "bg-violet/15 text-violet", Icon: Loader2, spin: true },
  ok: { label: "Đã kết nối", cls: "bg-green/15 text-green", Icon: CheckCircle2 },
  warning: { label: "Cần chú ý", cls: "bg-amber/15 text-amber", Icon: TriangleAlert },
  error: { label: "Lỗi kết nối", cls: "bg-danger/15 text-danger", Icon: CircleAlert },
};

/** Nhãn trạng thái kết nối dạng viên thuốc, màu theo tình trạng. */
export function HealthBadge({ health }: { health: Health }) {
  const { label, cls, Icon, spin } = BADGE[health];
  return (
    <span
      data-testid="health-badge"
      data-health={health}
      className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold transition-colors ${cls}`}
    >
      <Icon size={14} className={spin ? "animate-spin" : ""} aria-hidden />
      {label}
    </span>
  );
}

const PROBLEM: Partial<Record<Health, string>> = {
  missing: "chưa kết nối",
  error: "đang lỗi kết nối",
  warning: "cần kiểm tra lại quyền",
};

/** Banner nhắc khi kết nối cần cho trang này đang thiếu hoặc lỗi. Ẩn khi mọi thứ ổn. */
export function ConnectionBanner({
  providers,
  include = ["missing", "error", "warning"],
}: {
  providers: Provider[];
  include?: Health[];
}) {
  const { items, health } = useConnections();
  if (!items) return null;
  const problems = providers.filter((p) => PROBLEM[health(p)] && include.includes(health(p)));
  if (!problems.length) return null;
  const severe = problems.some((p) => health(p) !== "warning");
  return (
    <div
      role="status"
      className={`animate-fade-up mb-6 flex flex-wrap items-center justify-between gap-4 rounded-[24px] border p-5 ${
        severe ? "border-danger/30 bg-danger/5" : "border-amber/30 bg-amber/5"
      }`}
    >
      <ul className="space-y-1 text-sm">
        {problems.map((p) => (
          <li key={p} className="flex items-center gap-2">
            <HealthBadge health={health(p)} />
            <span>
              <b>{PROVIDER_NAME[p]}</b> {PROBLEM[health(p)]}
            </span>
          </li>
        ))}
      </ul>
      <Link
        href="/settings?tab=connections"
        className="rounded-full bg-primary px-5 py-2 text-sm font-semibold text-on-accent transition hover:brightness-95"
      >
        Mở Cài đặt
      </Link>
    </div>
  );
}
