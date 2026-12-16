"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  CalendarClock,
  ClipboardCheck,
  Clapperboard,
  LayoutDashboard,
  Lightbulb,
  Settings,
  ShoppingBag,
} from "lucide-react";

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

export function Sidebar() {
  const pathname = usePathname();
  return (
    <aside className="fixed inset-y-0 left-0 flex w-[260px] flex-col border-r border-border bg-surface px-5 py-8">
      <div className="mb-10 flex items-center gap-3 px-3">
        <div className="flex size-10 items-center justify-center rounded-lg bg-primary text-lg font-bold text-white">
          R
        </div>
        <span className="text-xl font-semibold">ReelAff</span>
      </div>
      <nav className="flex flex-col gap-1">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = href === "/" ? pathname === "/" : pathname?.startsWith(href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`flex items-center gap-3 rounded-xl px-4 py-3 text-sm transition-colors ${
                active ? "bg-primary text-white shadow-card" : "text-muted hover:bg-primary-soft"
              }`}
            >
              <Icon size={20} />
              {label}
            </Link>
          );
        })}
      </nav>
    </aside>
  );
}
