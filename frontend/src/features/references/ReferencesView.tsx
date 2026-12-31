"use client";

import { AiEstimate } from "./AiEstimate";
import { BookOpenCheck, ClipboardList, FileEdit, Film, Flame, Link2, Repeat2, RotateCcw, ShieldCheck, Sparkles, Target, Trash2, Upload, Wand2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { Card } from "@/components/ui/Card";
import { EmptyState, Notice } from "@/components/ui/Feedback";
import { LoadError, PageSkeleton } from "@/components/ui/PageState";
import { DRAFT_KEY } from "@/features/freeform/FreeVideoForm";
import { findSlots, removeSlots } from "@/features/ideas/slots";
import { api } from "@/lib/api";
import { useBgTask } from "@/lib/useBgTask";
import { createFromRef, presetFor } from "@/features/create/flow";
import type { Preset, Reference, ReferenceApply, RemixStyle } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const field = "w-full rounded-xl bg-surface-2 px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-primary/60";
const primary =
  "inline-flex cursor-pointer items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-accent transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60";

type Tab = "link" | "upload" | "transcript" | "own";
const TABS: { key: Tab; label: string; icon: typeof Link2 }[] = [
  { key: "link", label: "Dán link", icon: Link2 },
  { key: "upload", label: "Tải video", icon: Upload },
  { key: "transcript", label: "Dán lời thoại", icon: ClipboardList },
  { key: "own", label: "Video của tôi", icon: Film },
];

export const SOURCE_LABEL: Record<Reference["source_kind"], string> = {
  youtube: "YouTube",
  upload: "File tải lên",
  transcript: "Lời thoại dán vào",
  own_video: "Video của bạn",
  tiktok: "TikTok",
  facebook: "Facebook",
  instagram: "Instagram",
  shopee: "Shopee",
  other: "Trang khác",
};
const PROVIDER_LABEL = { gemini: "Gemini phân tích", claude: "Claude phân tích", rules: "Phân tích bằng luật" };

/** Thêm video mẫu: link / file / lời thoại / video của mình. */
export function AddReference({ onAdded }: { onAdded: (r: Reference) => void }) {
  const [tab, setTab] = useState<Tab>("link");
  const [url, setUrl] = useState("");
  const [transcript, setTranscript] = useState("");
  const [title, setTitle] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [ownFootage, setOwnFootage] = useState(false);
  const [videoId, setVideoId] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [needs, setNeeds] = useState<string | null>(null);
  const videos = useApi(api.videos);
  // Phân tích chạy nền (Gemini xem video có thể mất 1–2 phút): rời trang vẫn chạy, quay lại nhận kết quả.
  const bg = useBgTask<Reference & { needs_transcript?: boolean; message?: string }>("refs:add", (r) => {
    if (r.needs_transcript) setNeeds(r.message ?? null);
    else onAdded(r);
  }, setError);
  const working = busy || bg.running;
  // Đang tải file lên: đóng tab sẽ mất file → hỏi lại trước khi đóng.
  useEffect(() => {
    if (!(busy && tab === "upload")) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [busy, tab]);

  async function run(fn: () => Promise<Reference | null>) {
    setBusy(true);
    setError(null);
    try {
      const r = await fn();
      if (r) {
        onAdded(r);
        setUrl("");
        setTranscript("");
        setTitle("");
        setFile(null);
        setOwnFootage(false);
        setNeeds(null);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  function submit(e: FormEvent) {
    e.preventDefault();
    if (tab === "link")
      void run(async () => {
        const r = await bg.run(() => api.referenceFromLink(url.trim(), transcript));
        if (r.needs_transcript) {
          setNeeds(r.message);
          return null;
        }
        return r;
      });
    if (tab === "upload" && file) void run(() => api.referenceFromUpload(file, transcript, ownFootage));
    if (tab === "transcript") void run(() => bg.run(() => api.referenceFromTranscript(transcript, title, url.trim())));
    if (tab === "own" && videoId) void run(() => bg.run(() => api.referenceFromVideo(Number(videoId))));
  }

  const canSubmit =
    !working &&
    ((tab === "link" && url.trim().length > 8 && (!needs || transcript.trim().length >= 20)) ||
      (tab === "upload" && !!file) ||
      (tab === "transcript" && transcript.trim().length >= 20) ||
      (tab === "own" && !!videoId));

  return (
    <Card title="Thêm video mẫu" subtitle="Chỉ dùng để học cấu trúc — không tải lại hình hay tiếng của video gốc.">
      <form onSubmit={submit} className="space-y-4">
        <div role="tablist" aria-label="Nguồn video mẫu" className="grid grid-cols-2 gap-1 rounded-2xl bg-surface-2 p-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => {
                setTab(t.key);
                setError(null);
                setNeeds(null);
              }}
              className={`inline-flex items-center justify-center gap-1.5 whitespace-nowrap rounded-xl px-2 py-2 text-xs font-semibold transition ${
                tab === t.key ? "bg-surface text-primary shadow-sm" : "text-muted hover:text-text"
              }`}
            >
              <t.icon size={14} /> {t.label}
            </button>
          ))}
        </div>

        {tab === "link" && (
          <div className="space-y-2">
            <input aria-label="Link video mẫu" className={field} value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://youtube.com/shorts/…" />
            <p className="text-xs text-muted">
              YouTube (cả Shorts): Gemini xem trực tiếp video công khai, không tải về. Facebook / TikTok / Instagram / Shopee không cho tải video tự động — hãy dán lời thoại hoặc tải file bạn có quyền dùng.
            </p>
          </div>
        )}
        {tab === "upload" && (
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">File video (MP4, MOV, WEBM — tối đa 200 MB)</span>
            <input
              aria-label="File video mẫu"
              type="file"
              accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="block w-full text-sm file:mr-3 file:rounded-full file:border-0 file:bg-surface-2 file:px-4 file:py-2 file:text-sm file:font-semibold file:text-text"
            />
            <span className="block text-xs text-muted">
              Máy đo thời lượng và số lần chuyển cảnh; Gemini (nếu có khoá) nghe lời thoại. {ownFootage ? "File được giữ lại để bạn dùng lại cảnh quay." : "File gốc xoá ngay sau khi phân tích."}
            </span>
            <span className="flex items-start gap-2 pt-1 text-sm">
              <input type="checkbox" aria-label="Video này do tôi quay / tôi có quyền sử dụng" checked={ownFootage} onChange={(e) => setOwnFootage(e.target.checked)} className="mt-1" />
              <span>
                <span className="font-medium">Video này do tôi quay / tôi có quyền sử dụng</span>
                <span className="block text-xs text-muted">Cho phép dùng lại cảnh quay: cắt khung 9:16, zoom / lia, giọng và phụ đề mới.</span>
              </span>
            </span>
          </label>
        )}
        {tab === "transcript" && (
          <input aria-label="Tên video mẫu" className={field} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Tên / chủ đề video mẫu (không bắt buộc)" maxLength={160} />
        )}
        {tab === "own" && (
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Chọn video trong Kho để AI chỉ ra điểm cần cải thiện</span>
            <select aria-label="Video của tôi" className={field} value={videoId} onChange={(e) => setVideoId(e.target.value)}>
              <option value="">— Chọn video —</option>
              {(videos.data ?? []).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.title || `Video #${v.id}`}
                </option>
              ))}
            </select>
          </label>
        )}
        {needs && (
          <div role="status" className="rounded-xl bg-amber/12 px-3 py-2 text-sm text-amber">
            {needs}
          </div>
        )}
        {(tab === "transcript" || tab === "upload" || (tab === "link" && needs)) && (
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">{tab === "transcript" ? "Lời thoại / caption của video mẫu" : "Lời thoại (không bắt buộc nếu có khoá Gemini)"}</span>
            <textarea aria-label="Lời thoại video mẫu" rows={6} className={field} value={transcript} onChange={(e) => setTranscript(e.target.value)} maxLength={20000} placeholder="Dán lời thoại hoặc phụ đề…" />
          </label>
        )}
        {tab === "link" && needs && (
          <button type="button" onClick={() => setTab("upload")} className="text-sm font-semibold text-primary hover:underline">
            Hoặc tải lên file video bạn có quyền dùng
          </button>
        )}
        {error && <Notice kind="error">{error}</Notice>}
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={!canSubmit} className={primary}>
            <Sparkles size={16} /> {working ? (tab === "upload" || tab === "link" ? "AI đang xem video..." : "Đang phân tích...") : "Phân tích"}
          </button>
          <span className="text-xs text-muted">Gemini gói miễn phí: Google có thể dùng nội dung gửi lên để cải thiện sản phẩm.</span>
        </div>
      </form>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl bg-surface-2 px-3 py-2">
      <p className="text-xs text-muted">{label}</p>
      <p className="font-semibold tabular-nums">{value}</p>
    </div>
  );
}

function List({ title, items, tone }: { title: string; items: string[]; tone: string }) {
  if (!items.length) return null;
  return (
    <div>
      <p className={`mb-1 text-sm font-semibold ${tone}`}>{title}</p>
      <ul className="list-disc space-y-1 pl-5 text-sm text-muted">
        {items.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </div>
  );
}

/** Kết quả phân tích: mở đầu, nhịp, nhịp độ, kỹ thuật, vì sao hiệu quả, điểm yếu. */
export function AnalysisPanel({ r }: { r: Reference }) {
  const a = r.analysis;
  const total = a.beats.reduce((s, b) => s + (b.seconds ?? 0), 0);
  const p = r.pacing;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 text-xs">
        <span className="rounded-full bg-primary/12 px-2.5 py-1 font-semibold text-primary">{SOURCE_LABEL[r.source_kind]}</span>
        <span className="rounded-full bg-surface-2 px-2.5 py-1 text-muted">{PROVIDER_LABEL[r.provider]}</span>
        {r.attribution && <span className="text-muted">Nguồn: {r.attribution}</span>}
        {r.source_url && (
          <a href={r.source_url} target="_blank" rel="noreferrer noopener" className="font-semibold text-primary hover:underline">
            Mở video gốc
          </a>
        )}
      </div>
      {r.note && <p className="rounded-xl bg-surface-2 px-3 py-2 text-xs text-muted">{r.note}</p>}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label="Thời lượng" value={p.duration_s ? `${Math.round(p.duration_s)} giây` : "—"} />
        <Stat label="Chuyển cảnh / 10 giây" value={p.cuts_per_10s != null ? String(p.cuts_per_10s) : "—"} />
        <Stat label="Tốc độ nói" value={p.words_per_sec ? `${p.words_per_sec} từ/giây` : "—"} />
        <Stat label="Kiểu mở đầu" value={a.hook_type || "—"} />
      </div>
      <div>
        <p className="mb-1 text-sm font-semibold">3 giây đầu</p>
        <p className="text-sm text-muted">{a.hook_text || "—"}</p>
      </div>
      <div>
        <p className="mb-2 text-sm font-semibold">Cấu trúc</p>
        {total > 0 && (
          <div className="mb-3 flex h-2.5 overflow-hidden rounded-full bg-surface-2" aria-hidden>
            {a.beats.map((b, i) => (
              <span key={i} style={{ width: `${((b.seconds ?? 0) / total) * 100}%`, opacity: 1 - i * 0.12 }} className="border-r-2 border-surface bg-primary last:border-r-0" />
            ))}
          </div>
        )}
        <ol className="space-y-2">
          {a.beats.map((b, i) => (
            <li key={i} className="flex gap-3 text-sm">
              <span className="grid size-6 shrink-0 place-items-center rounded-full bg-primary/12 text-xs font-bold text-primary">{i + 1}</span>
              <span className="min-w-0">
                <b>{b.name}</b>
                {b.seconds ? <span className="text-muted"> · ~{Math.round(b.seconds)}s</span> : null}
                <span className="block text-muted">{b.purpose}</span>
              </span>
            </li>
          ))}
        </ol>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <List title="Kỹ thuật giữ chân" items={a.techniques} tone="text-violet" />
        <List title="Vì sao hiệu quả" items={a.why_it_works} tone="text-green" />
        <List title="Điểm yếu / làm tốt hơn" items={a.weak_points} tone="text-amber" />
        <div className="space-y-2 text-sm">
          <p>
            <b>Chữ trên màn hình:</b> <span className="text-muted">{a.on_screen_text || "—"}</span>
          </p>
          <p>
            <b>Kêu gọi:</b> <span className="text-muted">{a.cta || "Không có"}</span>
          </p>
          <p>
            <b>Giọng điệu:</b> <span className="text-muted">{a.tone || "—"}</span>
          </p>
        </div>
      </div>
      {r.transcript && (
        <details className="rounded-2xl bg-surface-2 px-4 py-3 text-sm">
          <summary className="cursor-pointer font-semibold">Lời thoại gốc ({r.pacing.words} từ)</summary>
          <p className="mt-2 whitespace-pre-line text-muted">{r.transcript}</p>
        </details>
      )}
    </div>
  );
}

/** Lựa chọn của phiếu sản xuất mà video tạo ra phải giữ (phong cách, người dẫn, chuỗi). */
export interface Cast {
  preset: Preset;
  host_id: number | null;
  series_id: number | null;
  rewrite?: RemixStyle;
  product?: number;
}

/** Ngoài luồng Tạo video (trang Video mẫu): đọc phiếu đã lưu để không rơi lựa chọn. */
function useSavedCast(cast?: Cast): Cast {
  const saved = useApi(api.getBrief);
  if (cast) return cast;
  const b = saved.data;
  return { preset: presetFor({ style: b?.style ?? "auto" }), host_id: b?.series ? null : (b?.host ?? null), series_id: b?.series ?? null };
}

/** Viết nội dung mới hoặc lấy nguyên nội dung từ mẫu để tự sửa rồi xây dựng video. */
export function ApplyPanel({ r, initialMode = "structure", cast: given }: { r: Reference; initialMode?: "structure" | "remix" | "direct"; cast?: Cast }) {
  const products = useApi(api.products);
  const router = useRouter();
  const cast = useSavedCast(given);
  const [mode, setMode] = useState<"structure" | "remix" | "direct">(given?.product ? "structure" : initialMode);
  const [productId, setProductId] = useState(given?.product ? String(given.product) : "");
  const [topic, setTopic] = useState("");
  const [style, setStyle] = useState<RemixStyle>(given?.rewrite ?? "close");
  const [pick, setPick] = useState<number[]>([]);
  const [busy, setBusy] = useState<"write" | "create" | "footage" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [out, setOut] = useState<ReferenceApply | null>(null);
  const [editingOut, setEditingOut] = useState(false);
  const [outScriptEdit, setOutScriptEdit] = useState("");
  const [outCaptionEdit, setOutCaptionEdit] = useState("");
  const origTranscript = (r.transcript || r.analysis.hook_text || "").trim();
  const [directTitle, setDirectTitle] = useState(() => (r.title || r.analysis.topic || "").trim());
  const [directScript, setDirectScript] = useState(() => origTranscript);
  const [directCaption, setDirectCaption] = useState(() => (r.title || "").trim());
  const [preserveBeats, setPreserveBeats] = useState(true);
  const applyBg = useBgTask<ReferenceApply>(
    `refs:apply:${r.id}`,
    (next) => {
      setOut(next);
      setEditingOut(false);
    },
    setError,
  );
  const busyNow = busy ?? (applyBg.running ? "write" : null);

  async function write(regen: number[] = []) {
    if (mode === "direct") return;
    setBusy("write");
    setError(null);
    try {
      const prev = regen.length && out ? out.narration : undefined;
      const res = await applyBg.run(() =>
        api.applyReference(r.id, { mode, style: mode === "remix" ? style : undefined, product_id: productId ? Number(productId) : undefined, topic: topic.trim() || undefined, prev, regen: regen.length ? regen : undefined }),
      );
      setOut(res);
      setEditingOut(false);
      setPick([]);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  function startInlineEdit() {
    if (!out) return;
    setOutScriptEdit(out.script);
    setOutCaptionEdit([out.caption, out.hashtags.map((h) => `#${h}`).join(" ")].filter(Boolean).join("\n\n"));
    setEditingOut(true);
  }

  function openDraft(draftTopic: string, draftScript: string, draftCaption: string) {
    try {
      const d = { topic: draftTopic, pillar: "", useFriend: false, setting: "studio", script: draftScript, caption: draftCaption, scriptFor: draftTopic.trim() };
      window.localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
    } catch {
      /* bỏ qua */
    }
    router.push("/create?source=topic&mode=manual&count=one&step=2"); // phong cách / người dẫn lấy từ phiếu
  }

  function useInFree() {
    if (!out) return;
    const scriptText = editingOut ? outScriptEdit : out.script;
    const capText = editingOut ? outCaptionEdit : [out.caption, out.hashtags.map((h) => `#${h}`).join(" ")].filter(Boolean).join("\n\n");
    openDraft(out.topic, scriptText, capText);
  }

  async function createNow() {
    if (!out) return;
    setBusy("create");
    setError(null);
    try {
      const scriptText = editingOut ? outScriptEdit : out.script;
      const caption = editingOut ? outCaptionEdit : [out.caption, out.hashtags.map((h) => `#${h}`).join(" ")].filter(Boolean).join("\n\n");
      const sb = await api.createVideo({ product_id: null, topic: out.topic, script: scriptText, caption, preset: cast.preset, host_id: cast.host_id, series_id: cast.series_id });
      router.push(`/videos/${sb.video.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  async function fromFootage() {
    if (!out) return;
    setBusy("footage");
    setError(null);
    try {
      const narration = editingOut
        ? outScriptEdit.split(/\n+/).map((x) => x.trim()).filter(Boolean)
        : out.narration;
      const caption = editingOut ? outCaptionEdit : [out.caption, out.hashtags.map((h) => `#${h}`).join(" ")].filter(Boolean).join("\n\n");
      const sb = await api.footageVideo(r.id, { narration, title: out.topic, caption });
      router.push(`/videos/${sb.video.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  async function createWithProduct() {
    if (!out?.product_id) return;
    setBusy("create");
    setError(null);
    try {
      const scriptText = editingOut ? outScriptEdit : out.script;
      const caption = editingOut ? outCaptionEdit : out.caption;
      const sb = await api.createVideo({ product_id: out.product_id, topic: out.topic, script: scriptText, caption, preset: cast.preset, host_id: cast.host_id, series_id: cast.series_id });
      router.push(`/videos/${sb.video.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  async function createFromDirect() {
    const cleanScript = directScript.trim();
    if (cleanScript.length < 20 || directSlots.length > 0) return;
    setBusy("create");
    setError(null);
    const titleText = directTitle.trim() || r.title || "Video từ mẫu";
    try {
      const sb = await api.createVideo({
        product_id: productId ? Number(productId) : null,
        topic: titleText,
        title: titleText,
        script: cleanScript,
        caption: directCaption.trim() || undefined,
        preset: cast.preset,
        host_id: cast.host_id,
        series_id: cast.series_id,
        reference_id: r.id,
        preserve_beats: preserveBeats,
      });
      router.push(`/videos/${sb.video.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  async function directFromFootage() {
    const lines = directScript
      .split(/\n+/)
      .map((x) => x.trim())
      .filter(Boolean);
    if (!lines.length) return;
    setBusy("footage");
    setError(null);
    try {
      const sb = await api.footageVideo(r.id, {
        narration: lines,
        title: directTitle.trim() || r.title || "Video từ mẫu",
        caption: directCaption.trim(),
      });
      router.push(`/videos/${sb.video.id}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(null);
    }
  }

  const directSlots = findSlots(directScript);
  const directWords = directScript.trim() ? directScript.trim().split(/\s+/).length : 0;
  const directSeconds = Math.round(directWords / 2.8);
  const needSubject = mode === "structure" && !productId && !topic.trim();
  return (
    <Card
      title={mode === "direct" ? "Lấy nguyên nội dung video mẫu" : "Viết nội dung mới từ mẫu"}
      subtitle={
        mode === "direct"
          ? "Giữ nguyên lời thoại của mẫu để bạn tự chỉnh sửa trực tiếp rồi chia cảnh & dựng video."
          : "Lời mới hoàn toàn theo giọng kênh — không chép câu nào từ video gốc."
      }
    >
      <div className="space-y-4">
        <div role="radiogroup" aria-label="Cách dùng mẫu" className="grid gap-2 sm:grid-cols-3">
          {(
            [
              ["structure", "Áp dụng cấu trúc", "Giữ nhịp + kỹ thuật, viết cho sản phẩm / chủ đề của bạn", Wand2],
              ["remix", "Xoay mới nội dung", "Cùng chủ đề, góc nhìn và lời nói mới", Repeat2],
              ["direct", "Lấy nguyên nội dung mẫu", "Giữ nguyên nội dung gốc để tự sửa rồi dựng video", FileEdit],
            ] as const
          ).map(([key, label, hint, Icon]) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={mode === key}
              onClick={() => setMode(key)}
              className={`flex cursor-pointer items-start gap-3 rounded-2xl border p-3 text-left transition ${mode === key ? "border-primary bg-primary/8" : "border-border hover:bg-surface-2"}`}
            >
              <Icon size={18} className={`mt-0.5 shrink-0 ${mode === key ? "text-primary" : "text-muted"}`} />
              <span>
                <span className="block text-sm font-semibold">{label}</span>
                <span className="block text-xs text-muted">{hint}</span>
              </span>
            </button>
          ))}
        </div>
        {mode === "remix" && (
          <div role="radiogroup" aria-label="Mức bám mẫu" className="grid gap-2 sm:grid-cols-3">
            {(
              [
                ["close", "Bám sát", "Giữ trọn mạch, mọi chi tiết, câu mở và twist — chỉ đổi lời, giọng, hình"],
                ["balanced", "Cân bằng", "Giữ chủ đề, câu mở, sự thật hay nhất và twist; sắp xếp lại"],
                ["creative", "Sáng tạo", "Góc kể mới trên cùng câu chuyện"],
              ] as const
            ).map(([key, label, hint]) => (
              <button
                key={key}
                type="button"
                role="radio"
                aria-checked={style === key}
                onClick={() => setStyle(key)}
                className={`rounded-2xl border p-3 text-left transition ${style === key ? "border-primary bg-primary/8" : "border-border hover:bg-surface-2"}`}
              >
                <span className="block text-sm font-semibold">{label}</span>
                <span className="block text-xs text-muted">{hint}</span>
              </button>
            ))}
          </div>
        )}
        {mode === "direct" ? (
          <div className="space-y-4" aria-label="Sửa trực tiếp nội dung video mẫu">
            {!r.transcript?.trim() && (
              <p className="rounded-xl bg-amber/10 px-3 py-2 text-xs text-amber">
                Mẫu này chưa có lời thoại trích xuất đầy đủ; bạn có thể dán hoặc gõ trực tiếp nội dung vào ô dưới.
              </p>
            )}
            <div className="grid gap-3 sm:grid-cols-2">
              <label className="block space-y-1">
                <span className="text-sm font-medium">Tiêu đề video</span>
                <input
                  aria-label="Tiêu đề video từ mẫu"
                  className={field}
                  value={directTitle}
                  onChange={(e) => setDirectTitle(e.target.value)}
                  maxLength={120}
                  placeholder={r.title || "Nhập tiêu đề video"}
                />
              </label>
              <label className="block space-y-1">
                <span className="text-sm font-medium">Sản phẩm gắn kèm (tuỳ chọn)</span>
                <select aria-label="Sản phẩm áp dụng" className={field} value={productId} onChange={(e) => setProductId(e.target.value)}>
                  <option value="">— Không gắn sản phẩm (video tự do) —</option>
                  {(products.data ?? []).map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label htmlFor={`direct-script-${r.id}`} className="text-sm font-medium">
                  Nội dung lời thoại (sửa trực tiếp trên nội dung mẫu)
                </label>
                <div className="flex items-center gap-3 text-xs text-muted">
                  <span className="tabular-nums">
                    {directWords} từ · ~{directSeconds} giây
                  </span>
                  {origTranscript && directScript !== origTranscript && (
                    <button
                      type="button"
                      onClick={() => setDirectScript(origTranscript)}
                      className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                    >
                      <RotateCcw size={12} /> Khôi phục bản gốc
                    </button>
                  )}
                </div>
              </div>
              <textarea
                id={`direct-script-${r.id}`}
                aria-label="Nội dung video mẫu"
                rows={8}
                maxLength={4000}
                value={directScript}
                onChange={(e) => setDirectScript(e.target.value)}
                placeholder="Nội dung lời đọc cho video mới (mỗi câu một dòng hoặc ngắt câu bình thường)…"
                className={field}
              />
              {directScript.trim().length > 0 && directScript.trim().length < 20 && (
                <p className="text-xs text-amber">Cần ít nhất 20 ký tự để chia cảnh.</p>
              )}
              {directSlots.length > 0 && (
                <div className="rounded-xl bg-amber/10 px-3 py-2 text-xs" data-testid="direct-slots">
                  Còn {directSlots.length} chỗ [trong ngoặc vuông] cần điền hoặc bỏ trước khi chia cảnh.{" "}
                  <button type="button" className="font-semibold text-primary hover:underline" onClick={() => setDirectScript(removeSlots(directScript))}>
                    Bỏ các chỗ trống
                  </button>
                </div>
              )}
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={preserveBeats}
                onChange={(e) => setPreserveBeats(e.target.checked)}
                className="size-4 accent-[var(--color-primary)]"
              />
              <span>
                Tách đúng từng dòng theo nhịp video mẫu &amp; đọc nhanh rõ
                {r.pacing?.words_per_sec ? (
                  <span className="text-muted"> ({r.pacing.words_per_sec} từ/s · cắt liền mạch)</span>
                ) : null}
              </span>
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium">Caption &amp; hashtag bài đăng</span>
              <textarea
                aria-label="Caption từ mẫu"
                rows={2}
                maxLength={1000}
                value={directCaption}
                onChange={(e) => setDirectCaption(e.target.value)}
                placeholder="Caption hiển thị khi đăng bài (không chèn link)"
                className={field}
              />
            </label>
            {error && <Notice kind="error">{error}</Notice>}
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => void createFromDirect()}
                disabled={busyNow !== null || directScript.trim().length < 20 || directSlots.length > 0}
                className={primary}
              >
                <Wand2 size={16} /> {busyNow === "create" ? "Đang chia cảnh..." : "Tạo video từ nội dung này"}
              </button>
              {r.own_footage && (
                <button
                  type="button"
                  onClick={() => void directFromFootage()}
                  disabled={busyNow !== null || directScript.trim().length < 20 || directSlots.length > 0}
                  className="rounded-full border border-primary px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/8 disabled:opacity-50"
                >
                  <Film size={16} className="mr-1 inline" /> {busyNow === "footage" ? "Đang tạo..." : "Dùng lại cảnh quay của tôi"}
                </button>
              )}
              {!productId && (
                <button
                  type="button"
                  onClick={() => openDraft(directTitle.trim() || r.title, directScript, directCaption)}
                  className="rounded-full border border-border px-4 py-2 text-sm font-semibold hover:bg-surface-2"
                >
                  Mở sang trình soạn chi tiết
                </button>
              )}
            </div>
            <p className="text-xs text-muted">
              Chế độ lấy nguyên nội dung mẫu: không dùng AI viết lại và không kiểm tra trùng lời gốc; bạn tự chịu trách nhiệm bản quyền nếu nội dung thuộc bên thứ ba.
            </p>
          </div>
        ) : (
        <>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block space-y-1">
            <span className="text-sm font-medium">Sản phẩm (ảnh thật, có dòng công khai)</span>
            <select aria-label="Sản phẩm áp dụng" className={field} value={productId} onChange={(e) => setProductId(e.target.value)}>
              <option value="">— Không gắn sản phẩm —</option>
              {(products.data ?? []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-medium">{mode === "remix" ? "Chủ đề (để trống = chủ đề gốc)" : "Hoặc chủ đề"}</span>
            <input aria-label="Chủ đề áp dụng" className={field} value={topic} onChange={(e) => setTopic(e.target.value)} maxLength={160} placeholder={r.analysis.topic || "Ví dụ: Mẹo ngủ trưa"} />
          </label>
        </div>
        <button type="button" onClick={() => void write()} disabled={busyNow !== null || needSubject} className={primary}>
          <Sparkles size={16} /> {busyNow === "write" ? "AI đang viết..." : mode === "remix" ? "Xoay mới nội dung" : "Viết theo cấu trúc"}
        </button>
        {needSubject ? <p className="text-xs text-muted">Chọn sản phẩm hoặc nhập chủ đề.</p> : <AiEstimate refIds={[r.id]} />}
        {error && <Notice kind="error">{error}</Notice>}
        {out && (
          <div data-arrival-target="primary" className="space-y-3 rounded-2xl bg-surface-2 p-4" aria-label="Nội dung mới">
            {out.ai_error && <p className="text-xs text-amber">{out.ai_error}</p>}
            {out.source === "rules" && !out.ai_error && (
              <p className="text-xs text-muted">
                {out.note}.{" "}
                <Link href="/settings?tab=connections#gemini" className="font-semibold text-primary hover:underline">
                  Cài khoá Gemini
                </Link>
              </p>
            )}
            {out.fidelity && <FidelityBadge f={out.fidelity} mode={mode} topic={out.core?.topic ?? out.topic} />}
            {out.engagement && <EngageBadge e={out.engagement} />}
            <p className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${out.originality.ok ? "bg-green/12 text-green" : "bg-amber/12 text-amber"}`}>
              <ShieldCheck size={14} />
              {out.originality.ok
                ? `Không trùng lời gốc (chuỗi giống dài nhất ${out.originality.max_run} từ, giới hạn ${out.originality.limit - 1})`
                : `Còn đoạn giống lời gốc: “${out.originality.phrase}”`}
            </p>
            {out.originality.dropped.length > 0 && <p className="text-xs text-muted">Đã bỏ {out.originality.dropped.length} câu quá giống video gốc.</p>}
            {editingOut ? (
              <div className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-muted">Lời đọc (sửa trực tiếp)</span>
                  <textarea
                    aria-label="Sửa trực tiếp lời đọc"
                    rows={7}
                    maxLength={4000}
                    value={outScriptEdit}
                    onChange={(e) => setOutScriptEdit(e.target.value)}
                    className={field}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-muted">Caption (sửa trực tiếp)</span>
                  <textarea
                    aria-label="Sửa trực tiếp caption"
                    rows={2}
                    maxLength={1000}
                    value={outCaptionEdit}
                    onChange={(e) => setOutCaptionEdit(e.target.value)}
                    className={field}
                  />
                </label>
                <button type="button" onClick={() => setEditingOut(false)} className="text-xs font-semibold text-primary hover:underline">
                  Quay lại chọn câu viết lại
                </button>
              </div>
            ) : (
              <>
                <ol className="space-y-1 text-sm" aria-label="Lời đọc">
                  {out.narration.map((l, i) => (
                    <li key={i} className={`flex items-start gap-2 rounded-lg px-1 py-0.5 ${out.regen?.includes(i) ? "bg-primary/8" : ""}`}>
                      <input
                        type="checkbox"
                        aria-label={`Viết lại câu ${i + 1}`}
                        checked={pick.includes(i)}
                        onChange={(e) => setPick((p) => (e.target.checked ? [...p, i] : p.filter((x) => x !== i)))}
                        className="mt-1 shrink-0"
                      />
                      <span className="w-5 shrink-0 text-right text-muted">{i + 1}.</span>
                      <span className="min-w-0">{l}</span>
                    </li>
                  ))}
                </ol>
                <p className="text-xs text-muted">Sửa vài chỗ: tích các câu chưa ưng rồi bấm “Viết lại câu đã chọn” — hoặc bấm “Sửa trực tiếp tại đây” để tự sửa toàn bộ.</p>
                <div>
                  <p className="text-xs font-semibold text-muted">Caption</p>
                  <p className="whitespace-pre-line text-sm">{out.caption}</p>
                </div>
              </>
            )}
            {out.disclosure && <p className="text-xs text-muted">Bình luận đầu tiên: {out.first_comment.split("\n")[0]} · {out.disclosure}</p>}
            <div className="flex flex-wrap gap-2 pt-1">
              {out.product_id ? (
                <button type="button" onClick={() => void createWithProduct()} disabled={busyNow !== null} className={primary}>
                  <Wand2 size={16} /> {busyNow === "create" ? "Đang chia cảnh..." : "Tạo video với sản phẩm này"}
                </button>
              ) : (
                <>
                  <button type="button" onClick={() => void createNow()} disabled={busyNow !== null} className={primary}>
                    <Wand2 size={16} /> {busyNow === "create" ? "Đang chia cảnh..." : "Tạo video từ bản này"}
                  </button>
                  <button type="button" onClick={useInFree} className="rounded-full border border-border px-4 py-2 text-sm font-semibold hover:bg-surface">
                    Sửa thêm rồi mới tạo
                  </button>
                </>
              )}
              {!editingOut && (
                <button type="button" onClick={startInlineEdit} className="rounded-full border border-border px-4 py-2 text-sm font-semibold hover:bg-surface">
                  <FileEdit size={15} className="mr-1 inline" /> Sửa trực tiếp tại đây
                </button>
              )}
              {r.own_footage && (
                <button type="button" onClick={() => void fromFootage()} disabled={busyNow !== null} className="rounded-full border border-primary px-4 py-2 text-sm font-semibold text-primary hover:bg-primary/8">
                  <Film size={16} className="mr-1 inline" /> {busyNow === "footage" ? "Đang tạo..." : "Dùng lại cảnh quay của tôi"}
                </button>
              )}
              {!editingOut && (
                <>
                  <button type="button" onClick={() => void write(pick)} disabled={busyNow !== null || pick.length === 0} className="rounded-full border border-border px-4 py-2 text-sm font-semibold hover:bg-surface disabled:opacity-50">
                    Viết lại câu đã chọn{pick.length ? ` (${pick.length})` : ""}
                  </button>
                  <button type="button" onClick={() => void write()} disabled={busyNow !== null} className="rounded-full border border-border px-4 py-2 text-sm font-semibold hover:bg-surface">
                    Viết lại cả bài
                  </button>
                </>
              )}
            </div>
            {r.own_footage ? (
              <p className="text-xs text-muted">“Dùng lại cảnh quay của tôi”: video mới dùng chính cảnh quay bạn tải lên — cắt khung 9:16, zoom / lia chậm, giọng đọc và phụ đề mới.</p>
            ) : (
              <p className="text-xs text-muted">Video {r.source_kind === "youtube" ? "YouTube" : "này"} chỉ dùng để học nội dung. ReelAff không dùng lại hình của video người khác — lật hay cắt khung không làm thay đổi bản quyền. Muốn dùng lại cảnh quay: tải lên video do bạn quay và tích “tôi có quyền sử dụng”.</p>
            )}
          </div>
        )}
        </>
        )}
        <p className="text-xs text-muted">
          ReelAff chỉ dùng lại cảnh quay khi đó là video bạn tự tải lên và xác nhận có quyền sử dụng; video của người khác chỉ dùng để học nội dung.
        </p>
      </div>
    </Card>
  );
}

export function ReferencesView({ initialId = null, initialMode = "structure" }: { initialId?: number | null; initialMode?: "structure" | "remix" } = {}) {
  const list = useApi(api.references);
  const [selectedId, setSelectedId] = useState<number | null>(initialId);
  if (list.error) return <LoadError error={list.error} onRetry={list.reload} />;
  if (list.loading || !list.data) return <PageSkeleton cards={2} />;
  const refs = list.data;
  const selected = refs.find((r) => r.id === selectedId) ?? refs[0] ?? null;

  async function remove(id: number) {
    await api.deleteReference(id);
    if (selectedId === id) setSelectedId(null);
    list.reload();
  }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[380px_minmax(0,1fr)]">
      <div className="min-w-0 space-y-6 xl:sticky xl:top-[88px]">
        <AddReference
          onAdded={(r) => {
            setSelectedId(r.id);
            list.reload();
          }}
        />
        <Card title={`Mẫu tham khảo (${refs.length})`}>
          {refs.length === 0 ? (
            <p className="text-sm text-muted">Chưa có mẫu nào. Phân tích một video để lưu vào đây.</p>
          ) : (
            <ul className="space-y-1" aria-label="Danh sách mẫu tham khảo">
              {refs.map((r) => (
                <li key={r.id} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setSelectedId(r.id)}
                    aria-current={selected?.id === r.id ? "true" : undefined}
                    className={`min-w-0 flex-1 rounded-xl px-3 py-2 text-left transition ${selected?.id === r.id ? "bg-primary/12 text-primary" : "hover:bg-surface-2"}`}
                  >
                    <span className="block truncate text-sm font-semibold">{r.title}</span>
                    <span className="block truncate text-xs text-muted">
                      {SOURCE_LABEL[r.source_kind]}
                      {r.attribution ? ` · ${r.attribution}` : ""}
                    </span>
                  </button>
                  <button type="button" aria-label={`Xoá mẫu ${r.title}`} onClick={() => void remove(r.id)} className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-danger">
                    <Trash2 size={15} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <div className="min-w-0 space-y-6">
        {selected ? (
          <>
            <div data-arrival-target={selected.id === initialId ? "" : undefined}>
            <Card title={selected.title}>
              <AnalysisPanel r={selected} />
              <Link href={createFromRef(selected.id)} className={`${primary} mt-4`}>
                <Wand2 size={16} /> Làm video từ mẫu này
              </Link>
            </Card>
            </div>
            <ApplyPanel key={selected.id} r={selected} initialMode={selected.id === initialId ? initialMode : "structure"} />
          </>
        ) : (
          <Card>
            <EmptyState
              icon={BookOpenCheck}
              title="Học từ video hay để làm video của bạn hay hơn"
              description="Dán link YouTube Shorts, tải video hoặc dán lời thoại. AI chỉ ra cách mở đầu, nhịp độ, kỹ thuật giữ chân và điểm yếu — rồi viết nội dung mới theo giọng Vẹt."
            />
          </Card>
        )}
      </div>
    </div>
  );
}

function FidelityBadge({ f, mode, topic }: { f: NonNullable<ReferenceApply["fidelity"]>; mode: string; topic: string }) {
  const label = mode === "remix" ? "Giữ đúng ý chính" : "Đúng chủ đề mới";
  return (
    <div className="space-y-1.5">
      <p className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${f.ok ? "bg-green/12 text-green" : "bg-danger/12 text-danger"}`}>
        <Target size={14} aria-hidden />
        {f.ok ? `${label} (${f.score.toLocaleString("vi-VN")}/10)` : `Chưa giữ đúng ý chính (${f.score.toLocaleString("vi-VN")}/10) — nên viết lại`}
        {f.retried && f.ok && <span className="font-normal opacity-80">· đã tự viết lại 1 lần</span>}
      </p>
      {mode === "remix" && <p className="text-xs text-muted">Ý chính: {topic}</p>}
      {!f.ok && f.reason && <p className="text-xs text-danger">{f.reason}</p>}
      {f.missing.length > 0 && <p className="text-xs text-amber">Còn thiếu: {f.missing.join(" · ")}</p>}
      {f.unverified.length > 0 && (
        <div className="rounded-xl bg-amber/10 px-3 py-2 text-xs text-amber">
          <p className="font-semibold">Thông tin cần kiểm tra (không có trong video gốc):</p>
          <ul className="ml-4 list-disc">
            {f.unverified.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function EngageBadge({ e }: { e: NonNullable<ReferenceApply["engagement"]> }) {
  const n = (x: number) => x.toLocaleString("vi-VN");
  return (
    <div className="space-y-1">
      <p className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${e.ok ? "bg-green/12 text-green" : "bg-amber/12 text-amber"}`}>
        <Flame size={14} aria-hidden />
        Độ cuốn hút {n(e.score)}/10 (bản gốc {n(e.source)}/10)
        {e.retried && <span className="font-normal opacity-80">· đã tự viết lại cho cuốn hút hơn</span>}
      </p>
      <p className="text-xs text-muted">
        Mở đầu {e.hook} · Tò mò {e.curiosity} · Trả lời {e.payoff} · Năng lượng {e.energy}
      </p>
      {!e.ok && e.note && <p className="text-xs text-amber">{e.note}</p>}
      {e.bland.length > 0 && <p className="text-xs text-amber">Còn câu sáo rỗng: {e.bland.map((b) => `“${b}”`).join(", ")}</p>}
    </div>
  );
}
