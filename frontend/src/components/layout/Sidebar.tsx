"use client";

import {
  BarChart3,
  CalendarClock,
  Clapperboard,
  ClipboardCheck,
  LayoutDashboard,
  LayoutTemplate,
  Lightbulb,
  Settings,
  ShoppingBag,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { useConnections, type Health } from "@/features/connections/ConnectionsProvider";

const DOT: Partial<Record<Health, string>> = {
  missing: "bg-muted",
  unchecked: "bg-amber",
  warning: "bg-amber",
  error: "bg-danger",
};
const WORST: Health[] = ["error", "missing", "warning", "unchecked"];

export const NAV_ITEMS = [
  { href: "/", label: "Tổng quan", icon: LayoutDashboard },
  { href: "/products", label: "Sản phẩm", icon: ShoppingBag },
  { href: "/ideas", label: "Ý tưởng", icon: Lightbulb },
  { href: "/videos/free", label: "Video tự do", icon: Sparkles },
  { href: "/videos", label: "Video", icon: Clapperboard },
  { href: "/library", label: "Thư viện cảnh", icon: LayoutTemplate },
  { href: "/review", label: "Hàng chờ duyệt", icon: ClipboardCheck },
  { href: "/schedule", label: "Lịch đăng", icon: CalendarClock },
  { href: "/reports", label: "Báo cáo", icon: BarChart3 },
  { href: "/settings", label: "Cài đặt", icon: Settings },
] as const;

export function isActive(href: string, pathname: string | null): boolean {
  if (!pathname) return false;
  if (href === "/") return pathname === "/";
  // "/videos" không sáng khi đang ở "/videos/free" (có mục riêng)
  const more = NAV_ITEMS.some((i) => i.href !== href && i.href.startsWith(href) && pathname.startsWith(i.href));
  return pathname.startsWith(href) && !more;
}

export function pageTitle(pathname: string | null): string {
  return NAV_ITEMS.find((i) => isActive(i.href, pathname))?.label ?? "ReelAff";
}

/** Sidebar hẹp chỉ có icon (theo Figma); tên mục nằm ở aria-label + tooltip. */
export function Sidebar() {
  const pathname = usePathname();
  const { items, health } = useConnections();
  // Chấm nhỏ trên icon Cài đặt khi có kết nối thiếu / lỗi (ưu tiên tình trạng nặng nhất).
  const states = items ? (["shopee", "facebook"] as const).map(health) : [];
  const worst = WORST.find((h) => states.includes(h));
  return (
    <aside className="fixed inset-y-0 left-0 z-10 flex w-[100px] flex-col items-center bg-background py-8">
      <Link
        href="/"
        aria-label="ReelAff"
        className="mb-12 flex size-12 items-center justify-center rounded-2xl bg-primary text-xl font-bold text-on-accent"
      >
        R
      </Link>
      <nav className="flex flex-col items-center gap-3">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = isActive(href, pathname);
          return (
            <Link
              key={href}
              href={href}
              aria-label={label}
              title={label}
              aria-current={active ? "page" : undefined}
              className={`group relative flex size-14 items-center justify-center rounded-2xl transition-all duration-300 ${
                active ? "bg-surface text-primary" : "text-muted hover:bg-surface hover:text-text"
              }`}
            >
              <span
                aria-hidden
                className={`absolute -left-[22px] h-7 w-1 rounded-r-full bg-primary transition-all duration-300 ${
                  active ? "opacity-100" : "scale-y-0 opacity-0"
                }`}
              />
              <Icon size={22} className="transition-transform duration-200 group-hover:scale-110" />
              {href === "/settings" && worst && (
                <span
                  data-testid="connection-dot"
                  data-health={worst}
                  aria-label="Kết nối cần chú ý"
                  className={`absolute right-3 top-3 size-2.5 rounded-full ring-2 ring-background ${DOT[worst]} ${
                    worst === "error" ? "animate-pulse" : ""
                  }`}
                />
              )}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
