"use client";

import { ChevronDown, LogOut, Menu, Moon, Search, Settings, Sun, UserRound } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";

import { useAuth } from "@/features/auth/AuthProvider";

import { MobileNav, pageTitle } from "./Sidebar";
import { TaskTray } from "./TaskTray";
import { setTheme, useTheme } from "./theme";

export function Topbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const [open, setOpen] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const closeNav = useCallback(() => setNavOpen(false), []);
  const menuRef = useRef<HTMLDivElement>(null);
  const theme = useTheme();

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

  const iconBtn =
    "flex size-10 shrink-0 cursor-pointer items-center justify-center rounded-full text-muted transition hover:bg-surface-2 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70";
  const light = theme === "light";

  return (
    <header className="sticky top-0 z-20 bg-background/85 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-[1440px] items-center gap-3 px-4 md:h-[72px] md:gap-4 md:px-8">
        <button type="button" aria-label="Mở menu" onClick={() => setNavOpen(true)} className={`${iconBtn} md:hidden`}>
          <Menu size={22} />
        </button>
        <MobileNav open={navOpen} onClose={closeNav} />
        <h1 className="min-w-0 flex-1 truncate text-lg font-semibold tracking-tight md:text-xl">{pageTitle(pathname)}</h1>
        <form role="search" onSubmit={onSearch} className="hidden w-full max-w-[300px] lg:block">
          <label className="flex items-center gap-3 rounded-full border border-border bg-surface px-4 py-2.5 text-sm text-muted shadow-[var(--shadow-card)] transition focus-within:border-primary/70 focus-within:ring-2 focus-within:ring-primary/20">
            <Search size={17} className="shrink-0" />
            <input
              name="q"
              aria-label="Tìm sản phẩm Shopee"
              className="w-full bg-transparent text-text outline-none placeholder:text-muted"
              placeholder="Tìm sản phẩm Shopee..."
            />
          </label>
        </form>
        <TaskTray />
        <button
          type="button"
          onClick={() => setTheme(light ? "dark" : "light")}
          aria-label={light ? "Chuyển sang giao diện tối" : "Chuyển sang giao diện sáng"}
          title={light ? "Giao diện tối" : "Giao diện sáng"}
          className={iconBtn}
        >
          {light ? <Moon size={19} /> : <Sun size={19} />}
        </button>
        <div ref={menuRef} className="relative flex shrink-0 justify-end">
          <button
            type="button"
            aria-haspopup="menu"
            aria-label="Tài khoản"
            aria-expanded={open}
            onClick={() => setOpen((v) => !v)}
            className="flex cursor-pointer items-center gap-3 rounded-full py-1 pl-1 pr-2 transition hover:bg-surface-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70"
          >
            <div className="flex size-10 items-center justify-center rounded-full bg-gradient-to-br from-primary/25 to-violet/25 text-primary">
              <UserRound size={20} />
            </div>
            <div className="hidden max-w-[200px] text-left text-sm xl:block">
              {loading ? (
                <span className="skeleton block h-4 w-28" aria-hidden />
              ) : (
                <>
                  <p className="truncate font-semibold leading-tight">{user?.name}</p>
                  <p className="truncate text-xs text-muted">{user?.email}</p>
                </>
              )}
            </div>
            <ChevronDown size={18} className={`text-muted transition-transform ${open ? "rotate-180" : ""}`} />
          </button>
          {open && (
            <div
              role="menu"
              className="animate-pop absolute right-0 top-full z-20 mt-2 w-56 overflow-hidden rounded-2xl border border-border bg-surface p-1.5 shadow-xl shadow-black/20"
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
