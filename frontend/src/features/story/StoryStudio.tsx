"use client";

import { BookHeart, Brain, CheckCircle2, Clapperboard, Coins, ListChecks, Plus, Trash2, Users, Wand2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { Button, Card } from "@/components/ui/Card";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { useToast } from "@/components/ui/Toast";
import { RulesList } from "@/features/rules/RulesPanel";
import { VoiceField } from "@/features/voices/VoicePicker";
import { api, ApiError } from "@/lib/api";
import type { EpisodeOutline, StepEstimate, Story, StoryCastInput, StoryEmotion, StoryEpisode, StoryInput, StoryLine, StoryOutline } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const field = "w-full rounded-2xl border border-border bg-surface-2/50 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary";
const STATE_LABEL: Record<StoryEpisode["state"], string> = { empty: "Chưa viết", written: "Đã viết · chờ duyệt", needs_fix: "Cần sửa", approved: "Đã duyệt lời" };
const STATE_CLS: Record<StoryEpisode["state"], string> = { empty: "bg-surface-2 text-muted", written: "bg-primary/10 text-primary", needs_fix: "bg-amber/15 text-amber", approved: "bg-green/15 text-green" };
const FMT_LABEL = { episode: "Tập có phần sau", final: "Tập cuối", standalone: "Tập lẻ" } as const;
const SECONDS = [60, 75, 90];
const vnd = (n: number) => `${Math.round(n).toLocaleString("vi-VN")} đ`;

function useAct() {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  async function act<T>(key: string, fn: () => Promise<T>, ok?: string): Promise<T | undefined> {
    setBusy(key);
    try {
      const r = await fn();
      if (ok) toast({ kind: "success", title: ok });
      return r;
    } catch (e) {
      toast({ kind: "error", title: (e as Error).message });
      return undefined;
    } finally {
      setBusy(null);
    }
  }
  return { busy, act };
}

/** Chi phí tối đa trước mỗi bước có gọi AI. */
function CostLine({ est }: { est?: StepEstimate }) {
  if (!est) return null;
  return (
    <p className="flex items-center gap-1.5 text-xs text-muted">
      <Coins size={13} aria-hidden />
      {est.has_key ? `Tối đa ${est.calls_max} lần gọi AI · ước tính tối đa ${vnd(est.vnd_max)}` : "Chưa có khoá AI: bước này làm tay, không tốn phí."}
    </p>
  );
}

// ---------- Tạo / sửa truyện ----------

function emptyInput(): StoryInput {
  return { name: "", mode: "series", premise: "", genre: "", episodes_planned: 3, seconds: 75, narrator_on: true, narrator_voice: "", setting: "studio", cast: [] };
}

export function inputOf(s: Story): StoryInput {
  return {
    name: s.name,
    mode: s.mode,
    premise: s.premise,
    genre: s.genre,
    episodes_planned: s.episodes_planned,
    seconds: s.seconds,
    narrator_on: s.narrator.on,
    narrator_voice: s.narrator.voice,
    setting: s.setting,
    cast: s.cast.map(({ character_id, role, gender, voice }) => ({ character_id, role, gender, voice })),
  };
}

function StoryForm({ story, onSaved }: { story?: Story; onSaved: (s: Story) => void }) {
  const lib = useApi(api.characters);
  const voices = useApi(api.voices);
  const [f, setF] = useState<StoryInput>(story ? inputOf(story) : emptyInput());
  const chars = (lib.data?.characters ?? []).filter((c) => !c.archived);
  const locked = !!story?.voices_locked;
  const picked = (id: number) => f.cast.find((m) => m.character_id === id);
  const toggle = (id: number) =>
    setF((p) => ({
      ...p,
      cast: picked(id) ? p.cast.filter((m) => m.character_id !== id) : p.cast.length >= 4 ? p.cast : [...p.cast, { character_id: id, role: "", gender: "", voice: "" }],
    }));
  const setMember = (id: number, patch: Partial<StoryCastInput>) => setF((p) => ({ ...p, cast: p.cast.map((m) => (m.character_id === id ? { ...m, ...patch } : m)) }));
  const ok = f.name.trim() && f.cast.length >= 2 && f.cast.length <= 4;
  const toast = useToast();
  const [voiceAsk, setVoiceAsk] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const save = async (reapply: StoryInput["reapply"] = "ask") => {
    setSaving(true);
    try {
      const s = story ? await api.updateStory(story.id, { ...f, reapply }) : await api.createStory(f);
      setVoiceAsk(null);
      const r = s.revoiced;
      toast({
        kind: "success",
        title: story ? "Đã lưu chuỗi" : "Đã tạo chuỗi kể chuyện",
        ...(r ? { description: `${r.changed} tập đổi giọng, ${r.scenes} cảnh chờ đọc lại${r.skipped ? `, ${r.skipped} tập đã đăng giữ nguyên` : ""}.` } : {}),
      });
      onSaved(s);
    } catch (e) {
      if (e instanceof ApiError && e.code === "voice_reread") setVoiceAsk(e.message);
      else toast({ kind: "error", title: (e as Error).message });
    } finally {
      setSaving(false);
    }
  };
  return (
    <div className="space-y-5">
      <div className="grid gap-4 md:grid-cols-2">
        <label className="block space-y-1 md:col-span-2">
          <span className="text-sm font-semibold">Tên chuỗi</span>
          <input className={field} maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Ví dụ: Chiếc chìa khoá đồng" />
        </label>
        <label className="block space-y-1 md:col-span-2">
          <span className="text-sm font-semibold">Ý tưởng</span>
          <textarea className={`${field} min-h-20`} maxLength={600} value={f.premise} onChange={(e) => setF({ ...f, premise: e.target.value })} placeholder="Chuyện gì xảy ra, ở đâu, ai muốn gì…" />
        </label>
        {f.mode === "single" ? (
          <p className="text-sm text-muted md:col-span-2">Truyện tập lẻ tạo trước đây: vẫn mở và dựng được như cũ. Video một tập mới làm ở Tạo video → Video lẻ.</p>
        ) : null}
        <div className="grid grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-sm font-semibold">Số tập</span>
            <input type="number" min={2} max={12} disabled={f.mode === "single"} className={field} value={f.mode === "single" ? 1 : f.episodes_planned} onChange={(e) => setF({ ...f, episodes_planned: Math.max(2, Math.min(12, Number(e.target.value) || 3)) })} />
          </label>
          <label className="block space-y-1">
            <span className="text-sm font-semibold">Mỗi tập</span>
            <select className={field} value={f.seconds} onChange={(e) => setF({ ...f, seconds: Number(e.target.value) })}>
              {SECONDS.map((s) => (
                <option key={s} value={s}>
                  {s} giây
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      <fieldset>
        <legend className="mb-1 text-sm font-semibold">Dàn nhân vật (2–4 người, từ Xưởng nhân vật)</legend>
        <p className="mb-2 text-xs text-muted">Mỗi người một giọng cố định cho cả truyện. Để trống giọng: app tự chọn giọng khác nhau, hợp giới tính.</p>
        <div className="flex flex-wrap gap-2">
          {chars.map((c) => (
            <button key={c.id} type="button" aria-pressed={!!picked(c.id)} disabled={locked} onClick={() => toggle(c.id)} className={`min-h-11 rounded-full border px-4 text-sm disabled:opacity-60 ${picked(c.id) ? "border-primary bg-primary/10 font-semibold" : "border-border bg-surface-2/50"}`}>
              {c.name}
            </button>
          ))}
          {!chars.length && <p className="text-sm text-muted">Chưa có nhân vật. Tạo ở Xưởng nhân vật trước.</p>}
        </div>
        <div className="mt-3 space-y-3">
          {f.cast.map((m) => {
            const c = chars.find((x) => x.id === m.character_id);
            return (
              <div key={m.character_id} className="grid gap-2 rounded-2xl bg-surface-2/40 p-3 md:grid-cols-[minmax(0,1fr)_120px_minmax(0,1.4fr)]">
                <label className="block space-y-1">
                  <span className="text-xs text-muted">{c?.name ?? "Nhân vật"} · vai</span>
                  <input className={field} maxLength={60} value={m.role} onChange={(e) => setMember(m.character_id, { role: e.target.value })} placeholder="cậu bé tò mò" />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs text-muted">Giới tính</span>
                  <select className={field} value={m.gender} onChange={(e) => setMember(m.character_id, { gender: e.target.value as StoryCastInput["gender"] })}>
                    <option value="">Không rõ</option>
                    <option value="Nam">Nam</option>
                    <option value="Nữ">Nữ</option>
                  </select>
                </label>
                <VoiceField label={<span className="text-xs text-muted">Giọng</span>} ariaLabel={`Giọng của ${c?.name ?? "nhân vật"}`} emptyLabel="Tự chọn" voices={voices.data ?? []} value={m.voice} onChange={(v) => setMember(m.character_id, { voice: v })} className={field} />
              </div>
            );
          })}
        </div>
        <div className="mt-3 grid gap-2 md:grid-cols-2">
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={f.narrator_on} disabled={locked} onChange={(e) => setF({ ...f, narrator_on: e.target.checked })} />
            Có người dẫn truyện (chỉ có giọng, nối cảnh)
          </label>
          {f.narrator_on && <VoiceField ariaLabel="Giọng người dẫn truyện" emptyLabel="Tự chọn" voices={voices.data ?? []} value={f.narrator_voice} onChange={(v) => setF({ ...f, narrator_voice: v })} className={field} />}
        </div>
        {locked && <p className="mt-2 text-xs text-muted">Đã dựng tập đầu: dàn nhân vật cố định. Đổi giọng thì app hỏi trước có áp cho các tập đã dựng không.</p>}
      </fieldset>
      <div className="flex justify-end">
        <Button variant="primary" disabled={!ok || saving} onClick={() => void save()}>
          <BookHeart size={15} aria-hidden /> {story ? "Lưu chuỗi" : "Tạo chuỗi"}
        </Button>
      </div>
      <ConfirmDialog
        open={voiceAsk !== null}
        title="Đổi giọng cho cả các tập đã dựng?"
        confirmLabel="Cả tập cũ"
        secondaryLabel="Chỉ tập mới"
        busy={saving}
        onCancel={() => setVoiceAsk(null)}
        onSecondary={() => void save("new")}
        onConfirm={() => void save("all")}
      >
        <p>{voiceAsk}</p>
        <p>“Chỉ tập mới”: tập đã dựng giữ giọng cũ. “Cả tập cũ”: các cảnh đó về nháp, app không tự đọc lại. Tập đã đăng giữ nguyên.</p>
      </ConfirmDialog>
    </div>
  );
}

/** Tạo chuỗi kể chuyện liền mạch (trong Nhân vật & chuỗi → Chuỗi video). */
export function NewStoryForm({ onSaved }: { onSaved: (s: Story) => void }) {
  return <StoryForm onSaved={onSaved} />;
}

// ---------- Dàn ý ----------

function OutlineCard({ story, onChange }: { story: Story; onChange: (s: Story) => void }) {
  const est = useApi(() => api.storyEstimate(story.id, "outline"), [story.id]);
  // Dàn ý mới từ máy chủ -> thẻ được dựng lại (key ở nơi gọi), không đồng bộ bằng effect
  const [draft, setDraft] = useState<StoryOutline | null>(story.outline);
  const { busy, act } = useAct();
  const lockedEps = new Set(story.episodes.filter((e) => e.state === "approved").map((e) => e.no));
  const setEp = (i: number, patch: Partial<EpisodeOutline>) => setDraft((d) => (d ? { ...d, episodes: d.episodes.map((e, j) => (j === i ? { ...e, ...patch } : e)) } : d));
  const dirty = JSON.stringify(draft) !== JSON.stringify(story.outline);
  return (
    <Card
      title="Dàn ý cả truyện"
      subtitle={story.outline_approved ? "Đã duyệt. Viết từng tập theo dàn ý này." : "Viết hoặc sửa dàn ý, rồi duyệt trước khi viết tập."}
      action={story.outline_approved ? <span className="rounded-full bg-green/15 px-3 py-1 text-xs font-semibold text-green">Đã duyệt</span> : null}
    >
      <div className="space-y-4">
        {!story.outline_approved && (!story.outline || est.data?.has_key) && (
          <div className="space-y-1">
            <Button disabled={busy !== null} onClick={async () => {
              const s = await act("outline", () => api.writeOutline(story.id));
              if (s) onChange(s);
            }}>
              <Wand2 size={15} aria-hidden /> {story.outline ? "Viết lại dàn ý" : est.data?.has_key ? "Viết dàn ý bằng AI" : "Tạo khung dàn ý"}
            </Button>
            <CostLine est={est.data} />
          </div>
        )}
        {draft && (
          <div className="space-y-3">
            <label className="block space-y-1">
              <span className="text-xs text-muted">Tóm tắt cả truyện</span>
              <textarea className={`${field} min-h-16`} maxLength={400} value={draft.logline} onChange={(e) => setDraft({ ...draft, logline: e.target.value })} />
            </label>
            {draft.episodes.map((e, i) => {
              const off = lockedEps.has(i + 1);
              const last = i === draft.episodes.length - 1;
              return (
                <fieldset key={i} disabled={off} className="grid gap-2 rounded-2xl bg-surface-2/40 p-3 md:grid-cols-2">
                  <legend className="sr-only">Tập {i + 1}</legend>
                  <label className="block space-y-1 md:col-span-2">
                    <span className="text-xs font-semibold text-muted">Tập {i + 1}{off ? " · đã duyệt lời, giữ nguyên" : ""}</span>
                    <input className={field} maxLength={80} value={e.title} onChange={(ev) => setEp(i, { title: ev.target.value })} aria-label={`Tên tập ${i + 1}`} />
                  </label>
                  <label className="block space-y-1 md:col-span-2">
                    <span className="text-xs text-muted">Diễn biến</span>
                    <textarea className={`${field} min-h-16`} maxLength={500} value={e.summary} onChange={(ev) => setEp(i, { summary: ev.target.value })} aria-label={`Diễn biến tập ${i + 1}`} />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-xs text-muted">Câu hỏi của tập</span>
                    <input className={field} maxLength={200} value={e.question} onChange={(ev) => setEp(i, { question: ev.target.value })} aria-label={`Câu hỏi tập ${i + 1}`} />
                  </label>
                  {story.mode === "series" && !last && (
                    <label className="block space-y-1">
                      <span className="text-xs text-muted">Dẫn sang tập sau bằng</span>
                      <input className={field} maxLength={200} value={e.cliff} onChange={(ev) => setEp(i, { cliff: ev.target.value })} aria-label={`Dẫn sang tập sau từ tập ${i + 1}`} />
                    </label>
                  )}
                </fieldset>
              );
            })}
            <div className="flex flex-wrap justify-end gap-2">
              <Button disabled={!dirty || busy !== null} onClick={async () => { const s = await act("save", () => api.saveOutline(story.id, draft), "Đã lưu dàn ý"); if (s) onChange(s); }}>
                Lưu dàn ý
              </Button>
              {!story.outline_approved && (
                <Button variant="primary" disabled={dirty || busy !== null} onClick={async () => { const s = await act("approve", () => api.approveOutline(story.id), "Đã duyệt dàn ý"); if (s) onChange(s); }}>
                  <CheckCircle2 size={15} aria-hidden /> Duyệt dàn ý
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </Card>
  );
}

// ---------- Từng tập ----------

function EpisodeCard({ story, ep, onChange }: { story: Story; ep: StoryEpisode; onChange: (s: Story) => void }) {
  const est = useApi(() => api.storyEstimate(story.id, "episode"), [story.id]);
  const [lines, setLines] = useState<StoryLine[]>(ep.lines);
  const [caption, setCaption] = useState(ep.caption);
  const { busy, act } = useAct();
  const speakers = [...story.cast.map((m) => ({ key: m.key, name: m.name, voice: m.voice })), ...(story.narrator.on ? [{ key: "narrator", name: story.narrator_name, voice: story.narrator.voice }] : [])];
  const approved = ep.state === "approved";
  const blocked = ep.can_write;
  const run = async (key: string, fn: () => Promise<Story>, ok?: string) => {
    const s = await act(key, fn, ok);
    if (s) onChange(s);
    return s;
  };
  const setLine = (i: number, patch: Partial<StoryLine>) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, ...patch } : l)));
  const dirty = JSON.stringify(lines) !== JSON.stringify(ep.lines) || caption !== ep.caption;
  const title = ep.outline?.title || `Tập ${ep.no}`;
  return (
    <Card
      title={story.episodes_planned > 1 ? `Tập ${ep.no}: ${title}` : title}
      subtitle={`${FMT_LABEL[ep.fmt]}${ep.outline?.question ? ` · ${ep.outline.question}` : ""}`}
      action={<span className={`rounded-full px-3 py-1 text-xs font-semibold ${STATE_CLS[ep.state]}`}>{STATE_LABEL[ep.state]}</span>}
    >
      <div className="space-y-4">
        {blocked && <p className="text-sm text-muted">{blocked}</p>}
        {!blocked && !approved && (
          <div className="space-y-1">
            <Button disabled={busy !== null || !est.data?.has_key} onClick={() => run("write", () => api.writeEpisode(story.id, ep.no))}>
              <Wand2 size={15} aria-hidden /> {ep.lines.length ? "Viết lại tập này bằng AI" : "Viết tập này bằng AI"}
            </Button>
            <CostLine est={est.data} />
            {!ep.lines.length && (
              <button type="button" className="text-xs text-primary underline" onClick={() => setLines([{ speaker: speakers[0]?.key ?? "", text: "", emotion: "neutral", action: "" }, { speaker: speakers[1]?.key ?? "", text: "", emotion: "neutral", action: "" }])}>
                Tự viết lời thoại (miễn phí)
              </button>
            )}
          </div>
        )}
        {ep.rewritten && ep.state !== "approved" && <p className="text-xs text-muted">Đã tự viết lại 1 lần các dòng chưa đạt quy chế.</p>}
        {ep.rules && ep.state !== "approved" && <RulesList verdict={ep.rules} compact />}
        {ep.flags.length > 0 && (
          <ul className="list-disc space-y-1 pl-5 text-sm text-amber">
            {ep.flags.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        )}
        {lines.length > 0 && (
          <div className="space-y-2">
            <ol className="space-y-2" aria-label={`Lời thoại tập ${ep.no}`}>
              {lines.map((l, i) => (
                <li key={i} className="grid grid-cols-2 gap-2 rounded-2xl bg-surface-2/40 p-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1fr)_auto]">
                  <select aria-label={`Người nói dòng ${i + 1}`} className={field} disabled={approved} value={speakers.some((s) => s.key === l.speaker) ? l.speaker : ""} onChange={(e) => setLine(i, { speaker: e.target.value })}>
                    {!speakers.some((s) => s.key === l.speaker) && <option value="">⚠ {l.name || "Người lạ"}</option>}
                    {speakers.map((s) => (
                      <option key={s.key} value={s.key}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                  <select aria-label={`Cảm xúc dòng ${i + 1}`} className={field} disabled={approved} value={l.emotion} onChange={(e) => setLine(i, { emotion: e.target.value as StoryEmotion })}>
                    {(Object.keys(story.emotions) as StoryEmotion[]).map((k) => (
                      <option key={k} value={k}>
                        {story.emotions[k]}
                      </option>
                    ))}
                  </select>
                  <input aria-label={`Hành động dòng ${i + 1}`} className={field} disabled={approved} maxLength={60} value={l.action} placeholder="hành động" onChange={(e) => setLine(i, { action: e.target.value })} />
                  {!approved && (
                    <button type="button" aria-label={`Xoá dòng ${i + 1}`} disabled={lines.length <= 2} onClick={() => setLines((ls) => ls.filter((_, j) => j !== i))} className="grid h-10 w-10 place-items-center rounded-full text-muted hover:text-red disabled:opacity-40">
                      <Trash2 size={15} aria-hidden />
                    </button>
                  )}
                  <textarea aria-label={`Lời dòng ${i + 1}`} rows={2} className={`${field} col-span-full resize-y`} disabled={approved} maxLength={160} value={l.text} onChange={(e) => setLine(i, { text: e.target.value })} />
                </li>
              ))}
            </ol>
            {!approved && (
              <button type="button" disabled={lines.length >= 24} onClick={() => setLines((ls) => [...ls, { speaker: speakers[0]?.key ?? "", text: "", emotion: "neutral", action: "" }])} className="inline-flex items-center gap-1 text-sm text-primary disabled:opacity-40">
                <Plus size={14} aria-hidden /> Thêm dòng
              </button>
            )}
            <label className="block space-y-1">
              <span className="text-xs text-muted">Caption (app tự thêm tên truyện và số tập)</span>
              <input className={field} disabled={approved} maxLength={200} value={caption} onChange={(e) => setCaption(e.target.value)} />
            </label>
          </div>
        )}
        <div className="flex flex-wrap justify-end gap-2">
          {!approved && lines.length > 0 && (
            <Button disabled={busy !== null || !dirty || lines.some((l) => !l.text.trim() || !l.speaker)} onClick={() => run("save", () => api.saveEpisode(story.id, ep.no, lines, caption), "Đã lưu và kiểm quy chế")}>
              <ListChecks size={15} aria-hidden /> Lưu và kiểm quy chế
            </Button>
          )}
          {ep.state === "needs_fix" && !dirty && (
            <Button disabled={busy !== null} onClick={() => run("accept", () => api.acceptEpisode(story.id, ep.no), "Dùng lời này")}>
              Vẫn dùng
            </Button>
          )}
          {ep.state === "written" && !dirty && (
            <Button variant="primary" disabled={busy !== null} onClick={() => run("approve", () => api.approveEpisode(story.id, ep.no), `Đã duyệt lời tập ${ep.no}`)}>
              <CheckCircle2 size={15} aria-hidden /> Duyệt lời tập {ep.no}
            </Button>
          )}
          {approved && !ep.video_id && (
            <>
              <Button disabled={busy !== null} onClick={() => run("unapprove", () => api.unapproveEpisode(story.id, ep.no))}>
                Bỏ duyệt
              </Button>
              <Button variant="primary" disabled={busy !== null} onClick={() => run("video", () => api.episodeVideo(story.id, ep.no), `Đã tạo video tập ${ep.no}`)}>
                <Clapperboard size={15} aria-hidden /> Tạo video tập {ep.no}
              </Button>
            </>
          )}
          {ep.video_id && (
            <Link href={`/videos/${ep.video_id}`} className="inline-flex min-h-10 items-center gap-2 rounded-full bg-primary px-4 text-sm font-semibold text-on-accent">
              <Clapperboard size={15} aria-hidden /> Mở Phân cảnh tập {ep.no}
            </Link>
          )}
        </div>
      </div>
    </Card>
  );
}

function MemoryCard({ story }: { story: Story }) {
  if (!story.memory.length) return null;
  return (
    <Card title="Trí nhớ truyện" subtitle="Ghi lại sau mỗi tập đã duyệt và đưa vào khi viết tập sau.">
      <div className="space-y-3 text-sm">
        {story.memory.map((m) => (
          <div key={m.episode}>
            <p className="mb-1 flex items-center gap-1.5 font-semibold">
              <Brain size={14} aria-hidden /> Sau tập {m.episode}
            </p>
            <ul className="list-disc space-y-0.5 pl-5 text-muted">
              {m.facts.map((x) => (
                <li key={`f${x}`}>{x}</li>
              ))}
              {m.relations.map((x) => (
                <li key={`r${x}`}>Quan hệ: {x}</li>
              ))}
              {m.open_threads.map((x) => (
                <li key={`o${x}`}>Bỏ ngỏ: {x}</li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </Card>
  );
}

function CastCard({ story, onChange }: { story: Story; onChange: (s: Story) => void }) {
  const [edit, setEdit] = useState(false);
  return (
    <Card
      title="Dàn nhân vật"
      subtitle={`${story.mode === "single" ? "Tập lẻ" : `${story.episodes_planned} tập`} · ${story.seconds} giây mỗi tập`}
      action={<Button onClick={() => setEdit((x) => !x)}>{edit ? "Đóng" : "Sửa"}</Button>}
    >
      {edit ? (
        <StoryForm story={story} onSaved={(s) => { onChange(s); setEdit(false); }} />
      ) : (
        <div className="space-y-2">
          <ul className="flex flex-wrap gap-2">
            {story.cast.map((m) => (
              <li key={m.key} className="rounded-2xl bg-surface-2/60 px-3 py-2 text-sm">
                <b>{m.name}</b>
                {m.role ? ` · ${m.role}` : ""}
                <span className="block text-xs text-muted">Giọng {m.voice}{m.voice_info.gender ? ` (${m.voice_info.gender.toLowerCase()})` : ""}</span>
              </li>
            ))}
            {story.narrator.on && (
              <li className="rounded-2xl bg-surface-2/60 px-3 py-2 text-sm">
                <b>{story.narrator_name}</b>
                <span className="block text-xs text-muted">Giọng {story.narrator.voice}</span>
              </li>
            )}
          </ul>
          {story.voice_warnings.map((w) => (
            <p key={w} className="text-sm text-amber">
              ⚠ {w}
            </p>
          ))}
        </div>
      )}
    </Card>
  );
}

/** Một chuỗi kể chuyện liền mạch: dàn ý, từng tập, trí nhớ truyện (mở từ danh sách Chuỗi video). */
export function StoryStudio({ storyId, onOpen }: { storyId?: number; onOpen: (id: number) => void }) {
  const res = useApi(() => (storyId ? api.story(storyId) : Promise.resolve(null)), [storyId]);
  const story = res.data ?? null;
  const setStory = (s: Story) => res.setData(() => s);

  if (!storyId) {
    return (
      <Card title="Chuỗi kể chuyện mới" subtitle="Chọn dàn nhân vật và giọng; bước sau là dàn ý cả chuỗi.">
        <StoryForm onSaved={(s) => onOpen(s.id)} />
      </Card>
    );
  }
  if (!story) return <Card>{res.error ? res.error.message : "Đang tải truyện…"}</Card>;
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-6">
        <OutlineCard key={JSON.stringify(story.outline)} story={story} onChange={setStory} />
        {story.outline_approved &&
          story.episodes.map((ep) => <EpisodeCard key={`${ep.no}:${ep.state}:${JSON.stringify(ep.lines)}:${ep.caption}`} story={story} ep={ep} onChange={setStory} />)}
      </div>
      <div className="min-w-0 space-y-6">
        <div className="flex items-center gap-2 text-lg font-semibold">
          <Users size={18} aria-hidden className="text-primary" /> {story.name}
        </div>
        <CastCard story={story} onChange={setStory} />
        <MemoryCard story={story} />
      </div>
    </div>
  );
}
