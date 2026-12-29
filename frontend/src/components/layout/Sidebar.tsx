"use client";

import { BarChart3, ChevronsLeft, ChevronsRight, CircleHelp, Factory, FolderOpen, LayoutDashboard, Plus, Settings, Wand2, X, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { BrandMark } from "@/components/ui/BrandMark";
import { useConnections, type Health } from "@/features/connections/ConnectionsProvider";

const DOT: Partial<Record<Health, string>> = {
  missing: "bg-muted",
  unchecked: "bg-amber",
  warning: "bg-amber",
  error: "bg-danger",
};
const WORST: Health[] = ["error", "missing", "warning", "unchecked"];

type NavItem = { href: string; label: string; icon: LucideIcon };
export type HubTab = { href: string; label: string };
export type Hub = NavItem & { tabs: HubTab[] };

/** 5 mục chính; mỗi mục gom các trang liên quan thành thẻ (tab) trên cùng một chỗ.
 *  Mọi đường dẫn cũ vẫn mở đúng trang, chỉ nằm dưới mục chính của nó. */
export const HUBS: Hub[] = [
  { href: "/", label: "Tổng quan", icon: LayoutDashboard, tabs: [] },
  {
    href: "/create",
    label: "Tạo video",
    icon: Wand2,
    tabs: [
      { href: "/create", label: "Tạo video" },
      { href: "/references", label: "Video mẫu" },
      { href: "/trends", label: "Xu hướng" },
      { href: "/research", label: "Nghiên cứu" },
      { href: "/ideas", label: "Ý tưởng" },
    ],
  },
  {
    href: "/studio",
    label: "Xưởng sản xuất",
    icon: Factory,
    tabs: [
      { href: "/studio", label: "Bảng sản xuất" },
      { href: "/videos", label: "Kho video" },
      { href: "/queue", label: "Hàng đợi đăng" },
      { href: "/autopilot", label: "Lái tự động" },
    ],
  },
  {
    href: "/products",
    label: "Tài nguyên",
    icon: FolderOpen,
    tabs: [
      { href: "/products", label: "Sản phẩm" },
      { href: "/characters", label: "Nhân vật & chuỗi" },
      { href: "/library", label: "Thư viện cảnh" },
      { href: "/assets", label: "Kho tài nguyên" },
    ],
  },
  { href: "/reports", label: "Báo cáo", icon: BarChart3, tabs: [] },
];
/** Trang thuộc mục nào (ngoài các thẻ): video lẻ thuộc Xưởng, video tự do thuộc Tạo video */
const EXTRA: [string, string][] = [
  ["/videos/free", "/create"],
  ["/review", "/studio"],
  ["/schedule", "/studio"],
];
export const NAV_GROUPS: { label: string | null; items: NavItem[] }[] = [{ label: null, items: HUBS }];
const GUIDE_ITEM: NavItem = { href: "/guide", label: "Hướng dẫn", icon: CircleHelp };
const SETTINGS_ITEM: NavItem = { href: "/settings", label: "Cài đặt", icon: Settings };

export const NAV_ITEMS: NavItem[] = [...HUBS, GUIDE_ITEM, SETTINGS_ITEM];

const under = (path: string, prefix: string) => prefix === "/" ? path === "/" : path === prefix || path.startsWith(`${prefix}/`);

/** Mục chính của một trang (khớp tiền tố dài nhất). */
export function hubOf(pathname: string | null): Hub | undefined {
  if (!pathname) return undefined;
  let best: { hub: Hub; len: number } | undefined;
  for (const hub of HUBS) {
    const prefixes = [hub.href, ...hub.tabs.map((t) => t.href), ...EXTRA.filter(([, h]) => h === hub.href).map(([p]) => p)];
    for (const p of prefixes) if (under(pathname, p) && (!best || p.length > best.len)) best = { hub, len: p.length };
  }
  return best?.hub;
}

export function isActive(href: string, pathname: string | null): boolean {
  if (!pathname) return false;
  const hub = HUBS.find((h) => h.href === href);
  if (hub) return hubOf(pathname)?.href === href;
  return under(pathname, href);
}

/** Trang con không có mục menu riêng. */
const SUB_TITLES: [RegExp, string][] = [
  [/^\/videos\/\d+\/edit/, "Chỉnh sửa video"],
  [/^\/videos\/\d+/, "Phân cảnh"],
];

export function pageTitle(pathname: string | null): string {
  const sub = pathname ? SUB_TITLES.find(([re]) => re.test(pathname)) : undefined;
  if (sub) return sub[1];
  const tab = hubOf(pathname)?.tabs.find((t) => pathname === t.href);
  if (tab) return tab.label;
  return NAV_ITEMS.find((i) => isActive(i.href, pathname))?.label ?? "ReelAff";
}

// ---- Thu gọn / mở rộng: nhớ trong localStorage, đọc qua useSyncExternalStore (không lệch SSR) ----
export const SIDEBAR_KEY = "reelaff.sidebar";
const listeners = new Set<() => void>();
function readExpanded(): boolean {
  try {
    return window.localStorage.getItem(SIDEBAR_KEY) !== "collapsed";
  } catch {
    return true;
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
  return useSyncExternalStore(subscribe, readExpanded, () => true);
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
      className={`group relative flex h-9 shrink-0 items-center [@media(max-height:760px)]:h-8 [@media(min-height:860px)]:h-10 rounded-full transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70 ${
        expanded ? "w-full gap-3 px-4" : "w-11 justify-center"
      } ${active ? "bg-primary/12 font-semibold text-primary" : "text-muted hover:bg-surface-2 hover:text-text"}`}
    >
      <Icon size={19} strokeWidth={active ? 2.2 : 1.8} className="shrink-0 transition-transform duration-200 group-hover:scale-110" />
      {expanded && <span className="truncate whitespace-nowrap text-sm">{item.label}</span>}
      {item.href === "/settings" && worst && (
        <span
          data-testid="connection-dot"
          data-health={worst}
          aria-label="Kết nối cần chú ý"
          className={`absolute size-2.5 rounded-full ring-2 ring-surface ${expanded ? "right-3" : "right-2 top-2"} ${DOT[worst]} ${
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
          href="/create"
          onClick={onNavigate}
          aria-label="Tạo video mới"
          title={expanded ? "Phím tắt: N" : "Tạo video mới (N)"}
          className={`flex h-11 items-center rounded-full bg-primary font-semibold text-on-accent shadow-sm shadow-primary/30 transition hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70 ${
            expanded ? "w-full justify-center gap-2 px-4 text-sm" : "w-11 justify-center"
          }`}
        >
          <Plus size={20} className="shrink-0" />
          {expanded && <span className="whitespace-nowrap">Tạo video mới</span>}
        </Link>
      </div>
      <nav aria-label="Điều hướng chính" className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto overflow-x-hidden px-3 pb-2 [scrollbar-width:thin]">
        {NAV_GROUPS.map((g) => (
          <div key={g.label ?? "main"} role="group" aria-label={g.label ?? "Chung"} className={`flex flex-col gap-0.5 ${expanded ? "" : "items-center"}`}>
            {g.label &&
              (expanded ? (
                <p className="whitespace-nowrap px-4 pb-0.5 pt-2.5 text-[13px] font-semibold text-text [@media(max-height:760px)]:pt-1.5 [@media(max-height:760px)]:text-xs [@media(min-height:860px)]:pb-1 [@media(min-height:860px)]:pt-4">{g.label}</p>
              ) : (
                <span aria-hidden className="mx-auto my-1.5 h-px w-8 bg-border [@media(max-height:760px)]:my-1" />
              ))}
            {g.items.map((item) => (
              <NavLink key={item.href} item={item} expanded={expanded} onNavigate={onNavigate} />
            ))}
          </div>
        ))}
      </nav>
      <div className={`flex shrink-0 flex-col gap-0.5 border-t border-border px-3 pt-2 ${expanded ? "" : "items-center"}`}>
        <NavLink item={GUIDE_ITEM} expanded={expanded} onNavigate={onNavigate} />
        <NavLink item={SETTINGS_ITEM} expanded={expanded} worst={worst} onNavigate={onNavigate} />
      </div>
    </>
  );
}

function Logo({ expanded, onNavigate }: { expanded: boolean; onNavigate?: () => void }) {
  return (
    <Link href="/" aria-label="ReelAff" onClick={onNavigate} className={`flex shrink-0 items-center gap-3 ${expanded ? "w-fit" : "mx-auto w-fit"}`}>
      <BrandMark size={40} />
      {expanded && (
        <span className="leading-tight">
          <span className="block whitespace-nowrap text-lg font-bold tracking-tight">ReelAff</span>
          <span className="block whitespace-nowrap text-[11px] text-muted">Reels affiliate</span>
        </span>
      )}
    </Link>
  );
}

/**
 * Thanh bên (từ md trở lên): cao đúng màn hình, dính khi cuộn, menu tự cuộn khi không đủ chỗ.
 * Mặc định mở rộng (tên mục + nhóm); nút ở đáy để thu gọn còn icon, lựa chọn được nhớ.
 */
export function Sidebar() {
  const expanded = useSidebarExpanded();
  return (
    <aside
      data-expanded={expanded}
      className={`sticky top-0 z-30 hidden h-screen shrink-0 flex-col gap-3 border-r border-border bg-surface py-4 [@media(max-height:760px)]:gap-2 [@media(max-height:760px)]:py-3 shadow-[var(--shadow-card)] transition-[width] duration-300 md:flex [@media(min-height:860px)]:gap-5 [@media(min-height:860px)]:py-5 ${
        expanded ? "w-[264px]" : "w-[88px]"
      }`}
    >
      <div className={expanded ? "px-6" : ""}>
        <Logo expanded={expanded} />
      </div>
      <NavList expanded={expanded} />
      {/* Nút thu gọn/mở rộng nằm trên mép thanh bên: không chiếm chỗ của menu. */}
      <button
        type="button"
        onClick={() => setSidebarExpanded(!expanded)}
        aria-label={expanded ? "Thu gọn menu" : "Mở rộng menu"}
        title={expanded ? "Thu gọn menu" : "Mở rộng menu"}
        className="absolute -right-3.5 top-[30px] flex size-7 cursor-pointer items-center justify-center rounded-full border border-border bg-surface text-muted shadow-sm transition hover:bg-surface-2 hover:text-text focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70"
      >
        {expanded ? <ChevronsLeft size={15} /> : <ChevronsRight size={15} />}
      </button>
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
      <div role="dialog" aria-modal="true" aria-label="Menu" className="absolute inset-y-0 left-0 flex w-[272px] max-w-[85vw] flex-col gap-5 bg-surface py-6 shadow-2xl">
        <div className="flex items-center justify-between pl-6 pr-3">
          <Logo expanded onNavigate={onClose} />
          <button type="button" aria-label="Đóng" onClick={onClose} className="flex size-10 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-text">
            <X size={20} />
          </button>
        </div>
        <NavList expanded onNavigate={onClose} />
      </div>
    </div>,
    document.body,
  );
}
