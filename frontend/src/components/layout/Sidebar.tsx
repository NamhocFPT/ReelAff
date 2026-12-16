"use client";

import {
  BarChart3,
  CalendarClock,
  Clapperboard,
  ClipboardCheck,
  LayoutDashboard,
  Lightbulb,
  Settings,
  ShoppingBag,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

export const NAV_ITEMS = [
  { href: "/", label: "Tổng quan", icon: LayoutDashboard },
  { href: "/products", label: "Sản phẩm", icon: ShoppingBag },
  { href: "/ideas", label: "Ý tưởng", icon: Lightbulb },
  { href: "/videos", label: "Video", icon: Clapperboard },
  { href: "/review", label: "Hàng chờ duyệt", icon: ClipboardCheck },
  { href: "/schedule", label: "Lịch đăng", icon: CalendarClock },
  { href: "/reports", label: "Báo cáo", icon: BarChart3 },
  { href: "/settings", label: "Cài đặt", icon: Settings },
] as const;

export function isActive(href: string, pathname: string | null): boolean {
  if (!pathname) return false;
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}

export function pageTitle(pathname: string | null): string {
  return NAV_ITEMS.find((i) => isActive(i.href, pathname))?.label ?? "ReelAff";
}

/** Sidebar hẹp chỉ có icon (theo Figma); tên mục nằm ở aria-label + tooltip. */
export function Sidebar() {
  const pathname = usePathname();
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
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
