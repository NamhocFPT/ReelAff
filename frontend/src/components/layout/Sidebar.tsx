"use client";

import {
  BarChart3,
  CalendarClock,
  ChevronsLeft,
  ChevronsRight,
  CircleHelp,
  Clapperboard,
  LayoutDashboard,
  LayoutTemplate,
  Lightbulb,
  Plus,
  Settings,
  ShoppingBag,
  Users,
  Wand2,
  Sparkles,
  X,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { useConnections, type Health } from "@/features/connections/ConnectionsProvider";

const DOT: Partial<Record<Health, string>> = {
  missing: "bg-muted",
  unchecked: "bg-amber",
  warning: "bg-amber",
  error: "bg-danger",
};
const WORST: Health[] = ["error", "missing", "warning", "unchecked"];

type NavItem = { href: string; label: string; icon: LucideIcon };

/** Menu chia nhóm; "Hướng dẫn" và "Cài đặt" nằm riêng ở cuối. */
export const NAV_GROUPS: { label: string | null; items: NavItem[] }[] = [
  { label: null, items: [{ href: "/", label: "Tổng quan", icon: LayoutDashboard }] },
  {
    label: "Tạo video",
    items: [
      { href: "/auto", label: "Tự động tạo video", icon: Wand2 },
      { href: "/videos/free", label: "Video tự do", icon: Sparkles },
      { href: "/ideas", label: "Ý tưởng", icon: Lightbulb },
    ],
  },
  {
    label: "Kho & đăng",
    items: [
      { href: "/videos", label: "Kho video", icon: Clapperboard },
      { href: "/queue", label: "Hàng đợi đăng", icon: CalendarClock },
      { href: "/reports", label: "Báo cáo", icon: BarChart3 },
    ],
  },
  {
    label: "Tài nguyên",
    items: [
      { href: "/products", label: "Sản phẩm", icon: ShoppingBag },
      { href: "/characters", label: "Nhân vật & chuỗi", icon: Users },
      { href: "/library", label: "Thư viện cảnh", icon: LayoutTemplate },
    ],
  },
];
const GUIDE_ITEM: NavItem = { href: "/guide", label: "Hướng dẫn", icon: CircleHelp };
const SETTINGS_ITEM: NavItem = { href: "/settings", label: "Cài đặt", icon: Settings };

export const NAV_ITEMS: NavItem[] = [...NAV_GROUPS.flatMap((g) => g.items), GUIDE_ITEM, SETTINGS_ITEM];

export function isActive(href: string, pathname: string | null): boolean {
  if (!pathname) return false;
  if (href === "/") return pathname === "/";
  // "/videos" không sáng khi đang ở "/videos/free" (có mục riêng)
  const more = NAV_ITEMS.some((i) => i.href !== href && i.href.startsWith(href) && pathname.startsWith(i.href));
  return pathname.startsWith(href) && !more;
}

/** Trang con không có mục menu riêng. */
const SUB_TITLES: [RegExp, string][] = [
  [/^\/videos\/\d+\/edit/, "Chỉnh sửa video"],
  [/^\/videos\/new/, "Tạo video"],
  [/^\/videos\/\d+/, "Phân cảnh"],
];

export function pageTitle(pathname: string | null): string {
  const sub = pathname ? SUB_TITLES.find(([re]) => re.test(pathname)) : undefined;
  if (sub) return sub[1];
  return NAV_ITEMS.find((i) => isActive(i.href, pathname))?.label ?? "ReelAff";
}

// ---- Thu gọn / mở rộng: nhớ trong localStorage, đọc qua useSyncExternalStore (không lệch SSR) ----
export const SIDEBAR_KEY = "reelaff.sidebar";
const listeners = new Set<() => void>();
function readExpanded(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_KEY) === "expanded";
  } catch {
    return false;
  }
}
function subscribe(cb: () => void) {
  listeners.add(cb);
  window.addEventListener("storage", cb);
  return () => {
    listeners.delete(cb);
    window.removeEventListener("storage", cb);
  };
}
export function setSidebarExpanded(v: boolean) {
  try {
    window.localStorage.setItem(SIDEBAR_KEY, v ? "expanded" : "collapsed");
  } catch {
    /* trình duyệt chặn localStorage: chỉ đổi trong phiên này */
  }
  listeners.forEach((l) => l());
}
export function useSidebarExpanded(): boolean {
  return useSyncExternalStore(subscribe, readExpanded, () => false);
}

function useWorstHealth(): Health | undefined {
  const { items, health } = useConnections();
  // Chấm nhỏ trên Cài đặt khi có kết nối thiếu / lỗi (ưu tiên tình trạng nặng nhất).
  const states = items ? (["shopee", "facebook"] as const).map(health) : [];
  return WORST.find((h) => states.includes(h));
}

function NavLink({ item, expanded, worst, onNavigate }: { item: NavItem; expanded: boolean; worst?: Health; onNavigate?: () => void }) {
  const pathname = usePathname();
  const active = isActive(item.href, pathname);
  const Icon = item.icon;
  return (
    <Link
      href={item.href}
      aria-label={item.label}
      title={expanded ? undefined : item.label}
      aria-current={active ? "page" : undefined}
      onClick={onNavigate}
      className={`group relative flex h-11 shrink-0 items-center rounded-2xl transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70 ${
        expanded ? "w-full gap-3 px-3" : "w-11 justify-center"
      } ${active ? "bg-surface text-primary ring-1 ring-surface-2" : "text-muted hover:bg-surface hover:text-text"}`}
    >
      <span
        aria-hidden
        className={`absolute -left-3 h-6 w-1 rounded-r-full bg-primary transition-all duration-300 ${
          active ? "opacity-100" : "scale-y-0 opacity-0"
        }`}
      />
      <Icon size={20} className="shrink-0 transition-transform duration-200 group-hover:scale-110" />
      {expanded && <span className="truncate whitespace-nowrap text-sm font-medium">{item.label}</span>}
      {item.href === "/settings" && worst && (
        <span
          data-testid="connection-dot"
          data-health={worst}
          aria-label="Kết nối cần chú ý"
          className={`absolute size-2.5 rounded-full ring-2 ring-background ${expanded ? "right-3" : "right-2 top-2"} ${DOT[worst]} ${
            worst === "error" ? "animate-pulse" : ""
          }`}
        />
      )}
    </Link>
  );
}

/** Danh sách mục menu (dùng cho thanh bên và menu điện thoại). */
function NavList({ expanded, onNavigate }: { expanded: boolean; onNavigate?: () => void }) {
  const worst = useWorstHealth();
  return (
    <>
      <div className={`shrink-0 px-3 ${expanded ? "" : "flex justify-center"}`}>
        <Link
          href="/auto"
          onClick={onNavigate}
          aria-label="Tạo video mới"
          title={expanded ? "Phím tắt: N" : "Tạo video mới (N)"}
          className={`flex h-11 items-center rounded-2xl bg-primary font-semibold text-on-accent transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70 ${
            expanded ? "w-full gap-2 px-3 text-sm" : "w-11 justify-center"
          }`}
        >
          <Plus size={20} className="shrink-0" />
          {expanded && <span className="whitespace-nowrap">Tạo video mới</span>}
        </Link>
      </div>
      <nav aria-label="Điều hướng chính" className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto overflow-x-hidden px-3 pb-2 [scrollbar-width:thin]">
        {NAV_GROUPS.map((g) => (
          <div key={g.label ?? "main"} role="group" aria-label={g.label ?? "Chung"} className={`flex flex-col gap-1 ${expanded ? "" : "items-center"}`}>
            {g.label &&
              (expanded ? (
                <p className="whitespace-nowrap px-3 pb-1 pt-4 text-[11px] font-semibold uppercase tracking-wider text-muted/70">{g.label}</p>
              ) : (
                <span aria-hidden className="mx-auto my-2 h-px w-8 bg-surface-2" />
              ))}
            {g.items.map((item) => (
              <NavLink key={item.href} item={item} expanded={expanded} onNavigate={onNavigate} />
            ))}
          </div>
        ))}
      </nav>
      <div className={`flex shrink-0 flex-col gap-1 border-t border-surface-2 px-3 pt-3 ${expanded ? "" : "items-center"}`}>
        <NavLink item={GUIDE_ITEM} expanded={expanded} onNavigate={onNavigate} />
        <NavLink item={SETTINGS_ITEM} expanded={expanded} worst={worst} onNavigate={onNavigate} />
      </div>
    </>
  );
}

function Logo({ expanded, onNavigate }: { expanded: boolean; onNavigate?: () => void }) {
  return (
    <Link href="/" aria-label="ReelAff" onClick={onNavigate} className={`flex shrink-0 items-center gap-3 ${expanded ? "" : "justify-center"}`}>
      <span className="flex size-11 shrink-0 items-center justify-center rounded-2xl bg-primary text-lg font-bold text-on-accent">R</span>
      {expanded && <span className="whitespace-nowrap text-lg font-semibold">ReelAff</span>}
    </Link>
  );
}

/**
 * Thanh bên (từ md trở lên): cao đúng màn hình, dính khi cuộn, menu tự cuộn khi không đủ chỗ.
 * Mặc định chỉ có icon (theo Figma, tên ở tooltip); nút ở đáy để mở rộng, lựa chọn được nhớ.
 */
export function Sidebar() {
  const expanded = useSidebarExpanded();
  return (
    <aside
      data-expanded={expanded}
      className={`sticky top-0 z-30 hidden h-screen shrink-0 flex-col gap-5 border-r border-surface-2/60 bg-background py-6 transition-[width] duration-300 md:flex ${
        expanded ? "w-[232px]" : "w-[88px]"
      }`}
    >
      <div className={expanded ? "px-6" : ""}>
        <Logo expanded={expanded} />
      </div>
      <NavList expanded={expanded} />
      <div className={`shrink-0 px-3 ${expanded ? "" : "flex justify-center"}`}>
        <button
          type="button"
          onClick={() => setSidebarExpanded(!expanded)}
          aria-label={expanded ? "Thu gọn menu" : "Mở rộng menu"}
          title={expanded ? "Thu gọn menu" : "Mở rộng menu"}
          className={`flex h-9 cursor-pointer items-center rounded-xl text-muted transition hover:bg-surface hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70 ${
            expanded ? "w-full gap-3 whitespace-nowrap px-3 text-sm" : "w-11 justify-center"
          }`}
        >
          {expanded ? <ChevronsLeft size={18} /> : <ChevronsRight size={18} />}
          {expanded && "Thu gọn"}
        </button>
      </div>
    </aside>
  );
}

/** Menu dạng ngăn kéo cho màn hình nhỏ (dưới md). Đóng khi chọn mục, bấm nền hoặc Esc. */
export function MobileNav({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  // Gắn thẳng vào body: thanh trên có backdrop-blur, sẽ "nhốt" phần tử fixed bên trong nó.
  return createPortal(
    <div className="fixed inset-0 z-50 md:hidden">
      <button type="button" aria-label="Đóng menu" onClick={onClose} className="absolute inset-0 bg-black/60" />
      <div role="dialog" aria-modal="true" aria-label="Menu" className="absolute inset-y-0 left-0 flex w-[260px] max-w-[85vw] flex-col gap-5 bg-background py-6 shadow-2xl">
        <div className="flex items-center justify-between pl-6 pr-3">
          <Logo expanded onNavigate={onClose} />
          <button type="button" aria-label="Đóng" onClick={onClose} className="flex size-10 items-center justify-center rounded-xl text-muted hover:bg-surface hover:text-text">
            <X size={20} />
          </button>
        </div>
        <NavList expanded onNavigate={onClose} />
      </div>
    </div>,
    document.body,
  );
}
