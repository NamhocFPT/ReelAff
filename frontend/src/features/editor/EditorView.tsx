"use client";

import { Player, type PlayerRef } from "@remotion/player";
import { ReviewNhanh } from "@video/templates/ReviewNhanh/ReviewNhanh";
import { dimensions, durationInFrames, FPS, sceneTimeline } from "@video/templates/ReviewNhanh/schema";
import { ArrowLeft, CircleHelp, Download, Film, Gauge, Keyboard, MousePointerClick, Pause, Play } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { LoadError, PageSkeleton } from "@/components/ui/PageState";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/Toast";
import { BackgroundPicker } from "@/features/storyboard/BackgroundPicker";
import { ScriptScore } from "@/features/research/ScriptScore";
import { isBusy } from "@/features/storyboard/labels";
import { api, ApiError } from "@/lib/api";
import type { SceneEdit, Storyboard, VideoVersionItem } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { AdvancedPanel, AiCommandBar, HistoryControls, PresetPanel, SceneStyle, SubtitleFine, WordEditor } from "./EditorPro";
import { EditorTour, useTourSeen } from "./EditorTour";
import { Inspector, type EditorObject } from "./Inspector";
import { applyDrafts, type SceneDraft, withOrigin } from "./props";
import { type Clip, Timeline } from "./Timeline";
import { MusicLibraryButton } from "../music/MusicPicker";

const typing = (el: EventTarget | null) => el instanceof HTMLElement && (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.isContentEditable);

/** Trình chỉnh sửa video: xem trước (Remotion Player) + dòng thời gian + bảng chỉnh cảnh. */
export function EditorView({ videoId, pollMs = 3000 }: { videoId: number; pollMs?: number }) {
  const toast = useToast();
  const sb = useApi(() => api.storyboard(videoId), [videoId]);
  const [rev, setRev] = useState(0);
  const pr = useApi(() => api.editorProps(videoId), [videoId, rev]);
  const [selected, setSelected] = useState<number | null>(null);
  const [drafts, setDrafts] = useState<Record<number, SceneDraft>>({});
  const [pending, setPending] = useState(false);
  const [picking, setPicking] = useState(false);
  const [tour, setTour] = useState(false);
  const tourSeen = useTourSeen();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [activeObj, setActiveObj] = useState<EditorObject | null>(null);
  const [selectOnStage, setSelectOnStage] = useState(true);
  const [speedDraft, setSpeedDraft] = useState<number | null>(null);
  const playerRef = useRef<PlayerRef>(null);
  const presets = useApi(api.editorPresets);
  // Lịch sử phiên bản: ids từ cũ -> mới, index = phiên bản đang dùng (Hoàn tác / Làm lại)
  const [hist, setHist] = useState<{ ids: number[]; index: number }>({ ids: [], index: -1 });
  const histRef = useRef(hist);
  useEffect(() => {
    histRef.current = hist;
  }, [hist]);
  const [versions, setVersions] = useState<VideoVersionItem[]>([]);
  const refreshVersions = useCallback(() => api.versions(videoId).then(setVersions, () => undefined), [videoId]);
  useEffect(() => {
    let off = false;
    api
      .saveVersion(videoId, "Mở trình chỉnh sửa")
      .then((v) => api.versions(videoId).then((list) => ({ v, list })))
      .then(({ v, list }) => {
        if (off) return;
        setVersions(list);
        const ids = list.map((x) => x.id).reverse();
        setHist({ ids, index: ids.indexOf(v.id) });
      })
      .catch(() => undefined);
    return () => {
      off = true;
    };
  }, [videoId]);

  const data = sb.data;
  const scenes = useMemo(() => data?.scenes ?? [], [data]);
  const sel = scenes.find((s) => s.id === selected) ?? scenes[0];
  const index = sel ? scenes.indexOf(sel) : -1;
  const video = data?.video;
  const working = !!video && (video.status === "rendering" || !!video.rebuild_pending || scenes.some((s) => isBusy(s.status)));
  const locked = working || pending || !!(video && !["draft", "failed", "pending_review", "rejected"].includes(video.status));

  const apply = useCallback(
    (d: Storyboard) => {
      sb.setData(() => d);
      setRev((r) => r + 1);
    },
    [sb],
  );

  // Đang tạo lại / dựng: hỏi lại tiến độ, xong thì tải lại khung xem trước.
  useEffect(() => {
    if (!working) return;
    const t = setInterval(() => {
      api.storyboard(videoId).then((d) => {
        const still = d.video.status === "rendering" || d.video.rebuild_pending || d.scenes.some((s) => isBusy(s.status));
        sb.setData(() => d);
        if (!still) {
          setRev((r) => r + 1);
          if (d.video.status === "pending_review") toast({ kind: "success", title: "Đã dựng lại video", body: "Video về Chờ duyệt, xem lại rồi duyệt trong Hàng đợi đăng." });
        }
      }, () => undefined);
    }, pollMs);
    return () => clearInterval(t);
  }, [working, videoId, pollMs, sb, toast]);

  const run = useCallback(
    async (fn: () => Promise<Storyboard>, success?: string) => {
      setPending(true);
      try {
        apply(await fn());
        if (success) toast({ kind: "success", title: success });
        return true;
      } catch (e) {
        toast({ kind: "error", title: e instanceof ApiError ? e.message : "Có lỗi xảy ra" });
        if (e instanceof ApiError && e.status === 409) void sb.reload();
        return false;
      } finally {
        setPending(false);
      }
    },
    [apply, toast, sb],
  );

  /** Tự lưu một phiên bản sau mỗi thay đổi (để Hoàn tác / Lịch sử). */
  const snapshot = useCallback(
    async (label: string) => {
      const h = histRef.current;
      const after = h.index >= 0 && h.index < h.ids.length - 1 ? h.ids[h.index] : undefined;
      try {
        const v = await api.saveVersion(videoId, label, after);
        setHist((cur) => {
          const base = after !== undefined ? cur.ids.slice(0, cur.index + 1) : cur.ids;
          const ids = base.includes(v.id) ? base : [...base, v.id];
          return { ids, index: ids.indexOf(v.id) };
        });
        void refreshVersions();
      } catch {
        /* lưu phiên bản lỗi không chặn việc sửa */
      }
    },
    [videoId, refreshVersions],
  );

  const runLogged = useCallback(
    async (fn: () => Promise<unknown>, label: string) => {
      const ok = await run(fn as () => Promise<Storyboard>, label);
      if (ok) await snapshot(label);
      return ok;
    },
    [run, snapshot],
  );

  const restore = useCallback(
    async (id: number, index?: number) => {
      const ok = await run(() => api.restoreVersion(videoId, id), "Đã khôi phục");
      if (ok)
        setHist((cur) => {
          const i = index ?? cur.ids.indexOf(id);
          return i >= 0 ? { ...cur, index: i } : cur;
        });
    },
    [run, videoId],
  );
  const undo = useCallback(() => {
    const h = histRef.current;
    if (h.index > 0) void restore(h.ids[h.index - 1], h.index - 1);
  }, [restore]);
  const redo = useCallback(() => {
    const h = histRef.current;
    if (h.index >= 0 && h.index < h.ids.length - 1) void restore(h.ids[h.index + 1], h.index + 1);
  }, [restore]);

  const save = useCallback(
    async (id: number, edit: SceneEdit) => {
      const n = scenes.findIndex((s) => s.id === id) + 1;
      const ok = await runLogged(() => api.updateScene(id, edit), `Sửa cảnh ${n}`);
      if (ok)
        setDrafts((d) => {
          // chỉ bỏ phần vừa lưu; phần khác đang gõ dở (vd lời đọc) vẫn giữ
          const cur = { ...(d[id] ?? {}) } as Record<string, unknown>;
          for (const k of Object.keys(edit)) delete cur[k];
          const rest = { ...d };
          if (Object.keys(cur).length) rest[id] = cur as SceneDraft;
          else delete rest[id];
          return rest;
        });
    },
    [runLogged, scenes],
  );

  // Tự lưu: chữ trên màn hình / thời lượng / nhãn dán lưu sau 1,5 giây ngừng gõ (lời đọc lưu khi rời ô)
  useEffect(() => {
    const entries = Object.entries(drafts).filter(([, d]) => d.caption != null || d.duration != null || d.stickers != null);
    if (!entries.length || pending) return;
    const t = setTimeout(() => {
      for (const [id, d] of entries) {
        const edit: SceneEdit = {};
        if (d.caption != null) edit.caption = d.caption;
        if (d.duration != null) edit.duration = Math.round(d.duration * 10) / 10;
        if (d.stickers != null) edit.stickers = d.stickers;
        void save(Number(id), edit);
      }
    }, 1500);
    return () => clearTimeout(t);
  }, [drafts, pending, save]);

  const ids = useMemo(() => scenes.map((s) => s.id), [scenes]);
  const live = useMemo(() => {
    if (!pr.data || typeof window === "undefined") return null;
    // Props có thể cũ hơn danh sách cảnh vài trăm ms sau khi đổi thứ tự: chỉ ghép nháp khi khớp số cảnh.
    const p = withOrigin(pr.data, window.location.origin);
    return p.scenes?.length === ids.length ? applyDrafts(p, ids, drafts) : p;
  }, [pr.data, ids, drafts]);

  const clips: Clip[] = useMemo(() => {
    if (!live?.scenes || live.scenes.length !== scenes.length) return scenes.map((s, i, a) => ({ scene: s, start: a.slice(0, i).reduce((t, x) => t + x.effective_duration, 0), duration: s.effective_duration }));
    return sceneTimeline(live.scenes).map((t, i) => ({ scene: scenes[i], start: t.start, duration: t.end - t.start }));
  }, [live, scenes]);

  const select = useCallback(
    (id: number) => {
      setSelected(id);
      const c = clips.find((x) => x.scene.id === id);
      if (c) playerRef.current?.seekTo(Math.round(c.start * FPS) + 1);
    },
    [clips],
  );

  const action = useCallback(
    async (a: "duplicate" | "split" | "merge" | "delete" | "left" | "right" | "clear-bg") => {
      if (!sel || !video) return;
      if (a === "delete") return setConfirmDelete(true);
      if (a === "left" || a === "right") {
        const next = [...ids];
        const j = index + (a === "left" ? -1 : 1);
        [next[index], next[j]] = [next[j], next[index]];
        return void runLogged(() => api.reorderScenes(video.id, next), "Đổi thứ tự cảnh");
      }
      const fns = {
        duplicate: () => api.duplicateScene(sel.id),
        split: () => api.splitScene(sel.id),
        merge: () => api.mergeNext(sel.id),
        "clear-bg": () => api.clearBackground(sel.id),
      } as const;
      const label = { duplicate: "Đã nhân bản cảnh", split: "Đã tách đôi cảnh", merge: "Đã gộp với cảnh sau", "clear-bg": "Đã bỏ cảnh nền" }[a];
      await runLogged(fns[a], label);
      if (a === "duplicate" && sel) setSelected(null);
    },
    [sel, video, ids, index, runLogged],
  );

  // Phím tắt
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (typing(e.target) || picking || confirmDelete) return;
      if ((e.ctrlKey || e.metaKey) && (e.key.toLowerCase() === "z" || e.key.toLowerCase() === "y")) {
        e.preventDefault();
        if (locked) return;
        if (e.key.toLowerCase() === "y" || e.shiftKey) redo();
        else undo();
        return;
      }
      if (e.code === "Space") {
        e.preventDefault();
        playerRef.current?.toggle();
      } else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && !e.altKey && index >= 0) {
        const j = index + (e.key === "ArrowLeft" ? -1 : 1);
        if (scenes[j]) select(scenes[j].id);
      } else if (e.key.toLowerCase() === "d" && (e.ctrlKey || e.metaKey) && !locked) {
        e.preventDefault();
        void action("duplicate");
      } else if (e.key === "Delete" && !locked && scenes.length > 1) {
        setConfirmDelete(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, scenes, select, action, locked, picking, confirmDelete, undo, redo]);

  useEffect(() => {
    const p = playerRef.current;
    if (!p) return;
    const on = () => setPlaying(true);
    const off = () => setPlaying(false);
    p.addEventListener("play", on);
    p.addEventListener("pause", off);
    p.addEventListener("ended", off);
    return () => {
      p.removeEventListener("play", on);
      p.removeEventListener("pause", off);
      p.removeEventListener("ended", off);
    };
  }, [live]);

  if (sb.error) return <LoadError error={sb.error} onRetry={sb.reload} />;
  if (!data || !video) return <PageSkeleton />;

  const { width, height } = dimensions(video.aspect);
  const changed = !(video.status === "pending_review" && video.render_url);
  const done = scenes.filter((s) => s.status === "done").length;
  const savedSpeed = video.speech_rate ?? 1;
  const speed = speedDraft ?? savedSpeed;
  const totalSec = clips.reduce((sum, c) => sum + c.duration, 0);
  const selStickers = sel ? (drafts[sel.id]?.stickers ?? sel.stickers) : [];
  const objLabel =
    activeObj?.kind === "caption"
      ? "Chữ trên màn hình"
      : activeObj?.kind === "character"
        ? "Nhân vật & tư thế"
        : activeObj?.kind === "subtitle"
          ? "Phụ đề karaoke"
          : activeObj?.kind === "sticker" && activeObj.stickerIndex != null
            ? `Nhãn dán #${activeObj.stickerIndex + 1}`
            : null;

  return (
    <div className="space-y-4">
      <EditorTour open={tour || !tourSeen} onClose={() => setTour(false)} />
      <div className="flex flex-wrap items-center gap-3">
        <Link href={`/videos/${video.id}`} className="inline-flex items-center gap-1 text-sm text-muted hover:text-text">
          <ArrowLeft size={14} /> Phân cảnh
        </Link>
        <h2 className="min-w-0 flex-1 truncate text-lg font-semibold">{video.title}</h2>
        <StatusBadge status={video.status} />
        {video.render_url && video.status === "pending_review" && (
          <a href={video.download_url ?? video.render_url} className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-4 py-2 text-sm hover:brightness-125">
            <Download size={14} /> Tải video
          </a>
        )}
        <HistoryControls
          canUndo={hist.index > 0}
          canRedo={hist.index >= 0 && hist.index < hist.ids.length - 1}
          onUndo={undo}
          onRedo={redo}
          versions={versions}
          currentId={hist.ids[hist.index] ?? null}
          onRestore={(id) => void restore(id)}
          disabled={locked}
        />
        <button type="button" aria-label="Hướng dẫn nhanh" title="Hướng dẫn nhanh" onClick={() => setTour(true)} className="rounded-full bg-surface-2 p-2 hover:text-primary">
          <CircleHelp size={16} aria-hidden />
        </button>
        <span data-tour="rebuild" className="inline-flex">
          <Button variant="primary" disabled={locked || !changed} onClick={() => void run(() => api.rebuild(video.id), "Đang dựng lại: chỉ tạo lại cảnh đã đổi")}>
            <Film size={16} /> Lưu &amp; dựng lại
          </Button>
        </span>
      </div>

      {working && (
        <p role="status" className="rounded-2xl bg-amber/10 px-4 py-3 text-sm">
          {video.status === "rendering" ? "Remotion đang dựng video cuối…" : `Đang tạo lại cảnh đã đổi (${done}/${scenes.length} cảnh xong), xong sẽ tự dựng video. Cảnh không đổi giữ nguyên.`}
        </p>
      )}
      {!working && changed && video.status === "draft" && (
        <p className="rounded-2xl bg-primary/10 px-4 py-3 text-sm">Có thay đổi chưa dựng. Bấm “Lưu &amp; dựng lại” khi sửa xong — video về Chờ duyệt, không tự đăng.</p>
      )}

      <AiCommandBar videoId={video.id} disabled={locked} onApplied={runLogged} />
      <details className="rounded-2xl border border-border bg-surface px-4 py-3">
        <summary className="cursor-pointer text-sm font-semibold">Chấm điểm kịch bản bằng AI</summary>
        <ScriptScore className="mt-3" script={scenes.map((s) => s.narration).join("\n")} title={video.title ?? ""} />
      </details>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(260px,380px)_1fr]">
        <div className="space-y-2 lg:sticky lg:top-4 lg:self-start">
          <div className="relative mx-auto w-full max-w-[380px] overflow-hidden rounded-3xl bg-black" data-testid="editor-player" data-tour="player">
            {live ? (
              <>
                <Player
                  ref={playerRef}
                  component={ReviewNhanh}
                  inputProps={live}
                  durationInFrames={Math.max(1, durationInFrames(live))}
                  fps={FPS}
                  playbackRate={speed}
                  compositionWidth={width}
                  compositionHeight={height}
                  style={{ width: "100%", aspectRatio: `${width} / ${height}` }}
                  controls
                  acknowledgeRemotionLicense
                />
                {selectOnStage && sel && (
                  <div className="pointer-events-none absolute inset-x-0 top-0 bottom-12 z-10" aria-label="Chọn đối tượng trên khung hình">
                    <button
                      type="button"
                      aria-label="Chọn chữ trên màn hình"
                      title="Bấm để sửa chữ trên màn hình"
                      onClick={() => setActiveObj({ kind: "caption" })}
                      className={`pointer-events-auto absolute top-[4%] right-[6%] left-[6%] h-[18%] rounded-xl border transition ${
                        activeObj?.kind === "caption" ? "border-primary bg-primary/10 ring-2 ring-primary/60" : "border-transparent hover:border-primary/60 hover:bg-primary/5"
                      }`}
                    />
                    <button
                      type="button"
                      aria-label="Chọn nhân vật và tư thế"
                      title="Bấm để sửa tư thế & hoạt cảnh nhân vật"
                      onClick={() => setActiveObj({ kind: "character" })}
                      className={`pointer-events-auto absolute top-[24%] right-[18%] left-[18%] h-[44%] rounded-2xl border transition ${
                        activeObj?.kind === "character" ? "border-primary bg-primary/10 ring-2 ring-primary/60" : "border-transparent hover:border-primary/60 hover:bg-primary/5"
                      }`}
                    />
                    <button
                      type="button"
                      aria-label="Chọn phụ đề"
                      title="Bấm để chỉnh kiểu phụ đề"
                      onClick={() => setActiveObj({ kind: "subtitle" })}
                      className={`pointer-events-auto absolute right-[6%] bottom-[2%] left-[6%] h-[16%] rounded-xl border transition ${
                        activeObj?.kind === "subtitle" ? "border-primary bg-primary/10 ring-2 ring-primary/60" : "border-transparent hover:border-primary/60 hover:bg-primary/5"
                      }`}
                    />
                    {selStickers.map((st, idx) => (
                      <button
                        key={idx}
                        type="button"
                        aria-label={`Chọn nhãn dán ${idx + 1}: ${st.text}`}
                        title={`Bấm để sửa nhãn dán “${st.text}”`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setActiveObj({ kind: "sticker", stickerIndex: idx });
                        }}
                        style={{ left: `${st.x}%`, top: `${st.y}%`, transform: "translate(-50%, -50%)" }}
                        className={`pointer-events-auto absolute rounded-xl border px-3 py-1.5 text-[10px] font-semibold transition ${
                          activeObj?.kind === "sticker" && activeObj.stickerIndex === idx
                            ? "border-primary bg-primary/20 text-white ring-2 ring-primary"
                            : "border-primary/40 bg-black/20 text-transparent hover:border-primary hover:bg-black/40 hover:text-white"
                        }`}
                      >
                        {st.text}
                      </button>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <div className="flex items-center justify-center text-sm text-muted" style={{ aspectRatio: `${width} / ${height}` }}>
                Đang tải xem trước…
              </div>
            )}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 text-xs text-muted">
            <button type="button" onClick={() => playerRef.current?.toggle()} className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-3 py-1 text-text">
              {playing ? <Pause size={12} /> : <Play size={12} />} {playing ? "Dừng" : "Phát"}
            </button>
            <button
              type="button"
              onClick={() => setSelectOnStage((v) => !v)}
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 ${selectOnStage ? "bg-primary/15 font-medium text-primary" : "bg-surface-2 text-text"}`}
              title="Bấm trực tiếp chữ, nhân vật, phụ đề hoặc nhãn dán trên video để chọn sửa"
            >
              <MousePointerClick size={12} /> {selectOnStage ? "Đang bật chọn trên hình" : "Bật chọn trên hình"}
            </button>
          </div>
          {objLabel && (
            <div className="flex items-center justify-between gap-2 rounded-2xl border border-primary/30 bg-primary/10 px-3 py-1.5 text-xs">
              <span>
                Đang chọn: <strong>{objLabel}</strong>
              </span>
              <button type="button" onClick={() => setActiveObj(null)} className="text-primary hover:underline">
                Bỏ chọn
              </button>
            </div>
          )}
          <div className="space-y-2 rounded-2xl border border-border bg-surface p-3 text-xs" aria-label="Tốc độ video">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-text">
                <Gauge size={14} className="text-primary" /> Tốc độ video (CapCut)
              </span>
              <span className="tabular-nums text-muted">
                {speed.toFixed(2).replace(/\.?0+$/, "")}x · ~{(totalSec / Math.max(0.5, speed)).toFixed(1)}s
              </span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[0.75, 1, 1.25, 1.5, 1.75, 2].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setSpeedDraft(r)}
                  className={`rounded-full px-2.5 py-1 text-xs tabular-nums transition ${Math.abs(speed - r) < 0.01 ? "bg-primary font-semibold text-on-accent" : "bg-surface-2 hover:text-primary"}`}
                >
                  {r}x
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <input
                aria-label="Thanh tốc độ video"
                type="range"
                min={0.5}
                max={2}
                step={0.05}
                value={speed}
                onChange={(e) => setSpeedDraft(Number(e.target.value))}
                className="min-w-0 flex-1"
              />
              {Math.abs(speed - savedSpeed) > 0.01 && (
                <Button
                  disabled={locked}
                  onClick={() =>
                    void runLogged(() => api.updateVideo(video.id, { speech_rate: speed }), `Tốc độ ${speed}x`).then((ok) => {
                      if (ok) setSpeedDraft(null);
                    })
                  }
                >
                  Áp dụng {speed}x
                </Button>
              )}
            </div>
          </div>
          <p className="flex items-center justify-center gap-1 text-center text-[11px] text-muted">
            <Keyboard size={12} className="shrink-0" /> Space phát/dừng · ←/→ chọn cảnh · Ctrl+Z hoàn tác · Ctrl+D nhân bản · Delete xoá
          </p>
        </div>

        {sel && (
          <div data-tour="inspector" className="min-w-0">
          <Inspector
            key={sel.id}
            scene={sel}
            index={index}
            count={scenes.length}
            draft={drafts[sel.id] ?? {}}
            templates={data.templates}
            disabled={locked}
            hostName={video.host_name}
            hostSpecies={video.host_species}
            hostRig={video.host_rig}
            look={video.look}
            activeObj={activeObj}
            onDraft={(d) => setDrafts((all) => ({ ...all, [sel.id]: d }))}
            onSave={(edit) => void save(sel.id, edit)}
            onAction={(a) => void action(a)}
            onPickBackground={() => setPicking(true)}
            extra={
              <>
                <SceneStyle scene={sel} presets={presets.data} disabled={locked} onSave={(edit) => void save(sel.id, edit)} />
                <AdvancedPanel hint="Kiểu chữ chi tiết, sửa phụ đề từng chữ, cắt một đoạn giữa cảnh">
                  <SubtitleFine key={`fine-${sel.id}`} scene={sel} disabled={locked} onSave={(edit) => void save(sel.id, edit)} />
                  <WordEditor key={`${sel.id}-${sel.audio_url}-${JSON.stringify(sel.words ?? []).length}`} scene={sel} disabled={locked} onRun={runLogged} />
                </AdvancedPanel>
              </>
            }
          />
          </div>
        )}
      </div>

      <PresetPanel videoId={video.id} disabled={locked} onRun={runLogged} />

      <div data-tour="timeline">
      <Timeline
        clips={clips}
        selectedId={sel?.id ?? null}
        onSelect={select}
        onReorder={(next) => void runLogged(() => api.reorderScenes(video.id, next), "Đổi thứ tự cảnh")}
        playerRef={playerRef}
        disabled={locked}
        music={{
          name: video.music_name ?? "",
          volume: video.music_volume ?? 0.15,
          onUpload: (f) => void runLogged(() => api.uploadMusic(video.id, f), "Thêm nhạc nền"),
          onVolume: (v) => void run(() => api.setMusicVolume(video.id, v)),
          onRemove: () => void runLogged(() => api.deleteMusic(video.id), "Bỏ nhạc nền"),
          credit: video.music_credit ?? "",
          library: (
            <MusicLibraryButton
              videoId={video.id}
              currentId={video.music_track_id ?? null}
              voice={video.voice ?? undefined}
              disabled={locked}
              label={video.music_name ? "Đổi bài" : "Chọn từ thư viện nhạc"}
              onUsed={() => void run(() => api.storyboard(video.id), "Đã đổi nhạc nền")}
            />
          ),
        }}
      />
      </div>

      {picking && sel && (
        <BackgroundPicker
          sceneId={sel.id}
          onClose={() => setPicking(false)}
          onPick={async (item, query) => {
            if (await runLogged(() => api.pickBackground(sel.id, item, query), "Đặt cảnh nền")) setPicking(false);
          }}
        />
      )}
      <ConfirmDialog
        open={confirmDelete}
        title={`Xoá cảnh ${index + 1}?`}
        confirmLabel="Xoá cảnh"
        danger
        busy={pending}
        onCancel={() => setConfirmDelete(false)}
        onConfirm={() => {
          setConfirmDelete(false);
          if (sel) void runLogged(() => api.deleteScene(sel.id), `Xoá cảnh ${index + 1}`).then(() => setSelected(null));
        }}
      >
        Lời đọc, giọng và nhãn dán của cảnh này sẽ mất. Các cảnh khác giữ nguyên.
      </ConfirmDialog>
    </div>
  );
}
