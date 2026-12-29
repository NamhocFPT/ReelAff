"use client";

import { MusicLibraryButton } from "../music/MusicPicker";
import { BookOpen, Film, Music, Search, Star, Tag } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Card } from "@/components/ui/Card";
import { CardActions, CardGrid, cardBtn, cardBtnPrimary, cardIconBtn } from "@/components/ui/CardActions";
import { Skeleton } from "@/components/ui/Feedback";
import { LoadError } from "@/components/ui/PageState";
import { useToast } from "@/components/ui/Toast";
import { ImageGenCard } from "@/features/aiimage/ImageGenCard";
import { CharacterPreview } from "@/features/characters/CharacterStudio";
import { api } from "@/lib/api";
import type { AssetItem, AssetKind, AssetLibraryData, CharacterInput } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const fieldCls = "w-full rounded-xl bg-surface-2 px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-primary";

function Thumb({ item }: { item: AssetItem }) {
  const box = "grid aspect-[4/3] w-full place-items-center overflow-hidden rounded-2xl bg-surface-2";
  if (item.kind === "character" && item.meta.character)
    return (
      <div className={`${box} items-end`} aria-hidden>
        <CharacterPreview spec={item.meta.character as CharacterInput} size={110} pose="idle" animate={false} />
      </div>
    );
  if (item.thumb)
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={item.thumb} alt="" loading="lazy" className={`${box} object-cover`} />;
  if (item.kind === "stock" && item.url)
    return <video src={item.url} muted preload="metadata" playsInline className={`${box} object-cover`} aria-hidden />;
  const Icon = item.kind === "music" ? Music : item.kind === "reference" ? BookOpen : Film;
  return (
    <div className={box} aria-hidden>
      <Icon size={36} className="text-muted" />
    </div>
  );
}

/** Nhãn tâm trạng: "Tự chọn theo nội dung" chọn nhạc nền theo các nhãn này. */
export const MUSIC_MOODS = ["vui", "kể chuyện", "hồi hộp", "nhẹ nhàng"] as const;

function TagEditor({ item, onSave }: { item: AssetItem; onSave: (tags: string[]) => void }) {
  const [text, setText] = useState(item.tags.join(", "));
  const list = text.split(",").map((t) => t.trim()).filter(Boolean);
  const toggle = (m: string) => setText((list.includes(m) ? list.filter((t) => t !== m) : [...list, m]).join(", "));
  return (
    <div className="space-y-2">
    {item.kind === "music" && (
      <div role="group" aria-label="Tâm trạng của nhạc" className="flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-muted">Tâm trạng:</span>
        {MUSIC_MOODS.map((m) => (
          <button key={m} type="button" aria-pressed={list.includes(m)} onClick={() => toggle(m)} className={`rounded-full px-2.5 py-1 ${list.includes(m) ? "bg-primary text-white" : "bg-surface-2"}`}>
            {m}
          </button>
        ))}
      </div>
    )}
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onSave(text.split(",").map((t) => t.trim()).filter(Boolean));
      }}
      className="flex gap-2"
    >
      <input aria-label={`Nhãn cho ${item.title}`} autoFocus className={fieldCls} value={text} onChange={(e) => setText(e.target.value)} placeholder="mùa hè, bếp, hot" />
      <button type="submit" className={cardBtnPrimary}>
        Lưu
      </button>
    </form>
    </div>
  );
}

/** Chọn video (và cảnh, với cảnh nền) để dùng lại tài nguyên. */
function ReusePanel({ item, videos, onDone }: { item: AssetItem; videos: AssetItem[]; onDone: () => void }) {
  const toast = useToast();
  const targets = videos.filter((v) => ["draft", "ready", "rejected"].includes(String(v.meta.status)) && !v.meta.archived && (item.kind !== "music" || v.ref !== item.ref));
  const [videoId, setVideoId] = useState<string>(targets[0]?.ref ?? "");
  const scenes = useApi(() => (item.kind === "stock" && videoId ? api.storyboard(Number(videoId)) : Promise.resolve(null)), [videoId]);
  const [sceneId, setSceneId] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const list = scenes.data?.scenes ?? [];
  const scene = sceneId || (list[0] ? String(list[0].id) : "");

  async function go() {
    setBusy(true);
    try {
      if (item.kind === "stock") await api.useStockAsset(Number(item.ref), Number(scene));
      else await api.useMusicAsset(Number(item.ref), Number(videoId));
      toast({ kind: "success", title: item.kind === "stock" ? "Đã đặt cảnh nền" : "Đã thêm nhạc nền", body: "Mở video và bấm dựng lại để thấy thay đổi." });
      onDone();
    } catch (err) {
      toast({ kind: "error", title: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  if (!targets.length) return <p className="text-xs text-muted">Chưa có video nháp nào để dùng lại. Video đã duyệt/đăng không sửa được.</p>;
  return (
    <div className="grid gap-2">
      <select aria-label="Chọn video" className={fieldCls} value={videoId} onChange={(e) => (setVideoId(e.target.value), setSceneId(""))}>
        {targets.map((v) => (
          <option key={v.ref} value={v.ref}>
            {v.title}
          </option>
        ))}
      </select>
      {item.kind === "stock" && (
        <select aria-label="Chọn cảnh" className={fieldCls} value={scene} onChange={(e) => setSceneId(e.target.value)} disabled={!list.length}>
          {list.map((s) => (
            <option key={s.id} value={s.id}>
              Cảnh {s.position + 1}: {s.caption || s.narration.slice(0, 40)}
            </option>
          ))}
        </select>
      )}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={cardBtnPrimary} disabled={busy || (item.kind === "stock" && !scene)} onClick={() => void go()}>
          {item.kind === "stock" ? "Đặt làm nền" : "Thêm vào video"}
        </button>
        <button type="button" className={cardBtn} onClick={onDone}>
          Huỷ
        </button>
      </div>
    </div>
  );
}

function AssetCard({ item, videos, onChange }: { item: AssetItem; videos: AssetItem[]; onChange: (patch: Partial<AssetItem>) => void }) {
  const toast = useToast();
  const [mode, setMode] = useState<"none" | "tags" | "reuse">("none");
  async function save(patch: { tags?: string[]; favorite?: boolean }) {
    const next = { tags: patch.tags ?? item.tags, favorite: patch.favorite ?? item.favorite };
    try {
      const r = await api.saveAssetMeta(item.kind, item.ref, next);
      onChange({ tags: r.tags, favorite: r.favorite });
      if (patch.tags) setMode("none"); // bấm sao không được đóng ô nhãn đang mở
    } catch (err) {
      toast({ kind: "error", title: (err as Error).message });
    }
  }
  const reusable = item.kind === "stock" || item.kind === "music";
  const meta = item.meta;
  return (
    <li className="flex min-w-0 flex-col gap-3 rounded-3xl bg-surface p-3">
      <Thumb item={item} />
      <div className="min-w-0 space-y-1">
        <div className="flex items-start justify-between gap-2">
          <p className="line-clamp-2 min-w-0 font-semibold" title={item.title}>
            {item.title}
          </p>
          <button type="button" aria-pressed={item.favorite} aria-label={item.favorite ? `Bỏ yêu thích ${item.title}` : `Yêu thích ${item.title}`} className={`${cardIconBtn} w-8 shrink-0`} onClick={() => void save({ favorite: !item.favorite })}>
            <Star size={15} className={item.favorite ? "fill-amber text-amber" : ""} aria-hidden />
          </button>
        </div>
        <p className="truncate text-xs text-muted">
          {item.kind_label} · {item.subtitle}
        </p>
        {item.kind === "stock" && (meta.width || meta.duration) ? (
          <p className="text-xs text-muted">
            {meta.width ? `${meta.width}×${meta.height}` : ""}
            {meta.duration ? ` · ${Math.round(Number(meta.duration))} giây` : ""}
          </p>
        ) : null}
        {item.kind === "music" && item.url && <audio controls preload="none" src={item.url} className="mt-1 h-8 w-full" aria-label={`Nghe ${item.title}`} />}
        {item.tags.length > 0 && (
          <ul className="flex flex-wrap gap-1" aria-label="Nhãn">
            {item.tags.map((t) => (
              <li key={t} className="rounded-full bg-surface-2 px-2 py-0.5 text-xs">
                #{t}
              </li>
            ))}
          </ul>
        )}
        {item.use_count > 0 && <p className="text-xs text-muted">Đã dùng lại {item.use_count} lần</p>}
      </div>
      {mode === "tags" && <TagEditor item={item} onSave={(tags) => void save({ tags })} />}
      {mode === "reuse" && <ReusePanel item={item} videos={videos} onDone={() => setMode("none")} />}
      {mode === "none" && (
        <CardActions
          primary={
            <>
              {reusable && (
                <button type="button" className={cardBtnPrimary} onClick={() => setMode("reuse")}>
                  {item.kind === "stock" ? "Dùng cho cảnh" : "Dùng cho video"}
                </button>
              )}
              {item.link &&
                (item.link.startsWith("http") ? (
                  <a className={cardBtn} href={item.link} target="_blank" rel="noreferrer">
                    Xem nguồn
                  </a>
                ) : (
                  <Link className={cardBtn} href={item.link}>
                    Mở
                  </Link>
                ))}
            </>
          }
          icons={
            <button type="button" className={`${cardIconBtn} gap-1 px-3 text-xs`} onClick={() => setMode("tags")} aria-label={`Sửa nhãn ${item.title}`}>
              <Tag size={14} aria-hidden /> Nhãn
            </button>
          }
        />
      )}
    </li>
  );
}

export function AssetLibrary() {
  const [kind, setKind] = useState<AssetKind | "">("");
  const [q, setQ] = useState("");
  const [tag, setTag] = useState("");
  const [fav, setFav] = useState(false);
  const state = useApi(() => api.assets({}), []);
  const data: AssetLibraryData | null = state.data && Array.isArray(state.data.items) ? state.data : null;

  const shown = useMemo(() => {
    if (!data) return [];
    const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").toLowerCase();
    const needle = norm(q.trim());
    return data.items.filter(
      (i) => (!kind || i.kind === kind) && (!fav || i.favorite) && (!tag || i.tags.includes(tag)) && (!needle || norm([i.title, i.subtitle, ...i.tags].join(" ")).includes(needle)),
    );
  }, [data, kind, q, tag, fav]);

  if (state.error && !data) return <LoadError error={state.error} onRetry={state.reload} />;
  if (!data) return <Skeleton className="h-[420px] rounded-[24px]" />;
  const videos = data.items.filter((i) => i.kind === "video");
  const patch = (it: AssetItem, p: Partial<AssetItem>) =>
    state.setData((d) => (d ? { ...d, items: d.items.map((x) => (x.kind === it.kind && x.ref === it.ref ? { ...x, ...p } : x)) } : d));

  return (
    <div className="space-y-5">
      <ImageGenCard onCreated={() => void state.reload()} />
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="font-semibold">Thư viện nhạc nền</p>
            <p className="text-sm text-muted">6 danh sách theo tâm trạng: nghe thử, nghe cùng giọng đọc, yêu thích, danh sách riêng, tải bài của bạn lên.</p>
          </div>
          <MusicLibraryButton label="Mở thư viện nhạc" />
        </div>
      </Card>
      <Card>
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
          <label className="relative block">
            <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden />
            <input aria-label="Tìm tài nguyên" className={`${fieldCls} pl-9`} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Tìm theo tên, nguồn, nhãn…" />
          </label>
          <button type="button" aria-pressed={fav} onClick={() => setFav(!fav)} className={`inline-flex h-10 items-center justify-center gap-2 whitespace-nowrap rounded-full px-4 text-sm ${fav ? "bg-primary font-semibold text-on-accent" : "bg-surface-2"}`}>
            <Star size={15} aria-hidden /> Chỉ mục yêu thích
          </button>
        </div>
        <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Loại tài nguyên">
          {[{ id: "" as const, label: "Tất cả" }, ...data.kinds].map((k) => (
            <button
              key={k.id || "all"}
              type="button"
              aria-pressed={kind === k.id}
              onClick={() => setKind(k.id)}
              className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm ${kind === k.id ? "bg-primary font-semibold text-on-accent" : "bg-surface-2"}`}
            >
              {k.label} {k.id ? data.counts[k.id] : data.items.length}
            </button>
          ))}
        </div>
        {data.tags.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-1.5" role="group" aria-label="Lọc theo nhãn">
            {data.tags.map((t) => (
              <button key={t.tag} type="button" aria-pressed={tag === t.tag} onClick={() => setTag(tag === t.tag ? "" : t.tag)} className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs ${tag === t.tag ? "bg-primary text-on-accent" : "bg-surface-2 text-muted"}`}>
                #{t.tag} · {t.count}
              </button>
            ))}
          </div>
        )}
      </Card>
      {shown.length === 0 ? (
        <Card>
          <p className="text-sm text-muted">
            {data.items.length === 0
              ? "Chưa có tài nguyên nào. Video, ảnh sản phẩm, cảnh nền Pexels/Pixabay, nhạc nền và nhân vật bạn tạo sẽ tự xuất hiện ở đây."
              : "Không có tài nguyên nào khớp bộ lọc."}
          </p>
        </Card>
      ) : (
        <CardGrid label="Tài nguyên" min={230}>
          {shown.map((i) => (
            <AssetCard key={`${i.kind}:${i.ref}`} item={i} videos={videos} onChange={(p) => patch(i, p)} />
          ))}
        </CardGrid>
      )}
    </div>
  );
}
