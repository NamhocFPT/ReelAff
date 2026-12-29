"use client";

import { Ban, ListPlus, Mic, Music2, Pause, Play, Star, Upload, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { api, ApiError } from "@/lib/api";
import type { MusicLibrary, MusicListId, MusicTrack } from "@/lib/types";

import { nowPlaying, play, stopAll, subscribe } from "../voices/player";

function usePlaying() {
  return useSyncExternalStore(subscribe, nowPlaying, () => null);
}

function mmss(s: number) {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.round(s % 60)).padStart(2, "0")}`;
}

function licenceLabel(t: MusicTrack) {
  if (t.source === "generated") return "Tự tạo bằng mã · không cần ghi công";
  if (t.source === "upload") return "Bài của bạn · bạn đã xác nhận có quyền dùng";
  return t.needs_credit ? `${t.license_name} · tự ghi công khi đăng` : t.license_name;
}

type Tab = MusicListId | "fav" | `my-${number}`;

/** Thư viện nhạc nền: 6 danh sách theo tâm trạng, nghe thử, nghe cùng giọng đọc, yêu thích,
 * "không dùng bài này nữa", danh sách riêng, tải bài của bạn lên. */
export function MusicPickerDialog({
  open,
  onClose,
  videoId,
  currentId,
  voice,
  onUsed,
}: {
  open: boolean;
  onClose: () => void;
  /** Mở từ một video: có nút "Dùng bài này" và "Bỏ nhạc". */
  videoId?: number;
  currentId?: number | null;
  /** Giọng của video, để nghe nhạc cùng giọng đọc. */
  voice?: string;
  onUsed?: () => void;
}) {
  const [lib, setLib] = useState<MusicLibrary | null>(null);
  const [tab, setTab] = useState<Tab>("ke_chuyen");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [newList, setNewList] = useState("");
  const playing = usePlaying();
  const alive = useRef(false);
  const closeRef = useRef<HTMLButtonElement>(null);

  const load = useCallback(() => api.musicLibrary().then(setLib, (e) => setError(e instanceof ApiError ? e.message : "Không tải được thư viện nhạc")), []);

  useEffect(() => {
    if (!open) return;
    alive.current = true;
    setError("");
    void load();
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => {
      alive.current = false;
      window.removeEventListener("keydown", onKey);
      stopAll();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  function close() {
    stopAll();
    onClose();
  }

  function listen(t: MusicTrack) {
    const id = `music-${t.id}`;
    if (playing === id) return stopAll();
    if (t.url) play(id, t.url);
  }

  async function listenWithVoice(t: MusicTrack) {
    const id = `mix-${t.id}`;
    if (playing === id) return stopAll();
    setBusy((b) => ({ ...b, [id]: "Đang ghép với giọng đọc…" }));
    try {
      for (let i = 0; i < 60 && alive.current; i++) {
        const m = await api.musicMix(t.id, voice ?? "");
        if (m.status === "ready" && m.url) {
          if (alive.current) play(id, m.url);
          setBusy((b) => Object.fromEntries(Object.entries(b).filter(([k]) => k !== id)));
          return;
        }
        if (m.status === "error") throw new Error(m.error || "Không ghép được");
        await new Promise((r) => setTimeout(r, 1000));
      }
    } catch (e) {
      setBusy((b) => ({ ...b, [id]: e instanceof Error ? e.message : "Không ghép được" }));
    }
  }

  async function pref(t: MusicTrack, p: { favorite?: boolean; banned?: boolean }) {
    await api.musicPref(t.id, p).catch(() => undefined);
    void load();
  }

  async function use(trackId: number | null) {
    if (!videoId) return;
    try {
      await api.useMusicTrack(videoId, trackId);
      onUsed?.();
      close();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Không đổi được nhạc");
    }
  }

  async function addToList(listId: number, trackId: number) {
    const m = lib?.my_lists.find((x) => x.id === listId);
    if (!m || m.track_ids.includes(trackId)) return;
    await api.updateMusicList(m.id, m.name, [...m.track_ids, trackId]).catch(() => undefined);
    void load();
  }

  async function removeFromList(listId: number, trackId: number) {
    const m = lib?.my_lists.find((x) => x.id === listId);
    if (!m) return;
    await api.updateMusicList(m.id, m.name, m.track_ids.filter((i) => i !== trackId)).catch(() => undefined);
    void load();
  }

  async function createList() {
    const name = newList.trim();
    if (!name) return;
    try {
      const m = await api.createMusicList(name, []);
      setNewList("");
      await load();
      setTab(`my-${m.id}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Không tạo được danh sách");
    }
  }

  if (!open || typeof document === "undefined") return null;

  const myListId = tab.startsWith("my-") ? Number(tab.slice(3)) : null;
  const myList = myListId != null ? lib?.my_lists.find((m) => m.id === myListId) : undefined;
  const tracks = (lib?.tracks ?? []).filter((t) => (tab === "fav" ? t.favorite : myList ? myList.track_ids.includes(t.id) : t.list_id === tab));

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center p-0 sm:items-center sm:p-4">
      <button type="button" aria-label="Đóng" className="absolute inset-0 bg-black/60" onClick={close} tabIndex={-1} />
      <div role="dialog" aria-modal="true" aria-labelledby="music-title" className="relative flex max-h-[92dvh] w-full max-w-2xl flex-col rounded-t-[24px] bg-surface shadow-2xl sm:rounded-[24px]">
        <div className="flex items-center gap-3 border-b border-border px-5 py-4">
          <Music2 size={18} className="text-primary" aria-hidden />
          <h2 id="music-title" className="min-w-0 flex-1 text-lg font-semibold">
            Thư viện nhạc nền
          </h2>
          <button ref={closeRef} type="button" onClick={close} aria-label="Đóng thư viện nhạc" className="grid size-9 place-items-center rounded-full hover:bg-surface-2">
            <X size={18} />
          </button>
        </div>

        <div className="border-b border-border px-5 py-3">
          <div role="tablist" aria-label="Danh sách nhạc" className="flex flex-wrap gap-2">
            {(lib?.lists ?? []).map((l) => (
              <button
                key={l.id}
                role="tab"
                aria-selected={tab === l.id}
                type="button"
                onClick={() => setTab(l.id)}
                className={`rounded-full px-3 py-1.5 text-sm ${tab === l.id ? "bg-primary font-semibold text-on-accent" : "bg-surface-2"}`}
              >
                {l.label} <span className="opacity-70">({l.count})</span>
              </button>
            ))}
            <button role="tab" aria-selected={tab === "fav"} type="button" onClick={() => setTab("fav")} className={`rounded-full px-3 py-1.5 text-sm ${tab === "fav" ? "bg-primary font-semibold text-on-accent" : "bg-surface-2"}`}>
              ★ Yêu thích
            </button>
            {(lib?.my_lists ?? []).map((m) => (
              <button
                key={m.id}
                role="tab"
                aria-selected={tab === `my-${m.id}`}
                type="button"
                onClick={() => setTab(`my-${m.id}`)}
                className={`rounded-full px-3 py-1.5 text-sm ${tab === `my-${m.id}` ? "bg-primary font-semibold text-on-accent" : "bg-surface-2"}`}
              >
                {m.name} <span className="opacity-70">({m.track_ids.length})</span>
              </button>
            ))}
          </div>
        </div>

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {error && <p className="text-sm text-danger" role="alert">{error}</p>}
          {lib && (
            <label className="flex items-start gap-2 text-sm">
              <input
                type="checkbox"
                className="mt-1"
                checked={lib.auto_music}
                onChange={async (e) => {
                  await api.musicSettings(e.target.checked).catch(() => undefined);
                  void load();
                }}
              />
              <span>
                Tự chọn nhạc nền cho video mới theo nội dung
                <span className="block text-xs text-muted">Chuyện nghiêm túc (chiến tranh, lịch sử, mất mát) không bao giờ dùng nhạc vui. Video đã có không bị đổi nhạc.</span>
              </span>
            </label>
          )}

          {lib && !tracks.length && (
            <p className="rounded-2xl bg-surface-2 p-4 text-sm text-muted">
              {tab === "fav" ? "Chưa có bài yêu thích. Bấm ngôi sao ở một bài để thêm." : myList ? "Danh sách trống. Vào một danh sách khác, chọn “Thêm vào” ở bài bạn muốn." : "Danh sách này đang trống. Thư viện đang tạo nhạc, mở lại sau vài giây."}
            </p>
          )}

          <ul className="space-y-2" aria-label="Các bài nhạc">
            {tracks.map((t) => {
              const on = playing === `music-${t.id}`;
              const mixOn = playing === `mix-${t.id}`;
              const isCur = currentId === t.id;
              return (
                <li key={t.id} className={`rounded-2xl border p-3 ${isCur ? "border-primary bg-primary/8" : "border-border"} ${t.banned ? "opacity-60" : ""}`}>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      aria-pressed={on}
                      disabled={!t.url}
                      aria-label={on ? `Dừng bài ${t.title}` : `Nghe thử bài ${t.title}`}
                      onClick={() => listen(t)}
                      className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-2 hover:brightness-110 disabled:opacity-50"
                    >
                      {on ? <Pause size={16} /> : <Play size={16} />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">
                        {t.title}
                        {isCur && <span className="ml-2 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-muted">đang dùng</span>}
                        {t.banned && <span className="ml-2 rounded-full bg-surface-2 px-2 py-0.5 text-[11px] text-muted">không dùng nữa</span>}
                      </p>
                      <p className="text-xs text-muted">
                        {[t.artist, mmss(t.duration), t.bpm ? `${t.bpm} BPM` : ""].filter(Boolean).join(" · ")}
                      </p>
                      <p className="text-xs text-muted">{t.problem || licenceLabel(t)}</p>
                    </div>
                    <button
                      type="button"
                      aria-pressed={t.favorite}
                      aria-label={t.favorite ? `Bỏ yêu thích bài ${t.title}` : `Yêu thích bài ${t.title}`}
                      onClick={() => void pref(t, { favorite: !t.favorite })}
                      className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-surface-2"
                    >
                      <Star size={16} className={t.favorite ? "fill-amber text-amber" : "text-muted"} />
                    </button>
                  </div>
                  <div className="mt-2 flex flex-wrap items-center gap-2 pl-13 text-xs">
                    <button type="button" disabled={!t.usable} onClick={() => void listenWithVoice(t)} className="inline-flex h-8 items-center gap-1 rounded-full bg-surface-2 px-3 disabled:opacity-50">
                      {mixOn ? <Pause size={12} /> : <Mic size={12} />} {mixOn ? "Dừng" : "Nghe cùng giọng đọc"}
                    </button>
                    <button type="button" aria-pressed={t.banned} onClick={() => void pref(t, { banned: !t.banned })} className="inline-flex h-8 items-center gap-1 rounded-full bg-surface-2 px-3">
                      <Ban size={12} /> {t.banned ? "Dùng lại bài này" : "Không dùng bài này nữa"}
                    </button>
                    {myList ? (
                      <button type="button" onClick={() => void removeFromList(myList.id, t.id)} className="inline-flex h-8 items-center gap-1 rounded-full bg-surface-2 px-3">
                        Bỏ khỏi “{myList.name}”
                      </button>
                    ) : (
                      !!lib?.my_lists.length && (
                        <label className="inline-flex h-8 items-center gap-1 rounded-full bg-surface-2 px-3">
                          <ListPlus size={12} aria-hidden />
                          <select
                            aria-label={`Thêm bài ${t.title} vào danh sách của bạn`}
                            value=""
                            onChange={(e) => e.target.value && void addToList(Number(e.target.value), t.id)}
                            className="bg-transparent outline-none"
                          >
                            <option value="">Thêm vào…</option>
                            {lib.my_lists.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.name}
                              </option>
                            ))}
                          </select>
                        </label>
                      )
                    )}
                    {videoId && !isCur && (
                      <button type="button" disabled={!t.usable} onClick={() => void use(t.id)} className="ml-auto inline-flex h-8 items-center rounded-full bg-primary px-3 font-semibold text-on-accent disabled:opacity-50">
                        Dùng bài này
                      </button>
                    )}
                  </div>
                  {busy[`mix-${t.id}`] && <p className="mt-1 pl-13 text-xs text-muted" role="status">{busy[`mix-${t.id}`]}</p>}
                  {t.needs_credit && t.credit_text && <p className="mt-1 pl-13 text-[11px] text-muted">Ghi công tự thêm vào mô tả: {t.credit_text}</p>}
                </li>
              );
            })}
          </ul>

          <details className="rounded-2xl border border-border p-3">
            <summary className="cursor-pointer text-sm font-medium">Tạo danh sách của bạn</summary>
            <div className="mt-2 flex flex-wrap gap-2">
              <input
                value={newList}
                onChange={(e) => setNewList(e.target.value.slice(0, 60))}
                aria-label="Tên danh sách mới"
                placeholder="Ví dụ: Nhạc kênh lịch sử"
                className="h-9 min-w-0 flex-1 rounded-full border border-border bg-surface-2 px-3 text-sm"
              />
              <button type="button" disabled={!newList.trim()} onClick={() => void createList()} className="h-9 rounded-full bg-surface-2 px-4 text-sm disabled:opacity-50">
                Tạo
              </button>
            </div>
          </details>

          <UploadTrack
            busy={uploading}
            onUpload={async (file, meta) => {
              setUploading(true);
              setError("");
              try {
                const t = await api.uploadMusicTrack(file, meta);
                await load();
                setTab(t.list_id);
              } catch (e) {
                setError(e instanceof ApiError ? e.message : "Không tải được bài lên");
              } finally {
                setUploading(false);
              }
            }}
          />
        </div>

        {videoId && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border px-5 py-3">
            {currentId != null && (
              <button type="button" onClick={() => void use(null)} className="rounded-full bg-surface-2 px-4 py-2 text-sm">
                Bỏ nhạc nền
              </button>
            )}
            <button type="button" onClick={close} className="rounded-full bg-surface-2 px-4 py-2 text-sm">
              Đóng
            </button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}

function UploadTrack({
  busy,
  onUpload,
}: {
  busy: boolean;
  onUpload: (file: File, meta: { title: string; list_id: MusicListId; rights: boolean; artist?: string; source_url?: string }) => Promise<void>;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [listId, setListId] = useState<MusicListId>("nhe_nhang");
  const [rights, setRights] = useState(false);
  const [source, setSource] = useState("");
  return (
    <details className="rounded-2xl border border-border p-3">
      <summary className="cursor-pointer text-sm font-medium">Tải bài của bạn lên</summary>
      <div className="mt-3 space-y-3 text-sm">
        <p className="rounded-xl bg-surface-2 p-3 text-xs text-muted">
          Chỉ tải bài bạn có quyền dùng cho cả Facebook và TikTok. Nhạc từ Thư viện nhạc TikTok hay Meta Sound Collection không mang sang nền tảng khác được. Nhạc Pixabay: tự tải về rồi tải lên đây; bài có biểu tượng chiếc khiên đã đăng ký Content ID nên video có thể bị nhận diện bản quyền, nên tránh.
        </p>
        <label className="block space-y-1">
          <span className="font-medium">Tệp nhạc (MP3, WAV, M4A, OGG, tối đa 15 MB)</span>
          <input type="file" accept="audio/mpeg,audio/wav,audio/x-wav,audio/mp4,audio/x-m4a,audio/ogg,.mp3,.wav,.m4a,.ogg" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="block w-full text-sm" />
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="font-medium">Tên bài</span>
            <input value={title} onChange={(e) => setTitle(e.target.value.slice(0, 80))} className="h-9 w-full rounded-full border border-border bg-surface-2 px-3" />
          </label>
          <label className="block space-y-1">
            <span className="font-medium">Tâm trạng</span>
            <select value={listId} onChange={(e) => setListId(e.target.value as MusicListId)} className="h-9 w-full rounded-full border border-border bg-surface-2 px-3">
              <option value="ke_chuyen">Kể chuyện / lịch sử</option>
              <option value="hoi_hop">Hồi hộp</option>
              <option value="vui_nhon">Vui nhộn</option>
              <option value="nhe_nhang">Nhẹ nhàng</option>
              <option value="nang_dong">Năng động</option>
              <option value="trang_trong">Trang trọng</option>
            </select>
          </label>
        </div>
        <label className="block space-y-1">
          <span className="font-medium">Nguồn (không bắt buộc)</span>
          <input value={source} onChange={(e) => setSource(e.target.value.slice(0, 300))} placeholder="Đường dẫn trang bài nhạc" className="h-9 w-full rounded-full border border-border bg-surface-2 px-3" />
        </label>
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-1" checked={rights} onChange={(e) => setRights(e.target.checked)} />
          <span>Tôi có quyền dùng bài này trong video đăng Facebook và TikTok (kể cả video kiếm tiền).</span>
        </label>
        <button
          type="button"
          disabled={!file || !title.trim() || !rights || busy}
          onClick={() => file && void onUpload(file, { title: title.trim(), list_id: listId, rights, source_url: source.trim() || undefined }).then(() => { setFile(null); setTitle(""); setRights(false); setSource(""); })}
          className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 font-semibold text-on-accent disabled:opacity-50"
        >
          <Upload size={14} /> {busy ? "Đang tải lên…" : "Tải lên"}
        </button>
      </div>
    </details>
  );
}

/** Nút mở thư viện nhạc (dùng ở trình chỉnh sửa và Kho tài nguyên). */
export function MusicLibraryButton({ videoId, currentId, voice, onUsed, label = "Thư viện nhạc", disabled }: { videoId?: number; currentId?: number | null; voice?: string; onUsed?: () => void; label?: string; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" disabled={disabled} onClick={() => setOpen(true)} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-surface px-3 py-1 hover:brightness-125 disabled:opacity-50">
        <Music2 size={12} aria-hidden /> {label}
      </button>
      <MusicPickerDialog open={open} onClose={() => setOpen(false)} videoId={videoId} currentId={currentId} voice={voice} onUsed={onUsed} />
    </>
  );
}
