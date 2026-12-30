"use client";

import { ScriptCheckButton } from "@/features/rules/RulesPanel";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { VoiceField } from "@/features/voices/VoicePicker";
import { CheckCheck, Clapperboard, Download, Film, ImagePlus, Plus, Sparkles, TriangleAlert, Wand2 } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

import { Button, Card } from "@/components/ui/Card";
import { LoadError, PageSkeleton } from "@/components/ui/PageState";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { useToast } from "@/components/ui/Toast";
import { api, ApiError } from "@/lib/api";
import type { Aspect, Storyboard } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { VideoStepper } from "@/features/workflow/VideoStepper";

import { FreeVideoSettings } from "./FreeVideoSettings";
import { TikTokExport } from "./TikTokExport";
import { PostDraftCard } from "./PostDraftCard";
import { SceneCard, type SceneActions } from "./SceneCard";

const POLL_MS = 2000;
const ASPECTS: Aspect[] = ["9:16", "1:1", "16:9"];

function Progress({ data }: { data: Storyboard }) {
  const { done, scene_count, busy, failed } = data.summary;
  const pct = scene_count ? Math.round((done / scene_count) * 100) : 0;
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between text-sm">
        <span className="font-semibold" data-testid="progress">
          {done}/{scene_count} cảnh xong
        </span>
        <span className="text-xs text-muted">
          {busy ? `${busy} đang chạy` : ""}
          {busy && failed ? " · " : ""}
          {failed ? <span className="text-danger">{failed} lỗi</span> : ""}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Tiến độ tạo cảnh">
        <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function StoryboardView({ videoId, pollMs = POLL_MS }: { videoId: number; pollMs?: number }) {
  const resource = useApi(() => api.storyboard(videoId), [videoId]);
  const { data, error, loading, reload, setData } = resource;
  const toast = useToast();
  const [pending, setPending] = useState(false);

  const working = !!data && (data.summary.busy > 0 || data.video.status === "rendering");

  // Theo dõi tiến độ: hỏi lại máy chủ mỗi 2 giây khi còn cảnh đang chạy
  useEffect(() => {
    if (!working) return;
    const t = setInterval(() => {
      api.storyboard(videoId).then(
        (d) => setData(() => d),
        () => undefined,
      );
    }, pollMs);
    return () => clearInterval(t);
  }, [working, videoId, pollMs, setData]);

  const [voiceAsk, setVoiceAsk] = useState<{ voice: string; scenes: number } | null>(null);
  const askVoice = async (voice: string) => {
    const vid = data?.video.id;
    if (!vid || voice === data?.video.voice) return;
    const n = await api.voiceReread(vid, voice).then((r) => r.scenes, () => 0);
    if (n > 0) setVoiceAsk({ voice, scenes: n });
    else void run(() => api.updateVideo(vid, { voice }), "Đã đổi giọng");
  };
  const run = useCallback(
    async (fn: () => Promise<Storyboard>, success?: string) => {
      setPending(true);
      try {
        const d = await fn();
        setData(() => d);
        if (success) toast({ kind: "success", title: success });
      } catch (e) {
        toast({ kind: "error", title: e instanceof ApiError ? e.message : "Có lỗi xảy ra" });
        if (e instanceof ApiError && e.status === 409) void reload();
      } finally {
        setPending(false);
      }
    },
    [setData, toast, reload],
  );

  if (error && !data) return <LoadError error={error} onRetry={reload} />;
  if (loading && !data) return <PageSkeleton cards={2} />;
  if (!data) return null;

  const { video, scenes, summary } = data;
  const locked = working || pending;
  const unapproved = summary.scene_count - summary.approved;
  const todo = scenes.filter((s) => s.status === "draft" || s.status === "failed").length;
  const allDone = summary.scene_count > 0 && summary.done === summary.scene_count;
  const [lo, hi] = summary.ideal_range;

  const actions: SceneActions = {
    edit: (id, b) => void run(() => api.updateScene(id, b)),
    move: (id, dir) => {
      const ids = scenes.map((s) => s.id);
      const i = ids.indexOf(id);
      [ids[i], ids[i + dir]] = [ids[i + dir], ids[i]];
      void run(() => api.reorderScenes(video.id, ids));
    },
    split: (id) => void run(() => api.splitScene(id)),
    mergeNext: (id) => void run(() => api.mergeNext(id)),
    remove: (id) => void run(() => api.deleteScene(id)),
    retry: (id) => void run(() => api.retryScene(id), "Đã đưa cảnh vào hàng chờ thử lại"),
    regenerate: (id) => void run(() => api.regenerateScene(id), "Đang tạo lại riêng cảnh này"),
    // Lỗi (sai key, file quá lớn...) hiện ngay trong khung chọn cảnh nền
    pickBackground: async (id, item, q) => {
      const d = await api.pickBackground(id, item, q);
      setData(() => d);
      toast({ kind: "success", title: "Đã chọn cảnh nền", body: "Tên tác giả đã thêm vào mô tả bài đăng." });
    },
    clearBackground: (id) => void run(() => api.clearBackground(id), "Đã bỏ cảnh nền"),
  };

  // Tiến trình 8 bước tải lại khi trạng thái video / cảnh đổi
  const version = [video.status, video.render_url ?? "", ...scenes.map((s) => `${s.status}${s.approved ? 1 : 0}`)].join(":");

  return (
    <div className="space-y-6">
      <VideoStepper videoId={video.id} version={version} />
      <Card className="animate-fade-up space-y-4">
        <div className="flex flex-wrap items-start gap-4">
          <div className="min-w-0 flex-1">
            <p className="text-xs text-muted">
              <Link href="/videos" className="hover:underline">Kho video</Link> / Phân cảnh
            </p>
            <h2 className="truncate text-xl font-semibold">{video.title}</h2>
            <p className="mt-1 flex flex-wrap items-center gap-3 text-sm text-muted">
              <StatusBadge status={video.status} />
              <span>{video.affiliate ? video.product_name : `Nội dung tự do${video.topic ? ` · ${video.topic}` : ""}`}</span>
              <span>{splitLabel(video.split_source)}</span>
            </p>
            <div className="mt-2">
              <ScriptCheckButton videoId={video.id} />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <VoiceField
              ariaLabel="Giọng đọc"
              voices={data.voices}
              className="rounded-full bg-surface-2 px-4 py-2 text-sm outline-none disabled:opacity-60"
              value={video.voice ?? ""}
              disabled={locked}
              videoId={video.id}
              onChange={(v) => void askVoice(v)}
            />
            <ConfirmDialog
              open={voiceAsk !== null}
              title={`Đổi sang giọng “${voiceAsk?.voice ?? ""}”?`}
              confirmLabel="Đổi giọng"
              onCancel={() => setVoiceAsk(null)}
              onConfirm={() => {
                const v = voiceAsk?.voice ?? "";
                setVoiceAsk(null);
                void run(() => api.updateVideo(video.id, { voice: v }), "Đã đổi giọng. Bấm tạo cảnh khi bạn sẵn sàng đọc lại.");
              }}
            >
              <p>
                {voiceAsk?.scenes ?? 0} cảnh đã có tiếng sẽ phải đọc lại bằng giọng mới. App không tự đọc lại: lời, hình và các lựa chọn khác giữ nguyên, bạn bấm tạo cảnh khi sẵn sàng.
              </p>
            </ConfirmDialog>
            <div className="flex rounded-full bg-surface-2 p-1" role="radiogroup" aria-label="Tỉ lệ khung hình">
              {ASPECTS.map((a) => (
                <button
                  key={a}
                  type="button"
                  role="radio"
                  aria-checked={video.aspect === a}
                  disabled={locked}
                  onClick={() => a !== video.aspect && void run(() => api.updateVideo(video.id, { aspect: a }))}
                  className={`rounded-full px-3 py-1 text-sm ${video.aspect === a ? "bg-primary text-on-accent" : "text-muted"}`}
                >
                  {a}
                </button>
              ))}
            </div>
          </div>
        </div>

        <FreeVideoSettings data={data} locked={locked} run={run} />

        <Progress data={data} />

        <div className="flex flex-wrap items-center gap-3 text-sm">
          <span className="font-medium" data-testid="total-duration">
            Tổng {summary.total_duration.toFixed(1)} giây · {summary.scene_count} cảnh
          </span>
          <span className="text-xs text-muted">Gợi ý Reels {lo}–{hi} giây</span>
        </div>
        {summary.warnings.length > 0 && (
          <ul className="space-y-1">
            {summary.warnings.map((w) => (
              <li key={w} className="flex items-start gap-2 text-sm text-amber">
                <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden /> {w}
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void run(() => api.approveAll(video.id), "Đã duyệt tất cả cảnh")} disabled={locked || unapproved === 0}>
            <CheckCheck size={16} /> Duyệt tất cả{unapproved ? ` (${unapproved})` : ""}
          </Button>
          <Button variant="primary" onClick={() => void run(() => api.generate(video.id), "Đã đưa các cảnh vào hàng chờ")} disabled={locked || todo === 0}>
            <Wand2 size={16} /> Tạo video{todo && todo < summary.scene_count ? ` (${todo} cảnh)` : ""}
          </Button>
          <Button
            title="Tìm trên Pexels/Pixabay và đặt cảnh nền cho các cảnh chưa có (bỏ qua cảnh ảnh sản phẩm)"
            onClick={() =>
              void run(async () => {
                const r = await api.autoBackgrounds(video.id);
                toast({ kind: "success", title: r.auto_background.note, body: "Tên tác giả đã thêm vào mô tả bài đăng." });
                return r;
              })
            }
            disabled={locked}
          >
            <ImagePlus size={16} /> Tự chọn cảnh nền cho tất cả cảnh
          </Button>
          <Link href={`/videos/${video.id}/edit`} className="inline-flex items-center gap-2 rounded-full border border-border bg-surface-2 px-4 py-2 text-sm font-medium hover:brightness-125">
            <Clapperboard size={16} /> Mở trình chỉnh sửa
          </Link>
          <Button onClick={() => void run(() => api.assemble(video.id), "Đang dựng video cuối")} disabled={locked || !allDone}>
            <Film size={16} /> Dựng video cuối
          </Button>
          {video.render_url && video.status !== "rendering" && (
            <a href={video.render_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 rounded-full bg-surface-2 px-4 py-2 text-sm text-mint hover:brightness-125">
              <Clapperboard size={16} /> Xem video cuối
            </a>
          )}
          {video.download_url && video.status !== "rendering" && (
            <a href={video.download_url} download className="inline-flex items-center gap-2 rounded-full bg-surface-2 px-4 py-2 text-sm hover:brightness-125">
              <Download size={16} /> Tải video xuống
            </a>
          )}
          {video.download_url && video.status !== "rendering" && <TikTokExport videoId={video.id} />}
          {["pending_review", "approved", "scheduled"].includes(video.status) && (
            <Link href={`/queue?video=${video.id}`} className="inline-flex items-center gap-2 rounded-full bg-surface-2 px-4 py-2 text-sm text-amber hover:brightness-125">
              <Sparkles size={16} /> {video.status === "pending_review" ? "Duyệt video" : video.status === "approved" ? "Lên lịch đăng" : "Xem hàng đợi đăng"}
            </Link>
          )}
        </div>
        {video.status === "rendering" && <p className="text-sm text-violet">Đang ghép video cuối từ giọng đọc đã tạo của từng cảnh…</p>}
        {video.render_error && <p role="alert" className="text-sm text-danger">{video.render_error}</p>}
      </Card>

      <section id="scenes" className="scroll-mt-[260px] space-y-3" aria-label="Danh sách cảnh">
        {scenes.map((s, i) => (
          <SceneCard key={s.id} scene={s} index={i} count={scenes.length} hostName={video.host_name} hostSpecies={video.host_species} hostRig={video.host_rig} look={video.look} nameHint={data.name_hints?.[String(s.id)] ?? null} productImage={video.product_image} images={video.product_images} locked={locked} requeueLocked={pending || video.status === "rendering"} actions={actions} templates={data.templates} friendName={video.use_friend && !video.affiliate ? video.friend_name : null} storyCast={video.story_cast} />
        ))}
        <Button onClick={() => void run(() => api.addScene(video.id, scenes[scenes.length - 2]?.id))} disabled={locked || scenes.length >= 8}>
          <Plus size={16} /> Thêm cảnh
        </Button>
      </section>
      <PostDraftCard videoId={video.id} version={`${video.affiliate}:${scenes.map((s) => s.background?.id ?? 0).join(",")}`} />
    </div>
  );
}

const AI_NAME: Record<string, string> = { gemini: "Gemini", claude: "Claude" };

/** Nói đúng cái đã dùng: AI nào chia cảnh / chọn hoạt cảnh, hay luật có sẵn. */
export function splitLabel(source: string | null): string {
  source = source ?? "rules";
  if (source === "story") return "Truyện: mỗi câu thoại một cảnh, đọc bằng giọng của người nói";
  if (AI_NAME[source]) return `Chia cảnh bằng ${AI_NAME[source]}`;
  const [, ai] = source.split("+");
  if (ai) return `Chia theo câu kịch bản · hoạt cảnh do ${AI_NAME[ai] ?? ai} chọn`;
  return "Chia cảnh và chọn hoạt cảnh bằng luật có sẵn (không gọi AI)";
}
