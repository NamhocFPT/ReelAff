"use client";

import {
  Archive,
  ArchiveRestore,
  CalendarClock,
  Clapperboard,
  Copy,
  Download,
  CheckSquare,
  ListChecks,
  Play,
  Scissors,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

import { Card } from "@/components/ui/Card";
import { CardActions, CardGrid, cardBtn, cardBtnPrimary, cardIconBtn } from "@/components/ui/CardActions";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { EmptyState } from "@/components/ui/Feedback";
import { LoadError, PageSkeleton } from "@/components/ui/PageState";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/Toast";
import { api, ApiError } from "@/lib/api";
import { formatDateTime } from "@/lib/format";
import type { Video } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { applyFilter, EMPTY_FILTER, formatDuration, tabCounts, TABS, type LibraryFilter, type LibraryTab, type SortKey } from "./filters";

const pill = "inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-border bg-surface-2 px-3 py-1.5 text-xs font-medium transition hover:brightness-125 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70 disabled:opacity-50";
const field = "rounded-full border border-border bg-surface-2 px-3.5 py-2 text-sm outline-none transition focus-visible:border-primary/70 focus-visible:ring-2 focus-visible:ring-primary/20";

const isPublished = (v: Video) => v.status === "published" || !!v.published_at;

function VideoCard({
  v,
  onPlay,
  onAction,
  selecting = false,
  selected = false,
  onToggle,
}: {
  v: Video;
  onPlay: () => void;
  onAction: (kind: "duplicate" | "archive" | "unarchive" | "delete") => void;
  selecting?: boolean;
  selected?: boolean;
  onToggle?: () => void;
}) {
  const published = isPublished(v);
  const p = v.progress;
  const pct = p ? Math.round((p.done / p.total) * 100) : 0;
  const kind = v.kind ?? (v.product_id ? "product" : "free");
  return (
    <li className={`flex flex-col overflow-hidden rounded-[24px] border bg-surface shadow-[var(--shadow-card)] transition-colors hover:border-primary/40 ${selected ? "border-primary ring-2 ring-primary/40" : "border-border"}`} data-testid={`video-${v.id}`}>
      <div className="relative aspect-[16/10] bg-surface-2">
        {v.thumb_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={v.thumb_url} alt="" className="size-full object-cover" loading="lazy" />
        ) : (
          <div className="flex size-full items-center justify-center text-muted/60">
            <Clapperboard size={30} aria-hidden />
          </div>
        )}
        {v.render_url && (
          <button
            type="button"
            onClick={onPlay}
            aria-label={`Xem ${v.title}`}
            className="absolute inset-0 flex cursor-pointer items-center justify-center bg-black/0 text-white opacity-0 transition hover:bg-black/45 hover:opacity-100 focus-visible:bg-black/45 focus-visible:opacity-100"
          >
            <Play size={36} fill="currentColor" />
          </button>
        )}
        {selecting && (
          <label className="absolute inset-0 z-10 flex cursor-pointer items-start justify-end bg-black/10 p-2">
            <input type="checkbox" checked={selected} onChange={onToggle} aria-label={`Chọn ${v.title}`} className="size-5 accent-[var(--color-primary)]" />
          </label>
        )}
        <span className="absolute bottom-2 right-2 rounded-full bg-black/75 px-2.5 py-0.5 text-xs tabular-nums text-white">{formatDuration(v.duration)}</span>
        <span className={`absolute left-2 top-2 rounded-full px-2.5 py-0.5 text-xs font-semibold ${kind === "product" ? "bg-primary text-on-accent" : "bg-lilac text-background"}`}>
          {kind === "product" ? "Sản phẩm" : "Tự do"}
        </span>
      </div>
      <div className="flex flex-1 flex-col gap-2 p-4">
        <Link href={`/videos/${v.id}`} className="line-clamp-2 font-semibold hover:text-primary hover:underline">
          {v.title}
        </Link>
        <p className="truncate text-xs text-muted" title={v.product_name || v.topic || ""}>
          {v.product_name || (v.topic && v.topic !== v.title ? v.topic : "Nội dung tự do")}
          {v.pillar ? ` · ${v.pillar}` : ""}
        </p>
        <div className="flex items-center justify-between gap-2">
          <StatusBadge status={v.status} />
          <span className="truncate whitespace-nowrap text-xs text-muted">Tạo {formatDateTime(v.created_at)}</span>
        </div>
        {v.scheduled_at && v.status === "scheduled" && (
          <p className="flex items-center gap-1.5 text-xs text-violet">
            <CalendarClock size={13} /> Đăng lúc {formatDateTime(v.scheduled_at)}
          </p>
        )}
        {v.publish_error && <p className={`text-xs ${v.status === "failed" ? "text-danger" : "text-amber"}`}>{v.publish_error}</p>}
        {p && (
          <div className="space-y-1">
            <div className="flex justify-between text-xs text-muted">
              <span>{p.current ? `Tiếp: ${p.current.label}` : "Hoàn tất"}</span>
              <span>
                {p.done}/{p.total}
              </span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-surface-2" role="progressbar" aria-label={`Tiến trình ${v.title}`} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
            </div>
          </div>
        )}
        <CardActions
          primary={
            <>
              <Link href={`/videos/${v.id}`} className={cardBtnPrimary} aria-label={`Mở tiến trình ${v.title}`}>
                <ListChecks size={14} aria-hidden /> Tiến trình
              </Link>
              <Link href={`/videos/${v.id}/edit`} className={cardBtn} aria-label={`Chỉnh sửa ${v.title}`}>
                <Scissors size={14} aria-hidden /> Chỉnh sửa
              </Link>
            </>
          }
          icons={
            <>
              {v.download_url && (
                <a href={v.download_url} download className={cardIconBtn} aria-label={`Tải ${v.title}`} title="Tải xuống">
                  <Download size={14} />
                </a>
              )}
              <button type="button" className={cardIconBtn} onClick={() => onAction("duplicate")} aria-label={`Tạo bản mới từ ${v.title}`} title="Tạo bản mới (giữ kịch bản và phân cảnh)">
                <Copy size={14} />
              </button>
              {v.archived ? (
                <button type="button" className={cardIconBtn} onClick={() => onAction("unarchive")} aria-label={`Bỏ lưu trữ ${v.title}`} title="Bỏ lưu trữ">
                  <ArchiveRestore size={14} />
                </button>
              ) : (
                <button type="button" className={cardIconBtn} onClick={() => onAction("archive")} aria-label={`Lưu trữ ${v.title}`} title="Lưu trữ (ẩn khỏi danh sách)">
                  <Archive size={14} />
                </button>
              )}
              <button
                type="button"
                className={`${cardIconBtn} text-danger`}
                onClick={() => onAction("delete")}
                aria-label={`Xoá ${v.title}`}
                title={published ? "Xoá khỏi ReelAff (bài trên Facebook vẫn còn)" : "Xoá hẳn"}
              >
                <Trash2 size={14} />
              </button>
            </>
          }
        />
      </div>
    </li>
  );
}

/** Kho video: mọi video theo trạng thái, lọc / tìm / sắp xếp, xem, tải, nhân bản, lưu trữ, xoá. */
export function VideoLibrary({ load = api.videos, initialTab = "all" }: { load?: () => Promise<Video[]>; initialTab?: LibraryTab }) {
  const { data, error, loading, reload, setData } = useApi(load);
  const toast = useToast();
  const [f, setF] = useState<LibraryFilter>({ ...EMPTY_FILTER, tab: initialTab });
  const [playing, setPlaying] = useState<Video | null>(null);
  const [deleting, setDeleting] = useState<Video | null>(null);
  const [busy, setBusy] = useState(false);
  const [selecting, setSelecting] = useState(false);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [bulkOpen, setBulkOpen] = useState(false);

  const videos = useMemo(() => data ?? [], [data]);
  const counts = useMemo(() => tabCounts(videos), [videos]);
  const shown = useMemo(() => applyFilter(videos, f), [videos, f]);
  const products = useMemo(() => {
    const m = new Map<string, string>();
    for (const v of videos) if (v.product_id) m.set(String(v.product_id), v.product_name || `#${v.product_id}`);
    return [...m];
  }, [videos]);
  const pillars = useMemo(() => [...new Set(videos.map((v) => v.pillar).filter(Boolean))] as string[], [videos]);
  const set = (p: Partial<LibraryFilter>) => setF((x) => ({ ...x, ...p }));
  const filtered = f.q || f.kind || f.product || f.pillar || f.from || f.to;

  const replace = (v: Video) => setData((list) => (list ?? []).map((x) => (x.id === v.id ? { ...x, ...v } : x)));

  async function act(v: Video, kind: "duplicate" | "archive" | "unarchive" | "delete") {
    if (kind === "delete") return setDeleting(v);
    try {
      if (kind === "duplicate") {
        const copy = await api.duplicateVideo(v.id);
        setData((list) => [copy, ...(list ?? [])]);
        toast({ kind: "success", title: "Đã tạo bản mới", body: "Kịch bản và phân cảnh được giữ, cần tạo lại giọng và hình." });
      } else {
        replace(await (kind === "archive" ? api.archiveVideo(v.id) : api.unarchiveVideo(v.id)));
        toast({ kind: "success", title: kind === "archive" ? "Đã lưu trữ video" : "Đã bỏ lưu trữ" });
      }
    } catch (e) {
      toast({ kind: "error", title: e instanceof ApiError ? e.message : "Có lỗi xảy ra" });
    }
  }

  async function confirmDelete() {
    if (!deleting) return;
    setBusy(true);
    try {
      await api.deleteVideo(deleting.id);
      setData((list) => (list ?? []).filter((x) => x.id !== deleting.id));
      toast({ kind: "success", title: "Đã xoá video" });
      setDeleting(null);
    } catch (e) {
      toast({ kind: "error", title: e instanceof ApiError ? e.message : "Không xoá được" });
    } finally {
      setBusy(false);
    }
  }

  const pickedVideos = videos.filter((v) => picked.has(v.id));
  const pickedPublished = pickedVideos.filter(isPublished).length;
  const toggle = (id: number) =>
    setPicked((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  const stopSelecting = () => {
    setSelecting(false);
    setPicked(new Set());
  };

  async function confirmBulk() {
    setBusy(true);
    try {
      const res = await api.bulkDeleteVideos([...picked]);
      const gone = new Set(res.deleted);
      setData((list) => (list ?? []).filter((x) => !gone.has(x.id)));
      if (res.failed.length === 0) {
        toast({ kind: "success", title: `Đã xoá ${res.deleted.length} video` });
        stopSelecting();
      } else {
        const names = new Map(videos.map((v) => [v.id, v.title]));
        toast({
          kind: "error",
          title: `Đã xoá ${res.deleted.length}, còn ${res.failed.length} video không xoá được`,
          body: res.failed.map((f) => `${names.get(f.id) ?? `#${f.id}`}: ${f.reason}`).join("\n"),
        });
        setPicked(new Set(res.failed.map((f) => f.id)));
      }
      setBulkOpen(false);
    } catch (e) {
      toast({ kind: "error", title: e instanceof ApiError ? e.message : "Không xoá được" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link href="/queue" className="inline-flex items-center gap-2 rounded-full bg-surface-2 px-4 py-2 text-sm hover:brightness-125">
          <CalendarClock size={16} /> Hàng đợi đăng
        </Link>
        <div className="flex flex-wrap gap-2">
          {videos.length > 0 && !selecting && (
            <button type="button" onClick={() => setSelecting(true)} className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-surface-2 px-4 py-2 text-sm hover:brightness-125">
              <CheckSquare size={16} /> Chọn nhiều
            </button>
          )}
          <Link href="/create" className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-accent hover:brightness-95">
            <Plus size={16} /> Tạo video
          </Link>
        </div>
      </div>

      <div role="tablist" aria-label="Lọc theo trạng thái" className="flex flex-wrap gap-1 rounded-[22px] bg-surface p-1">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            role="tab"
            aria-selected={f.tab === t.key}
            onClick={() => set({ tab: t.key })}
            className={`shrink-0 rounded-full px-3 py-1.5 text-sm ${f.tab === t.key ? "bg-primary font-semibold text-on-accent" : "text-muted hover:text-text"}`}
          >
            {t.label} <span className="opacity-70">{counts[t.key]}</span>
          </button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-[200px] flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
          <input type="search" value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder="Tìm tiêu đề, sản phẩm, chủ đề…" aria-label="Tìm video" className={`${field} w-full pl-9`} />
        </label>
        <select aria-label="Loại video" value={f.kind} onChange={(e) => set({ kind: e.target.value as LibraryFilter["kind"] })} className={field}>
          <option value="">Mọi loại</option>
          <option value="product">Sản phẩm</option>
          <option value="free">Tự do</option>
        </select>
        {products.length > 0 && (
          <select aria-label="Sản phẩm" value={f.product} onChange={(e) => set({ product: e.target.value })} className={`${field} max-w-[180px]`}>
            <option value="">Mọi sản phẩm</option>
            {products.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </select>
        )}
        {pillars.length > 0 && (
          <select aria-label="Chủ đề" value={f.pillar} onChange={(e) => set({ pillar: e.target.value })} className={field}>
            <option value="">Mọi chủ đề</option>
            {pillars.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        )}
        <label className="flex items-center gap-1.5 text-xs text-muted">
          <span>Từ</span>
          <input type="date" aria-label="Từ ngày" value={f.from} onChange={(e) => set({ from: e.target.value })} className={field} />
        </label>
        <label className="flex items-center gap-1.5 text-xs text-muted">
          <span>Đến</span>
          <input type="date" aria-label="Đến ngày" value={f.to} onChange={(e) => set({ to: e.target.value })} className={field} />
        </label>
        <select aria-label="Sắp xếp" value={f.sort} onChange={(e) => set({ sort: e.target.value as SortKey })} className={field}>
          <option value="newest">Mới nhất</option>
          <option value="oldest">Cũ nhất</option>
          <option value="title">Tên A–Z</option>
          <option value="schedule">Giờ đăng gần nhất</option>
        </select>
        {filtered && (
          <button type="button" onClick={() => setF({ ...EMPTY_FILTER, tab: f.tab })} className="text-sm text-muted hover:text-text">
            Xoá lọc
          </button>
        )}
      </div>

      {selecting && (
        <div role="toolbar" aria-label="Chọn nhiều video" className="sticky top-2 z-20 flex flex-wrap items-center gap-2 rounded-[22px] border border-primary/40 bg-surface p-2 pl-4 shadow-[var(--shadow-card)]">
          <span className="text-sm font-medium whitespace-nowrap">Đã chọn {picked.size}</span>
          <button type="button" onClick={() => setPicked(new Set(shown.map((v) => v.id)))} className="text-sm whitespace-nowrap text-primary underline">
            Chọn tất cả đang hiện ({shown.length})
          </button>
          {picked.size > 0 && (
            <button type="button" onClick={() => setPicked(new Set())} className="text-sm whitespace-nowrap text-muted underline">
              Bỏ chọn
            </button>
          )}
          <div className="ml-auto flex gap-2">
            <button type="button" disabled={picked.size === 0} onClick={() => setBulkOpen(true)} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-danger px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
              <Trash2 size={15} /> Xoá {picked.size || ""} video
            </button>
            <button type="button" onClick={stopSelecting} className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-full bg-surface-2 px-4 py-2 text-sm">
              <X size={15} /> Xong
            </button>
          </div>
        </div>
      )}

      {playing?.render_url && (
        <Card className="animate-pop">
          <div className="flex flex-wrap items-start gap-4">
            <video key={playing.id} src={playing.render_url} controls autoPlay className="max-h-[70vh] w-full max-w-sm rounded-2xl bg-black" aria-label={`Video ${playing.title}`} />
            <div className="min-w-0 flex-1 space-y-2">
              <p className="font-semibold">{playing.title}</p>
              <StatusBadge status={playing.status} />
              <div className="flex flex-wrap gap-2 pt-2">
                {playing.download_url && (
                  <a href={playing.download_url} download className={pill}>
                    <Download size={15} /> Tải xuống
                  </a>
                )}
                <button type="button" onClick={() => setPlaying(null)} className={pill} aria-label="Đóng trình phát">
                  <X size={15} /> Đóng
                </button>
              </div>
            </div>
          </div>
        </Card>
      )}

      {error ? (
        <LoadError error={error} onRetry={reload} />
      ) : loading || !data ? (
        <PageSkeleton cards={1} />
      ) : shown.length === 0 ? (
        <Card>
          {videos.length === 0 ? (
            <EmptyState icon={Clapperboard} title="Kho video đang trống" description="Tạo video tự do (không cần sản phẩm) hoặc video sản phẩm, video sẽ nằm ở đây cùng tiến trình từng bước." action={{ href: "/create", label: "Tạo video" }} />
          ) : (
            <EmptyState icon={Search} title="Không có video khớp" description="Thử tab khác hoặc bỏ bớt bộ lọc." />
          )}
        </Card>
      ) : (
        <CardGrid label="Danh sách video">
          {shown.map((v) => (
            <VideoCard key={v.id} v={v} onPlay={() => setPlaying(v)} onAction={(k) => void act(v, k)} selecting={selecting} selected={picked.has(v.id)} onToggle={() => toggle(v.id)} />
          ))}
        </CardGrid>
      )}

      <ConfirmDialog
        open={!!deleting}
        title={`Xoá “${deleting?.title ?? ""}”?`}
        confirmLabel={deleting && isPublished(deleting) ? "Xoá khỏi ReelAff" : "Xoá hẳn"}
        danger
        busy={busy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setDeleting(null)}
      >
        {deleting && isPublished(deleting) ? (
          <>
            <p>Video này đã đăng lên Fanpage. Xoá ở đây chỉ gỡ khỏi ReelAff (các cảnh và file trên máy), <b>bài đăng trên Facebook vẫn còn</b>.</p>
            <p>Muốn gỡ bài trên Facebook, hãy xoá trực tiếp trên Fanpage. Số liệu báo cáo của bài vẫn được giữ.</p>
          </>
        ) : (
          <>
            <p>Video, các cảnh và file đã tạo sẽ bị xoá khỏi máy, không khôi phục được.</p>
            <p>Muốn giữ lại để xem sau? Chọn Lưu trữ thay vì xoá.</p>
          </>
        )}
      </ConfirmDialog>

      <ConfirmDialog open={bulkOpen} title={`Xoá ${picked.size} video?`} confirmLabel={`Xoá ${picked.size} video`} danger busy={busy} onConfirm={() => void confirmBulk()} onCancel={() => setBulkOpen(false)}>
        <p>Các cảnh và file đã tạo của những video này sẽ bị xoá khỏi máy, không khôi phục được.</p>
        {pickedPublished > 0 && (
          <p>
            Có {pickedPublished} video đã đăng: chỉ gỡ khỏi ReelAff, <b>bài trên Facebook vẫn còn</b>.
          </p>
        )}
        <p>Video đang dựng hoặc đang tạo cảnh sẽ được bỏ qua và báo lý do.</p>
      </ConfirmDialog>
    </div>
  );
}
