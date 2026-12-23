import type { Video, VideoStatus } from "@/lib/types";

export type LibraryTab = "all" | "draft" | "rendering" | "review" | "scheduled" | "published" | "failed" | "archived";

export const TABS: { key: LibraryTab; label: string; statuses?: VideoStatus[] }[] = [
  { key: "all", label: "Tất cả" },
  { key: "draft", label: "Bản nháp", statuses: ["draft"] },
  { key: "rendering", label: "Đang dựng", statuses: ["rendering"] },
  { key: "review", label: "Chờ duyệt", statuses: ["pending_review", "approved"] },
  { key: "scheduled", label: "Đã lên lịch", statuses: ["scheduled"] },
  { key: "published", label: "Đã đăng", statuses: ["published"] },
  { key: "failed", label: "Lỗi", statuses: ["failed", "rejected"] },
  { key: "archived", label: "Lưu trữ" },
];

export type SortKey = "newest" | "oldest" | "title" | "schedule";

export interface LibraryFilter {
  tab: LibraryTab;
  q: string;
  kind: "" | "product" | "free";
  product: string; // id dạng chuỗi, "" = tất cả
  pillar: string;
  from: string; // yyyy-mm-dd
  to: string;
  sort: SortKey;
}

export const EMPTY_FILTER: LibraryFilter = { tab: "all", q: "", kind: "", product: "", pillar: "", from: "", to: "", sort: "newest" };

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();

export function inTab(v: Video, tab: LibraryTab): boolean {
  if (tab === "archived") return !!v.archived;
  if (v.archived) return false;
  const t = TABS.find((x) => x.key === tab);
  return !t?.statuses || t.statuses.includes(v.status);
}

export function tabCounts(videos: Video[]): Record<LibraryTab, number> {
  return Object.fromEntries(TABS.map((t) => [t.key, videos.filter((v) => inTab(v, t.key)).length])) as Record<LibraryTab, number>;
}

/** Ngày tạo theo giờ Việt Nam, dạng yyyy-mm-dd (để so với bộ lọc ngày). */
export function vnDay(iso: string): string {
  const d = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(iso) ? iso : `${iso}Z`);
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(d);
}

export function applyFilter(videos: Video[], f: LibraryFilter): Video[] {
  const q = norm(f.q.trim());
  const out = videos.filter((v) => {
    if (!inTab(v, f.tab)) return false;
    const kind = v.kind ?? (v.product_id ? "product" : "free");
    if (f.kind && kind !== f.kind) return false;
    if (f.product && String(v.product_id ?? "") !== f.product) return false;
    if (f.pillar && (v.pillar ?? "") !== f.pillar) return false;
    const day = vnDay(v.created_at);
    if (f.from && day < f.from) return false;
    if (f.to && day > f.to) return false;
    if (q && !norm(`${v.title} ${v.product_name} ${v.topic ?? ""} ${v.caption}`).includes(q)) return false;
    return true;
  });
  const by: Record<SortKey, (a: Video, b: Video) => number> = {
    newest: (a, b) => b.created_at.localeCompare(a.created_at),
    oldest: (a, b) => a.created_at.localeCompare(b.created_at),
    title: (a, b) => a.title.localeCompare(b.title, "vi"),
    schedule: (a, b) => (a.scheduled_at ?? "9999").localeCompare(b.scheduled_at ?? "9999"),
  };
  return out.sort(by[f.sort]);
}

export function formatDuration(sec?: number): string {
  if (!sec) return "–";
  const s = Math.round(sec);
  return s < 60 ? `${s} giây` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
