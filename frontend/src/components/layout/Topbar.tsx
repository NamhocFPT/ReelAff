"use client";

import { ChevronDown, Search, UserRound } from "lucide-react";
import { usePathname } from "next/navigation";

import { pageTitle } from "./Sidebar";

export function Topbar() {
  const pathname = usePathname();
  return (
    <header className="grid h-[96px] grid-cols-[1fr_auto_1fr] items-center gap-6 px-8">
      <label className="flex w-full max-w-xs items-center gap-3 rounded-full bg-surface-2 px-5 py-3 text-sm text-muted">
        <Search size={18} />
        <input
          aria-label="Tìm kiếm"
          className="w-full bg-transparent text-text outline-none placeholder:text-muted"
          placeholder="Tìm kiếm..."
        />
      </label>
      <h1 className="text-center text-2xl font-semibold">{pageTitle(pathname)}</h1>
      <div className="flex items-center justify-end gap-3">
        <div className="text-right text-sm">
          <p className="font-medium">Quản trị Fanpage</p>
          <p className="text-xs text-muted">admin@reelaff.local</p>
        </div>
        <div className="flex size-11 items-center justify-center rounded-full bg-surface-2 text-primary">
          <UserRound size={20} />
        </div>
        <ChevronDown size={18} className="text-muted" />
      </div>
    </header>
  );
}
