"use client";

import { ChevronDown, LogOut, Menu, Search, Settings, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

import { useAuth } from "@/features/auth/AuthProvider";

import { MobileNav, pageTitle } from "./Sidebar";

export function Topbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const closeNav = useCallback(() => setNavOpen(false), []);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function onSearch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = String(new FormData(e.currentTarget).get("q") ?? "").trim();
    router.push(q ? `/products?q=${encodeURIComponent(q)}` : "/products");
  }

  return (
    <header className="sticky top-0 z-20 border-b border-surface-2/60 bg-background/90 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center gap-3 px-4 md:grid md:h-[88px] md:grid-cols-[1fr_auto_1fr] md:gap-6 md:px-8">
      <button
        type="button"
        aria-label="Mở menu"
        onClick={() => setNavOpen(true)}
        className="flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-xl text-muted transition hover:bg-surface hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70 md:hidden"
      >
        <Menu size={22} />
      </button>
      <MobileNav open={navOpen} onClose={closeNav} />
      <form role="search" onSubmit={onSearch} className="hidden w-full max-w-xs md:block">
        <label className="flex items-center gap-3 rounded-full border border-surface-2 bg-surface-2/90 px-5 py-2.5 text-sm text-muted transition focus-within:border-primary/70 focus-within:ring-2 focus-within:ring-primary/20">
          <Search size={17} className="shrink-0" />
          <input
            name="q"
            aria-label="Tìm sản phẩm Shopee"
            className="w-full bg-transparent text-text outline-none placeholder:text-muted"
            placeholder="Tìm sản phẩm Shopee..."
          />
        </label>
      </form>
      <h1 className="min-w-0 flex-1 truncate text-lg font-semibold tracking-tight md:text-center md:text-2xl">{pageTitle(pathname)}</h1>
      <div ref={menuRef} className="relative flex shrink-0 justify-end">
        <button
          type="button"
          aria-haspopup="menu"
          aria-label="Tài khoản"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex cursor-pointer items-center gap-3 rounded-full py-1 pl-3 pr-2 transition hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70"
        >
          <div className="hidden max-w-[220px] text-right text-sm lg:block">
            {loading ? (
              <span className="skeleton block h-4 w-28" aria-hidden />
            ) : (
              <>
                <p className="truncate font-medium">{user?.name}</p>
                <p className="truncate text-xs text-muted">{user?.email}</p>
              </>
            )}
          </div>
          <div className="flex size-10 items-center justify-center rounded-full bg-surface-2 text-primary">
            <UserRound size={20} />
          </div>
          <ChevronDown size={18} className={`text-muted transition-transform ${open ? "rotate-180" : ""}`} />
        </button>
        {open && (
          <div
            role="menu"
            className="animate-pop absolute right-0 top-full z-20 mt-2 w-52 overflow-hidden rounded-2xl border border-surface-2 bg-surface p-1.5 shadow-xl shadow-black/40"
          >
            <Link
              role="menuitem"
              href="/settings"
              onClick={() => setOpen(false)}
              className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm transition hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none"
            >
              <Settings size={16} /> Hồ sơ & kết nối
            </Link>
            <button
              role="menuitem"
              type="button"
              onClick={() => void logout()}
              className="flex w-full cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-sm text-danger transition hover:bg-surface-2 focus-visible:bg-surface-2 focus-visible:outline-none"
            >
              <LogOut size={16} /> Đăng xuất
            </button>
          </div>
        )}
      </div>
      </div>
    </header>
  );
}
