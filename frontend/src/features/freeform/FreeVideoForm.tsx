"use client";

import { VoiceField } from "@/features/voices/VoicePicker";
import { BookOpenCheck, Lightbulb, RotateCcw, Sparkles, Wand2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { preVideoSteps } from "@/features/workflow/steps";
import { Stepper } from "@/features/workflow/VideoStepper";

import { Card } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Feedback";
import { LoadError, PageSkeleton } from "@/components/ui/PageState";
import { AiSourceBanner } from "@/features/ideas/AiSourceBanner";
import { MainContentWriter } from "@/features/ideas/MainContentWriter";
import { findSlots, removeSlots } from "@/features/ideas/slots";
import { SETTING_COLORS } from "@/features/storyboard/labels";
import { api } from "@/lib/api";
import { useBgTask } from "@/lib/useBgTask";
import type { AiSettings, Aspect, Idea, IdeasResult, ScriptsResult, SettingId, Preset } from "@/lib/types";
import { useApi } from "@/lib/useApi";
import type { CastInit } from "@/features/auto/AutoView";

const field = "w-full rounded-xl bg-surface-2 px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-primary/60";
const chip = "rounded-full px-3 py-1 text-xs";
export const DRAFT_KEY = "reelaff.draft.free";

type Draft = { topic: string; pillar: string; useFriend: boolean; setting: SettingId; script: string; caption: string; scriptFor?: string };

/** Nháp lưu trên trình duyệt: tải lại trang / quay lại sau vẫn còn chủ đề và kịch bản đang viết. */
function loadDraft(): Partial<Draft> {
  try {
    return JSON.parse(window.localStorage.getItem(DRAFT_KEY) || "{}") as Partial<Draft>;
  } catch {
    return {};
  }
}

/** Cuộn tới bước tiếp theo sau khi AI viết xong (tự sang bước). */
function goTo(id: string) {
  document.getElementById(id)?.scrollIntoView?.({ behavior: "smooth", block: "start" });
}

/**
 * Video nội dung tự do (không cần sản phẩm): chủ đề → ý tưởng → 2 kịch bản → chia cảnh.
 * Không có link tiếp thị nên video không có dòng công khai và không mời xem link ở bình luận.
 */
export function FreeVideoForm({ embedded = false, preset = "", cast }: { embedded?: boolean; preset?: Preset; cast?: CastInit } = {}) {
  const options = useApi(api.freeformOptions);
  const voices = useApi(api.voices);
  const router = useRouter();
  const [draft] = useState(loadDraft);
  const [topic, setTopic] = useState(draft.topic ?? "");
  const [pillar, setPillar] = useState(draft.pillar ?? "");
  const [useFriend, setUseFriend] = useState(draft.useFriend ?? false);
  const [setting, setSetting] = useState<SettingId>(draft.setting ?? "studio");
  const [aiInfo, setAiInfo] = useState<AiSettings | null>(null);
  const [ideas, setIdeas] = useState<IdeasResult | null>(null);
  const [idea, setIdea] = useState<Idea | null>(null);
  const [scripts, setScripts] = useState<ScriptsResult | null>(null);
  const [script, setScript] = useState(draft.script ?? "");
  const [caption, setCaption] = useState(draft.caption ?? "");
  // chủ đề mà kịch bản hiện có được viết cho (AI / video mẫu); khác chủ đề đang nhập thì báo
  const [scriptFor, setScriptFor] = useState<string | undefined>(draft.scriptFor);
  const [working, setWorking] = useState<"ideas" | "scripts" | "create" | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.aiSettings().then(setAiInfo, () => undefined);
  }, []);
  useEffect(() => {
    try {
      const d: Draft = { topic, pillar, useFriend, setting, script, caption, scriptFor };
      if (topic || script || caption) window.localStorage.setItem(DRAFT_KEY, JSON.stringify(d));
      else window.localStorage.removeItem(DRAFT_KEY);
    } catch {
      /* trình duyệt chặn localStorage */
    }
  }, [topic, pillar, useFriend, setting, script, caption, scriptFor]);

  // AI chạy nền: rời trang giữa chừng, quay lại vẫn nhận ý tưởng / kịch bản.
  const ideasBg = useBgTask<IdeasResult>("free:ideas", (r) => {
    setIdeas(r);
    setIdea(null);
    setScripts(null);
  }, setError);
  const scriptsBg = useBgTask<ScriptsResult>("free:scripts", (r) => {
    setScripts(r);
    const v = r.variants[0];
    if (v) {
      setScript(v.script);
      setScriptFor(r.for_topic ?? "");
      setCaption([v.caption, v.hashtags.join(" ")].filter(Boolean).join("\n\n"));
    }
  }, setError);
  const workingNow = working ?? (ideasBg.running ? "ideas" : scriptsBg.running ? "scripts" : null);

  if (options.error) return <LoadError error={options.error} onRetry={options.reload} />;
  if (options.loading || !options.data) return <PageSkeleton cards={2} />;
  const opts = options.data;
  const friend = opts.friend.name;
  const slots = findSlots(script);
  const sentencesCount = script
    .split(/\n+/)
    .map((x) => x.trim())
    .filter(Boolean).length;
  const wordCount = script.trim() ? script.trim().split(/\s+/).length : 0;
  const estSeconds = Math.round(wordCount / 2.8);

  async function guard<T>(kind: typeof working, fn: () => Promise<T>) {
    setWorking(kind);
    setError(null);
    try {
      return await fn();
    } catch (err) {
      setError((err as Error).message);
      return undefined;
    } finally {
      setWorking(null);
    }
  }

  function applyVariant(r: ScriptsResult, i: number) {
    const v = r.variants[i];
    setScript(v.script);
    setScriptFor(r.for_topic ?? topic.trim());
    setCaption([v.caption, v.hashtags.join(" ")].filter(Boolean).join("\n\n"));
  }

  async function brainstorm() {
    const r = await guard("ideas", () => ideasBg.run(() => api.generateTopicIdeas(topic, useFriend)));
    if (r) {
      setIdeas(r);
      setIdea(null);
      setScripts(null);
    }
  }

  async function writeFor(i: Idea) {
    const r = await guard("scripts", () => scriptsBg.run(() => api.ideaScripts(i.id, useFriend).then((x) => ({ ...x, for_topic: topic.trim() }))));
    if (r) {
      setIdea(i);
      setScripts(r);
      applyVariant(r, 0);
      goTo("script");
    }
  }

  async function suggest() {
    const r = await guard("scripts", () => scriptsBg.run(() => api.suggestTopicScripts(topic, pillar || opts.pillars[0], useFriend).then((x) => ({ ...x, for_topic: topic.trim() }))));
    if (r) {
      setIdea(null);
      setScripts(r);
      applyVariant(r, 0);
      goTo("script");
    }
  }

  function clearDraft() {
    setTopic("");
    setScript("");
    setCaption("");
    setScriptFor(undefined);
    setIdeas(null);
    setIdea(null);
    setScripts(null);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (slots.length) return;
    const f = new FormData(e.currentTarget);
    const titleText = topic.trim() || idea?.hook || "";
    const sb = await guard("create", () =>
      api.createVideo({
        ...(preset ? { preset } : {}),
        ...(cast?.host_id ? { host_id: cast.host_id } : {}),
        ...(cast?.series_id ? { series_id: cast.series_id } : {}),
        product_id: null,
        topic: titleText,
        title: titleText || undefined,
        setting,
        use_friend: useFriend,
        friend_voice: String(f.get("friend_voice") || "") || undefined,
        script,
        caption: caption.trim() || undefined,
        idea_id: idea?.id,
        voice: String(f.get("voice") || "") || undefined,
        aspect: (String(f.get("aspect")) || "9:16") as Aspect,
      }),
    );
    if (sb) {
      try {
        window.localStorage.removeItem(DRAFT_KEY);
      } catch {
        /* bỏ qua */
      }
      router.push(`/videos/${sb.video.id}`);
    }
  }

  return (
    <div className="space-y-6">
      {!embedded && <Stepper steps={preVideoSteps(script.trim() ? "script" : "idea", script.trim() ? "#script" : "#topic")} sticky={false} />}
      {error && <Notice kind="error">{error}</Notice>}
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-6">

      <span id="topic" className="block scroll-mt-24" aria-hidden />
      <Card
        title="1. Tiêu đề và chủ đề video"
        subtitle="Nhập tiêu đề, rồi để AI (Gemini / Claude) tự gợi ý kịch bản chi tiết, caption và hashtag."
        className="animate-fade-up space-y-4"
      >
        <label className="block space-y-1.5">
          <span className="text-sm font-medium">Tiêu đề / chủ đề video</span>
          <input
            aria-label="Chủ đề video"
            className={field}
            maxLength={120}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Ví dụ: Bí quyết giảm cân bền vững, Tại sao tập mãi không lên cơ?, 5 thói quen buổi sáng…"
          />
        </label>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-1 flex-col gap-1 text-sm">
            <span className="font-medium">Chủ đề kênh</span>
            <select aria-label="Chủ đề kênh" className={field} value={pillar || opts.pillars[0]} onChange={(e) => setPillar(e.target.value)}>
              {opts.pillars.map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          <label className="inline-flex items-center gap-2 pb-2 text-sm">
            <input type="checkbox" checked={useFriend} onChange={(e) => setUseFriend(e.target.checked)} />
            <span className="inline-block size-3 rounded-full" style={{ background: opts.friend.color }} aria-hidden />
            Thêm bạn diễn “{friend}” (cảnh thoại)
          </label>
        </div>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <button
            type="button"
            onClick={() => void suggest()}
            disabled={workingNow !== null}
            className={`inline-flex cursor-pointer items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition disabled:opacity-60 ${
              script.trim() ? "border border-border bg-surface-2 text-text hover:brightness-110" : "bg-primary text-on-accent hover:brightness-95"
            }`}
          >
            <Sparkles size={16} /> {workingNow === "scripts" && !ideas ? "AI đang viết chi tiết..." : script.trim() ? "Viết lại bằng AI" : "Viết kịch bản bằng AI"}
          </button>
          <button
            type="button"
            onClick={() => void brainstorm()}
            disabled={workingNow !== null}
            className="inline-flex cursor-pointer items-center gap-1.5 text-sm font-semibold text-primary hover:underline disabled:opacity-60"
          >
            <Lightbulb size={15} /> {workingNow === "ideas" ? "Vẹt đang nghĩ..." : "hoặc xem ý tưởng trước"}
          </button>
          {aiInfo && (
            <span className="text-xs text-muted sm:ml-auto">
              AI: <b className="text-text">{aiInfo.active_label}</b>{" "}
              {!aiInfo.active && (
                <Link href="/settings?tab=connections#gemini" className="text-primary hover:underline">
                  (Cài khoá Gemini)
                </Link>
              )}
            </span>
          )}
        </div>
        {ideas && (
          <div className="space-y-3" aria-label="Ý tưởng của Vẹt">
            <AiSourceBanner source={ideas.source} error={ideas.ai_error} />
            <ul className="grid gap-3 sm:grid-cols-2">
              {ideas.ideas.map((i) => (
                <li key={i.id}>
                  <article aria-label={`Ý tưởng: ${i.hook}`} className={`h-full space-y-2 rounded-2xl bg-surface-2 p-4 ${idea?.id === i.id ? "ring-2 ring-primary" : ""}`}>
                    <span className={`${chip} bg-lilac/20 text-lilac`}>{i.pillar}</span>
                    <p className="font-semibold">“{i.hook}”</p>
                    <p className="text-sm text-muted">{i.angle}</p>
                    <button
                      type="button"
                      onClick={() => void writeFor(i)}
                      disabled={workingNow !== null}
                      className="text-sm font-semibold text-primary hover:underline disabled:opacity-60"
                    >
                      Viết kịch bản
                    </button>
                  </article>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Card>


      <span id="script" className="block scroll-mt-24" aria-hidden />
      <Card
        title="2. Nội dung chi tiết & kịch bản"
        subtitle={script.trim() ? `${sentencesCount} câu · ước lượng ~${estSeconds} giây đọc` : "Bấm “Viết kịch bản bằng AI” ở mục 1 hoặc tự nhập từng dòng lời đọc."}
        className="animate-fade-up"
      >
        <form onSubmit={onSubmit} className="space-y-4">
          <MainContentWriter
            topic={topic}
            ideaId={idea?.id}
            onUse={(v) => {
              setScript(v.script);
              setCaption(v.caption);
            }}
          />
          {scripts && (
            <div className="space-y-2">
              {!ideas && <AiSourceBanner source={scripts.source} error={scripts.ai_error} />}
              <div role="radiogroup" aria-label="Phương án kịch bản" className="flex flex-wrap gap-2">
                {scripts.variants.map((v, i) => (
                  <button
                    key={i}
                    type="button"
                    role="radio"
                    aria-checked={script === v.script}
                    onClick={() => applyVariant(scripts, i)}
                    className={`${chip} cursor-pointer ${script === v.script ? "bg-primary font-semibold text-on-accent" : "bg-surface-2 hover:brightness-125"}`}
                  >
                    {v.title}
                  </button>
                ))}
              </div>
            </div>
          )}
          {script.trim() && scriptFor !== undefined && scriptFor !== topic.trim() && (
            <div role="status" className="space-y-2 rounded-2xl bg-amber/10 px-4 py-3 text-sm">
              <p>
                Kịch bản bên dưới viết cho {scriptFor ? `chủ đề “${scriptFor}”` : "chủ đề trước đó"}, không phải “{topic.trim() || "chủ đề đang trống"}”.
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={`${chip} bg-surface-2 hover:brightness-125`} onClick={() => setScriptFor(topic.trim())}>
                  Vẫn dùng cho chủ đề mới
                </button>
                <button
                  type="button"
                  className={`${chip} bg-surface-2 hover:brightness-125`}
                  onClick={() => {
                    setScript("");
                    setCaption("");
                    setScripts(null);
                    setScriptFor(undefined);
                  }}
                >
                  Xoá kịch bản cũ
                </button>
              </div>
            </div>
          )}
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Lời thoại chi tiết (mỗi dòng một câu / lượt nói)</span>
            <textarea
              aria-label="Kịch bản"
              required
              minLength={20}
              maxLength={4000}
              rows={9}
              value={script}
              onChange={(e) => setScript(e.target.value)}
              placeholder={`Mỗi dòng một câu. Muốn có thoại thì bắt đầu dòng bằng “Vẹt:” hoặc “${friend}:”.`}
              className={field}
            />
          </label>
          <label className="block space-y-1.5">
            <span className="text-sm font-medium">Caption & hashtag bài đăng (tự gợi ý kèm theo)</span>
            <textarea
              aria-label="Caption bài đăng"
              maxLength={1000}
              rows={3}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Caption và hashtag sẽ tự điền khi gợi ý kịch bản (hoặc nhập tay, không chèn link)."
              className={field}
            />
          </label>
          {slots.length > 0 ? (
            <div className="space-y-1 rounded-xl bg-amber/10 px-3 py-2 text-xs" data-testid="slots">
              <p>
                Còn {slots.length} chỗ [trong ngoặc vuông]. Vẹt không bịa thông tin: hãy điền nội dung bạn đã kiểm tra (có nguồn) hoặc bỏ đi.
              </p>
              <button type="button" className="text-primary hover:underline" onClick={() => setScript(removeSlots(script))}>
                Bỏ các chỗ trống
              </button>
            </div>
          ) : (
            script && <p className="text-xs text-green">Không còn chỗ trống. Sẵn sàng chia cảnh.</p>
          )}
          <p className="text-xs text-muted">
            Video không gắn sản phẩm nên <strong>không</strong> có dòng công khai tiếp thị và không mời xem link. Lời kết gợi ý: “{opts.soft_cta}”. Không đưa lời khuyên y tế, tài chính, pháp lý.
          </p>
          <div className="grid gap-4 md:grid-cols-3">
            <VoiceField name="voice" label="Giọng người dẫn" ariaLabel="Giọng đọc" emptyLabel="Mặc định" voices={voices.data ?? []} className={field} defaultValue={cast?.voice ?? ""} />
            {useFriend && <VoiceField name="friend_voice" label={`Giọng ${friend}`} ariaLabel="Giọng bạn diễn" emptyLabel="Giống giọng người dẫn" voices={voices.data ?? []} className={field} />}
            <fieldset className="space-y-1">
              <legend className="text-sm font-medium">Tỉ lệ khung hình</legend>
              <div className="flex gap-3 pt-1 text-sm">
                {(["9:16", "1:1", "16:9"] as const).map((a) => (
                  <label key={a} className="inline-flex items-center gap-1.5">
                    <input type="radio" name="aspect" value={a} defaultChecked={a === "9:16"} className="accent-[var(--color-primary)]" />
                    {a}
                  </label>
                ))}
              </div>
            </fieldset>
          </div>
          <button
            type="submit"
            disabled={workingNow !== null || slots.length > 0 || script.trim().length < 20}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-on-accent hover:brightness-95 disabled:opacity-60"
          >
            <Wand2 size={16} /> {workingNow === "create" ? "Đang chia cảnh..." : "Chia cảnh"}
          </button>
        </form>
      </Card>
      </div>
      <aside aria-label="Tuỳ chọn video" className="min-w-0 space-y-6 xl:sticky xl:top-[88px]">
      <Card title="Bối cảnh" className="animate-fade-up">
        <div role="radiogroup" aria-label="Bối cảnh" className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-2">
          {opts.settings.map((s) => {
            const [a, b] = SETTING_COLORS[s.id] ?? ["#333", "#111"];
            return (
              <button
                key={s.id}
                type="button"
                role="radio"
                aria-checked={setting === s.id}
                onClick={() => setSetting(s.id)}
                className={`overflow-hidden rounded-2xl bg-surface-2 text-left text-sm ${setting === s.id ? "ring-2 ring-primary" : "hover:brightness-125"}`}
              >
                <span aria-hidden className="block h-14" style={{ background: `linear-gradient(180deg, ${a} 62%, ${b} 62%)` }} />
                <span className="block px-3 py-2">{s.label}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-xs text-muted">Bối cảnh vẽ sẵn, dùng khi cảnh không có cảnh nền. Ở trang Phân cảnh vẫn chọn được video/ảnh Pexels, Pixabay cho từng cảnh.</p>
      </Card>
        <Card title="Tóm tắt" className="animate-fade-up">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Chủ đề</dt>
              <dd className="min-w-0 truncate text-right font-medium">{topic.trim() || "—"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Kịch bản</dt>
              <dd className="font-medium">{script.trim() ? `${sentencesCount} câu · ~${estSeconds}s` : "Chưa có"}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-muted">Chỗ cần điền</dt>
              <dd className={`font-medium ${slots.length ? "text-amber" : ""}`}>{slots.length}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-muted">Nháp tự lưu trên trình duyệt này.</p>
          {(topic || script || caption) && (
            <button type="button" onClick={clearDraft} className="mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-text">
              <RotateCcw size={13} /> Bỏ nháp, làm lại từ đầu
            </button>
          )}
        </Card>
        <Link
          href="/references"
          className="lift flex items-start gap-3 rounded-[24px] border border-border bg-surface p-5 shadow-[var(--shadow-card)] hover:border-primary/40"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-lilac/15 text-lilac">
            <BookOpenCheck size={20} />
          </span>
          <span>
            <span className="block font-semibold">Học từ video mẫu</span>
            <span className="block text-sm text-muted">Dán link YouTube, tải video hoặc dán lời thoại để AI phân tích cấu trúc, rồi viết kịch bản mới theo giọng Vẹt.</span>
          </span>
        </Link>
      </aside>
      </div>
    </div>
  );
}
