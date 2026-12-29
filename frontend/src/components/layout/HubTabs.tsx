"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { hubOf } from "./Sidebar";

/** Thẻ của mục chính đang mở (vd. Tạo video: Tạo video · Video mẫu · Xu hướng · Nghiên cứu · Ý tưởng). */
export function HubTabs() {
  const pathname = usePathname();
  const hub = hubOf(pathname);
  if (!hub || hub.tabs.length === 0 || !hub.tabs.some((t) => t.href === pathname)) return null;
  return (
    <nav aria-label={`Các phần của ${hub.label}`} className="mb-4 pt-1">
      <ul className="flex w-fit max-w-full flex-wrap gap-1 rounded-3xl border border-border bg-surface p-1">
        {hub.tabs.map((t) => {
          const on = t.href === pathname;
          return (
            <li key={t.href}>
              <Link
                href={t.href}
                aria-current={on ? "page" : undefined}
                className={`inline-flex h-9 items-center whitespace-nowrap rounded-full px-3 text-sm sm:px-4 transition ${on ? "bg-primary font-semibold text-on-accent" : "text-muted hover:bg-surface-2 hover:text-text"}`}
              >
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
