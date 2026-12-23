"use client";

import { Lightbulb, Sparkles, Wand2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { preVideoSteps } from "@/features/workflow/steps";
import { Stepper } from "@/features/workflow/VideoStepper";

import { Card } from "@/components/ui/Card";
import { Notice } from "@/components/ui/Feedback";
import { LoadError, PageSkeleton } from "@/components/ui/PageState";
import { AiSourceBanner } from "@/features/ideas/AiSourceBanner";
import { findSlots, removeSlots } from "@/features/ideas/slots";
import { SETTING_COLORS } from "@/features/storyboard/labels";
import { api } from "@/lib/api";
import type { Aspect, Idea, IdeasResult, ScriptsResult, SettingId } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const field = "w-full rounded-xl bg-surface-2 px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-primary/60";
const chip = "rounded-full px-3 py-1 text-xs";

/**
 * Video nội dung tự do (không cần sản phẩm): chủ đề → ý tưởng → 2 kịch bản → chia cảnh.
 * Không có link tiếp thị nên video không có dòng công khai và không mời xem link ở bình luận.
 */
export function FreeVideoForm() {
  const options = useApi(api.freeformOptions);
  const voices = useApi(api.voices);
  const router = useRouter();
  const [topic, setTopic] = useState("");
  const [pillar, setPillar] = useState("");
  const [useFriend, setUseFriend] = useState(false);
  const [setting, setSetting] = useState<SettingId>("studio");
  const [ideas, setIdeas] = useState<IdeasResult | null>(null);
  const [idea, setIdea] = useState<Idea | null>(null);
  const [scripts, setScripts] = useState<ScriptsResult | null>(null);
  const [script, setScript] = useState("");
  const [caption, setCaption] = useState<string | undefined>();
  const [working, setWorking] = useState<"ideas" | "scripts" | "create" | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (options.error) return <LoadError error={options.error} onRetry={options.reload} />;
  if (options.loading || !options.data) return <PageSkeleton cards={2} />;
  const opts = options.data;
  const friend = opts.friend.name;
  const slots = findSlots(script);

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
    setCaption([v.caption, v.hashtags.join(" ")].filter(Boolean).join("\n\n"));
  }

  async function brainstorm() {
    const r = await guard("ideas", () => api.generateTopicIdeas(topic, useFriend));
    if (r) {
      setIdeas(r);
      setIdea(null);
      setScripts(null);
    }
  }

  async function writeFor(i: Idea) {
    const r = await guard("scripts", () => api.ideaScripts(i.id, useFriend));
    if (r) {
      setIdea(i);
      setScripts(r);
      applyVariant(r, 0);
    }
  }

  async function suggest() {
    const r = await guard("scripts", () => api.suggestTopicScripts(topic, pillar || opts.pillars[0], useFriend));
    if (r) {
      setIdea(null);
      setScripts(r);
      applyVariant(r, 0);
    }
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (slots.length) return;
    const f = new FormData(e.currentTarget);
    const sb = await guard("create", () =>
      api.createVideo({
        product_id: null,
        topic: topic.trim() || idea?.hook || "",
        setting,
        use_friend: useFriend,
        friend_voice: String(f.get("friend_voice") || "") || undefined,
        script,
        caption,
        idea_id: idea?.id,
        voice: String(f.get("voice") || "") || undefined,
        aspect: (String(f.get("aspect")) || "9:16") as Aspect,
      }),
    );
    if (sb) router.push(`/videos/${sb.video.id}`);
  }

  return (
    <div className="max-w-3xl space-y-6">
      <Stepper steps={preVideoSteps(script.trim() ? "script" : "idea", script.trim() ? "#script" : "#topic")} sticky={false} />
      {error && <Notice kind="error">{error}</Notice>}

      <span id="topic" className="block scroll-mt-24" aria-hidden />
      <Card title="1. Chủ đề và nhân vật" className="animate-fade-up space-y-4">
        <label className="block space-y-1">
          <span className="text-sm font-medium">Vẹt nói về gì?</span>
          <input
            aria-label="Chủ đề video"
            className={field}
            maxLength={120}
            value={topic}
            onChange={(e) => setTopic(e.target.value)}
            placeholder="Ví dụ: ngủ trưa bao lâu là vừa, mẹo bảo quản rau, vì sao lá cây màu xanh…"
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
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => void brainstorm()}
            disabled={working !== null}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-accent hover:brightness-95 disabled:opacity-60"
          >
            <Lightbulb size={16} /> {working === "ideas" ? "Vẹt đang nghĩ..." : "Vẹt lên ý tưởng"}
          </button>
          <button
            type="button"
            onClick={() => void suggest()}
            disabled={working !== null}
            className="inline-flex items-center gap-2 rounded-full bg-surface-2 px-4 py-2 text-sm font-semibold text-primary hover:brightness-125 disabled:opacity-60"
          >
            <Sparkles size={16} /> {working === "scripts" && !ideas ? "Vẹt đang viết..." : "Gợi ý kịch bản ngay"}
          </button>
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
                      disabled={working !== null}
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

      <Card title="2. Bối cảnh" className="animate-fade-up">
        <div role="radiogroup" aria-label="Bối cảnh" className="grid grid-cols-2 gap-2 sm:grid-cols-4">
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

      <span id="script" className="block scroll-mt-24" aria-hidden />
      <Card title="3. Kịch bản" className="animate-fade-up">
        <form onSubmit={onSubmit} className="space-y-4">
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
                    className={`${chip} ${script === v.script ? "bg-primary text-on-accent" : "bg-surface-2 hover:brightness-125"}`}
                  >
                    {v.title}
                  </button>
                ))}
              </div>
            </div>
          )}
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
            <label className="block space-y-1">
              <span className="text-sm font-medium">Giọng Vẹt</span>
              <select name="voice" aria-label="Giọng đọc" className={field} defaultValue="">
                <option value="">Mặc định</option>
                {(voices.data ?? []).map((v) => (
                  <option key={v}>{v}</option>
                ))}
              </select>
            </label>
            {useFriend && (
              <label className="block space-y-1">
                <span className="text-sm font-medium">Giọng {friend}</span>
                <select name="friend_voice" aria-label="Giọng bạn diễn" className={field} defaultValue="">
                  <option value="">Giống giọng Vẹt</option>
                  {(voices.data ?? []).map((v) => (
                    <option key={v}>{v}</option>
                  ))}
                </select>
              </label>
            )}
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
            disabled={working !== null || slots.length > 0 || script.trim().length < 20}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-on-accent hover:brightness-95 disabled:opacity-60"
          >
            <Wand2 size={16} /> {working === "create" ? "Đang chia cảnh..." : "Chia cảnh"}
          </button>
        </form>
      </Card>
    </div>
  );
}
