"use client";

import { VoiceField } from "@/features/voices/VoicePicker";
import { BookHeart, Crown, Layers, Loader2, Plus, Sparkles } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { Button, Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Feedback";
import { SubmitButton, TextField } from "@/components/ui/Form";
import { LoadError } from "@/components/ui/PageState";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import type { Character as Char, CharacterInput, CharacterLibrary, Series, SeriesDetail, SeriesInput } from "@/lib/types";
import { ApiError } from "@/lib/api";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import Link from "next/link";
import { useApi } from "@/lib/useApi";
import { StockModeSelect } from "@/features/auto/StockModeSelect";
import { NewStoryForm, StoryStudio } from "@/features/story/StoryStudio";
import { Character } from "@video/mascot/Character";
import type { Pose } from "@video/mascot/pose";

const HEX = /^#[0-9a-fA-F]{6}$/;
const POSES: { id: Pose; label: string }[] = [
  { id: "wave", label: "Vẫy tay" },
  { id: "point_left", label: "Chỉ ảnh" },
  { id: "surprised", label: "Ngạc nhiên" },
  { id: "thinking", label: "Suy nghĩ" },
  { id: "idle", label: "Đứng yên" },
];
const fieldCls = "w-full rounded-2xl bg-surface-2 px-4 py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary";

export const BLANK: CharacterInput = {
  name: "",
  species: "cat",
  color: "#F4A261",
  accent: "#2A9D8F",
  accessory: "none",
  expression: "happy",
  personality: "",
  catchphrase: "",
  voice: "",
  outfit: "none",
  outfit_color: "#3A86FF",
  hair: "none",
};

export function characterErrors(c: CharacterInput): Partial<Record<keyof CharacterInput, string>> {
  const e: Partial<Record<keyof CharacterInput, string>> = {};
  if (!c.name.trim()) e.name = "Đặt tên cho nhân vật";
  if (!HEX.test(c.color)) e.color = "Màu dạng #RRGGBB";
  if (!HEX.test(c.accent)) e.accent = "Màu dạng #RRGGBB";
  if (c.outfit !== "none" && !HEX.test(c.outfit_color)) e.outfit_color = "Màu dạng #RRGGBB";
  if (/https?:\/\/|www\./i.test(`${c.personality} ${c.catchphrase}`)) e.personality = "Không ghi link";
  return e;
}

/** Nhân vật cử động thật (cùng component Remotion dùng khi dựng video). */
export function CharacterPreview({ spec, size = 180, pose = "wave", animate = true }: { spec: CharacterInput; size?: number; pose?: Pose; animate?: boolean }) {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!animate) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      setT((now - start) / 1000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [animate]);
  const words = [{ text: "xin chào", start: Math.floor(t), end: Math.floor(t) + 0.7 }];
  return <Character spec={{ ...spec, outfit: spec.outfit ?? "none", outfitColor: spec.outfit_color, hair: spec.hair ?? "none" }} t={t} pose={pose} size={size} words={words} talking />;
}

const toInput = (c: Char): CharacterInput => ({
  name: c.name,
  species: c.species,
  color: c.color,
  accent: c.accent,
  accessory: c.accessory,
  expression: c.expression,
  personality: c.personality,
  catchphrase: c.catchphrase,
  voice: c.voice,
  outfit: c.outfit ?? "none",
  outfit_color: c.outfit_color ?? "#3A86FF",
  hair: c.hair ?? "none",
});

/** “Tạo nhân vật mới” từ mô tả ngắn: AI (nếu có khoá) hoặc đọc từ khoá -> điền sẵn form. */
function DescribeBox({ onDraft }: { onDraft: (d: CharacterInput, source: string) => void }) {
  const toast = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    try {
      const r = await api.generateCharacter(text.trim());
      onDraft(r.draft, r.source);
    } catch (err) {
      toast({ kind: "error", title: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="rounded-2xl border border-border p-3">
      <p className="text-sm font-medium">Tạo nhanh bằng mô tả</p>
      <p className="mb-2 text-xs text-muted">Ví dụ: “thỏ hồng tinh nghịch tên Bông, đeo kính, mặc tạp dề trắng”. Ứng dụng điền sẵn các ô bên dưới để bạn chỉnh rồi bấm Tạo.</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input aria-label="Mô tả nhân vật" className={fieldCls} maxLength={400} value={text} onChange={(e) => setText(e.target.value)} placeholder="Loài, màu, tính cách, trang phục, phụ kiện…" />
        <Button className="justify-center whitespace-nowrap" disabled={busy || text.trim().length < 4} onClick={() => void go()}>
          {busy ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Sparkles size={15} aria-hidden />} Gợi ý nhân vật
        </Button>
      </div>
    </div>
  );
}

function Editor({ lib, current, onSaved }: { lib: CharacterLibrary; current: Char | null; onSaved: (c: Char | null, msg: string) => void }) {
  const toast = useToast();
  const [form, setForm] = useState<CharacterInput>(current ? toInput(current) : BLANK);
  const [pose, setPose] = useState<Pose>("wave");
  const [busy, setBusy] = useState(false);
  const errors = characterErrors(form);
  const set = <K extends keyof CharacterInput>(k: K, v: CharacterInput[K]) => setForm((f) => ({ ...f, [k]: v }));

  async function save(e: FormEvent) {
    e.preventDefault();
    if (Object.keys(errors).length) return;
    setBusy(true);
    try {
      const saved = current ? await api.updateCharacter(current.id, form) : await api.createCharacter(form);
      onSaved(saved, current ? "Đã lưu nhân vật" : "Đã tạo nhân vật mới");
    } catch (err) {
      toast({ kind: "error", title: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function act(fn: () => Promise<unknown>, msg: string) {
    setBusy(true);
    try {
      await fn();
      onSaved(null, msg);
    } catch (err) {
      toast({ kind: "error", title: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title={current ? `Sửa: ${current.name}` : "Nhân vật mới"} subtitle="Cùng thông số thì cùng một hình ở mọi tập. Nhân vật tự vẽ bằng code, không dùng ảnh AI.">
      <form onSubmit={save} className="grid gap-6 lg:grid-cols-[260px_1fr]" noValidate>
        <div className="flex flex-col items-center gap-3">
          <div className="grid h-[300px] w-full place-items-end justify-center overflow-hidden rounded-3xl bg-gradient-to-b from-surface-2 to-bg pb-4" aria-label="Xem trước nhân vật">
            <CharacterPreview spec={form} pose={pose} size={190} />
          </div>
          <div className="flex flex-wrap justify-center gap-1" role="group" aria-label="Thử tư thế">
            {POSES.map((p) => (
              <button
                key={p.id}
                type="button"
                aria-pressed={pose === p.id}
                onClick={() => setPose(p.id)}
                className={`rounded-full px-3 py-1 text-xs ${pose === p.id ? "bg-primary text-on-accent" : "bg-surface-2 text-muted"}`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-4">
          {!current && (
            <DescribeBox
              onDraft={(d, source) => {
                setForm(d);
                toast({ kind: "success", title: "Đã điền sẵn nhân vật", body: source === "rules" ? "Đọc theo từ khoá trong mô tả (chưa dùng AI)." : `Gợi ý bởi ${source === "claude" ? "Claude" : "Gemini"}.` });
              }}
            />
          )}
          <TextField label="Tên nhân vật" name="name" value={form.name} maxLength={40} onChange={(e) => set("name", e.target.value)} error={form.name || current ? errors.name : null} required />
          <fieldset>
            <legend className="mb-2 text-sm text-muted">Loài</legend>
            <div className="flex flex-wrap gap-2">
              {lib.species.map((s) => (
                <button
                  key={s.id}
                  type="button"
                  aria-pressed={form.species === s.id}
                  onClick={() => set("species", s.id)}
                  className={`rounded-full px-4 py-2 text-sm ${form.species === s.id ? "bg-primary font-semibold text-on-accent" : "bg-surface-2"}`}
                >
                  {s.label}
                </button>
              ))}
            </div>
          </fieldset>
          <div className="grid gap-4 sm:grid-cols-2">
            {(["color", "accent"] as const).map((k) => (
              <label key={k} className="block space-y-2">
                <span className="text-sm text-muted">{k === "color" ? "Màu chính" : "Màu phụ"}</span>
                <span className="flex items-center gap-2">
                  <input type="color" aria-label={`${k === "color" ? "Màu chính" : "Màu phụ"} (bảng màu)`} value={HEX.test(form[k]) ? form[k] : "#000000"} onChange={(e) => set(k, e.target.value.toUpperCase())} className="h-11 w-14 rounded-xl bg-surface-2" />
                  <input aria-label={k === "color" ? "Màu chính" : "Màu phụ"} value={form[k]} onChange={(e) => set(k, e.target.value)} className={fieldCls} aria-invalid={!!errors[k]} />
                </span>
                {errors[k] && <span className="text-xs text-danger">{errors[k]}</span>}
              </label>
            ))}
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="block space-y-2">
              <span className="text-sm text-muted">Phụ kiện</span>
              <select aria-label="Phụ kiện" className={fieldCls} value={form.accessory} onChange={(e) => set("accessory", e.target.value as CharacterInput["accessory"])}>
                {lib.accessories.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-2">
              <span className="text-sm text-muted">Biểu cảm</span>
              <select aria-label="Biểu cảm" className={fieldCls} value={form.expression} onChange={(e) => set("expression", e.target.value as CharacterInput["expression"])}>
                {lib.expressions.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-2">
              <span className="text-sm text-muted">Giọng đọc (preset)</span>
              <VoiceField ariaLabel="Giọng đọc" emptyLabel="Giọng mặc định của kênh" voices={lib.voices} className={fieldCls} value={form.voice} onChange={(v) => set("voice", v)} />
            </label>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block space-y-2">
              <span className="text-sm text-muted">Trang phục</span>
              <select aria-label="Trang phục" className={fieldCls} value={form.outfit} onChange={(e) => set("outfit", e.target.value as CharacterInput["outfit"])}>
                {(lib.outfits ?? []).map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.label}
                  </option>
                ))}
              </select>
              <span className="block text-xs text-muted">Mây không mặc đồ; các loài khác mặc ở mọi cảnh và mọi hoạt cảnh.</span>
            </label>
            {form.species === "stickman" && (
              <label className="block space-y-2">
                <span className="text-sm text-muted">Kiểu tóc</span>
                <select aria-label="Kiểu tóc" className={fieldCls} value={form.hair ?? "none"} onChange={(e) => set("hair", e.target.value as CharacterInput["hair"])}>
                  {(lib.hairs ?? []).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.label}
                    </option>
                  ))}
                </select>
                <span className="block text-xs text-muted">Người que vẽ bằng nét: màu chính là màu nét, màu phụ là điểm nhấn.</span>
              </label>
            )}
            <label className="block space-y-2">
              <span className="text-sm text-muted">Màu trang phục</span>
              <span className="flex items-center gap-2">
                <input type="color" aria-label="Màu trang phục (bảng màu)" disabled={form.outfit === "none"} value={HEX.test(form.outfit_color) ? form.outfit_color : "#000000"} onChange={(e) => set("outfit_color", e.target.value.toUpperCase())} className="h-11 w-14 rounded-xl bg-surface-2 disabled:opacity-40" />
                <input aria-label="Màu trang phục" disabled={form.outfit === "none"} value={form.outfit_color} onChange={(e) => set("outfit_color", e.target.value)} className={fieldCls} aria-invalid={!!errors.outfit_color} />
              </span>
              {errors.outfit_color && <span className="text-xs text-danger">{errors.outfit_color}</span>}
            </label>
          </div>
          <label className="block space-y-2">
            <span className="text-sm text-muted">Tính cách, cách nói chuyện</span>
            <textarea
              aria-label="Tính cách, cách nói chuyện"
              rows={2}
              maxLength={300}
              value={form.personality}
              onChange={(e) => set("personality", e.target.value)}
              placeholder="Ví dụ: lém lỉnh, nói ngắn, hay hỏi ngược lại người xem"
              className={fieldCls}
              aria-invalid={!!errors.personality}
            />
            {errors.personality && <span className="text-xs text-danger">{errors.personality}</span>}
            <span className="block text-xs text-muted">AI viết kịch bản theo tính cách này khi nhân vật làm người dẫn.</span>
          </label>
          <TextField label="Câu cửa miệng" name="catchphrase" value={form.catchphrase} maxLength={80} onChange={(e) => set("catchphrase", e.target.value)} />
          <div className="flex flex-wrap items-center gap-3">
            <SubmitButton busy={busy}>{current ? "Lưu nhân vật" : "Tạo nhân vật"}</SubmitButton>
            {current && !current.is_host && (
              <>
                <Button disabled={busy} onClick={() => act(() => api.setHost(current.id), `${current.name} là người dẫn mặc định`)}>
                  <Crown size={15} aria-hidden /> Đặt làm người dẫn mặc định
                </Button>
                <Button disabled={busy} onClick={() => act(() => api.archiveCharacter(current.id), `Đã lưu trữ ${current.name}`)}>
                  Lưu trữ
                </Button>
              </>
            )}
          </div>
        </div>
      </form>
    </Card>
  );
}

const SERIES_BLANK = (host: number): SeriesInput => ({ name: "", description: "", host_id: host, guest_id: null, guest_rotation: [], setting: "studio", intro: "", outro: "", pillar: "", stock_mode: "auto", voices: {}, look: "", aspect: "" });
const SERIES_LOOKS: { id: SeriesInput["look"]; label: string }[] = [
  { id: "", label: "Theo từng video" },
  { id: "color", label: "Màu" },
  { id: "whiteboard", label: "Bảng trắng" },
  { id: "mono", label: "Trắng đen" },
  { id: "paint", label: "Màu vẽ tay" },
];
const SERIES_ASPECTS: { id: SeriesInput["aspect"]; label: string }[] = [
  { id: "", label: "Theo từng video" },
  { id: "9:16", label: "Dọc 9:16" },
  { id: "1:1", label: "Vuông 1:1" },
  { id: "16:9", label: "Ngang 16:9" },
];
const VOICE_FROM: Record<string, string> = { series: "giọng của chuỗi", character: "giọng của nhân vật", channel: "giọng mặc định của kênh" };

/** Nhân vật của chuỗi trong form: người dẫn, bạn diễn, danh sách luân phiên (không trùng). */
function castIds(f: SeriesInput): number[] {
  return [...new Set([f.host_id, f.guest_id, ...(f.guest_rotation ?? [])].filter((x): x is number => typeof x === "number"))];
}

function SeriesEpisodes({ id }: { id: number }) {
  const { data, error, reload } = useApi<SeriesDetail>(() => api.seriesDetail(id));
  if (error && !data) return <LoadError error={error} onRetry={reload} />;
  if (!data) return <Skeleton className="h-16" />;
  return (
    <div className="mt-3 space-y-3 rounded-2xl bg-surface-2/50 p-3 text-sm" aria-label={`Chi tiết chuỗi ${data.name}`}>
      <div>
        <p className="mb-1 text-xs font-semibold uppercase text-muted">Nhân vật & giọng</p>
        <ul className="flex flex-wrap gap-2">
          {data.cast.map((c) => (
            <li key={c.id} className="rounded-full bg-surface px-3 py-1">
              <b>{c.name}</b> · {c.voice || "giọng kênh"} <span className="text-xs text-muted">({VOICE_FROM[c.from]})</span>
            </li>
          ))}
        </ul>
      </div>
      <div>
        <p className="mb-1 text-xs font-semibold uppercase text-muted">Các tập</p>
        {data.episode_list.length === 0 ? (
          <p className="text-muted">Chưa có tập nào. Chọn chuỗi này ở bước Tạo video để làm tập 1.</p>
        ) : (
          <ul className="divide-y divide-border">
            {data.episode_list.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <Link href={`/videos/${e.id}`} className="font-medium hover:text-primary">
                  {e.title}
                </Link>
                <span className="text-xs text-muted">
                  {e.voice || "giọng kênh"}
                  {e.friend_voice ? ` + ${e.friend_voice}` : ""} · {e.look} · {e.aspect}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

const MODE_LABEL = { story: "Kể chuyện liền mạch", topic: "Theo chủ đề" } as const;

function ModeChoice({ icon: Icon, title, text, onClick }: { icon: typeof Layers; title: string; text: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex min-h-24 items-start gap-3 rounded-2xl border border-border bg-surface p-4 text-left hover:border-primary hover:bg-primary/5">
      <Icon size={20} aria-hidden className="mt-0.5 shrink-0 text-primary" />
      <span>
        <span className="block font-semibold">{title}</span>
        <span className="block text-sm text-muted">{text}</span>
      </span>
    </button>
  );
}

function SeriesPanel({ lib }: { lib: CharacterLibrary }) {
  const toast = useToast();
  const router = useRouter();
  const params = useSearchParams();
  const openStory = Number(params.get("story")) || null;
  const { data, error, reload } = useApi(api.series);
  // Chuỗi mới: chọn kiểu trước (link cũ "Truyện nhiều tập" mở thẳng bước chọn này)
  const [creating, setCreating] = useState<null | "choose" | "story">(params.get("series") === "new" ? "choose" : null);
  const goStory = (id: number | null) => router.replace(id ? `/characters?story=${id}` : "/characters", { scroll: false });
  const host = lib.characters.find((c) => c.is_host) ?? lib.characters[0];
  const [form, setForm] = useState<SeriesInput | null>(null);
  const [editing, setEditing] = useState<Series | null>(null);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState<number | null>(null);
  // Đổi giọng khi tập cũ đã có tiếng: hỏi trước (giống ô chọn giọng của video)
  const [voiceAsk, setVoiceAsk] = useState<string | null>(null);
  const name = (id: number | null) => lib.characters.find((c) => c.id === id)?.name ?? "—";

  async function submit(reapply: SeriesInput["reapply"]) {
    if (!form) return;
    setBusy(true);
    try {
      // chỉ giữ giọng của nhân vật còn trong chuỗi
      const cast = castIds(form);
      const voices = Object.fromEntries(Object.entries(form.voices ?? {}).filter(([k, v]) => v && cast.includes(Number(k))));
      const body = { ...form, voices, reapply };
      const saved = editing ? await api.updateSeries(editing.id, body) : await api.createSeries(body);
      await reload();
      setForm(null);
      setEditing(null);
      setVoiceAsk(null);
      const r = saved.revoiced;
      toast({
        kind: "success",
        title: "Đã lưu chuỗi video",
        ...(r ? { description: `${r.changed} tập đổi giọng, ${r.scenes} cảnh chờ đọc lại${r.skipped ? `, ${r.skipped} tập đã đăng giữ nguyên` : ""}. Bấm tạo cảnh ở từng tập khi sẵn sàng.` } : {}),
      });
    } catch (err) {
      if (err instanceof ApiError && err.code === "voice_reread") setVoiceAsk(err.message);
      else toast({ kind: "error", title: (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!form || !form.name.trim()) return;
    await submit("ask");
  }

  return (
    <Card
      title="Chuỗi video (series)"
      subtitle="Cố định nhân vật, giọng từng nhân vật, phong cách hình. Tập mới tự thừa hưởng và được đánh số. Video một tập không cần chuỗi: chọn nhân vật ngay ở Tạo video."
      action={
        !form && !creating && host ? (
          <Button variant="primary" onClick={() => (setEditing(null), setCreating("choose"))}>
            <Plus size={15} aria-hidden /> Chuỗi mới
          </Button>
        ) : undefined
      }
    >
      {creating === "choose" ? (
        <div className="mb-4 space-y-3 rounded-2xl bg-surface-2/50 p-4" role="group" aria-label="Kiểu chuỗi">
          <p className="text-sm font-semibold">Chuỗi này kể kiểu nào?</p>
          <div className="grid gap-3 md:grid-cols-2">
            <ModeChoice
              icon={BookHeart}
              title={MODE_LABEL.story}
              text="Một câu chuyện qua nhiều tập: dàn ý cả chuỗi, duyệt từng tập, tập sau nhớ chuyện tập trước, kết treo."
              onClick={() => setCreating("story")}
            />
            <ModeChoice
              icon={Layers}
              title={MODE_LABEL.topic}
              text="Mỗi tập một chủ đề riêng, cùng nhân vật, giọng, phong cách hình, câu mở/kết."
              onClick={() => host && (setCreating(null), setForm(SERIES_BLANK(host.id)))}
            />
          </div>
          <Button onClick={() => setCreating(null)}>Huỷ</Button>
        </div>
      ) : null}
      {creating === "story" ? (
        <div className="mb-4 space-y-3 rounded-2xl bg-surface-2/50 p-4">
          <NewStoryForm
            onSaved={async (s) => {
              setCreating(null);
              await reload();
              goStory(s.id);
            }}
          />
          <Button onClick={() => setCreating(null)}>Huỷ</Button>
        </div>
      ) : null}
      {error && !data ? (
        <LoadError error={error} onRetry={reload} />
      ) : !data ? (
        <Skeleton className="h-20" />
      ) : (
        <div className="space-y-4">
          {form && (
            <form onSubmit={save} className="space-y-4 rounded-2xl bg-surface-2/50 p-4" aria-label="Thông tin chuỗi">
              <TextField label="Tên chuỗi" name="series-name" value={form.name} maxLength={60} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              <div className="grid gap-4 sm:grid-cols-3">
                <label className="block space-y-2">
                  <span className="text-sm text-muted">Người dẫn</span>
                  <select aria-label="Người dẫn của chuỗi" className={fieldCls} value={form.host_id} onChange={(e) => setForm({ ...form, host_id: Number(e.target.value) })}>
                    {lib.characters.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-2">
                  <span className="text-sm text-muted">Bạn diễn</span>
                  <select aria-label="Bạn diễn của chuỗi" className={fieldCls} value={form.guest_id ?? ""} onChange={(e) => setForm({ ...form, guest_id: e.target.value ? Number(e.target.value) : null })}>
                    <option value="">Không có</option>
                    {lib.characters
                      .filter((c) => c.id !== form.host_id)
                      .map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </label>
                <label className="block space-y-2">
                  <span className="text-sm text-muted">Bối cảnh</span>
                  <select aria-label="Bối cảnh của chuỗi" className={fieldCls} value={form.setting} onChange={(e) => setForm({ ...form, setting: e.target.value })}>
                    {lib.settings.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <fieldset>
                <legend className="mb-1 text-sm text-muted">Luân phiên bạn diễn theo tập (tuỳ chọn)</legend>
                <p className="mb-2 text-xs text-muted">Chọn 2 nhân vật trở lên: tập 1 dùng bạn đầu tiên, tập 2 bạn tiếp theo… để chuỗi đỡ nhàm. Không chọn thì luôn dùng “Bạn diễn” ở trên.</p>
                <div className="flex flex-wrap gap-2">
                  {lib.characters
                    .filter((c) => c.id !== form.host_id)
                    .map((c) => {
                      const rot = form.guest_rotation ?? [];
                      const i = rot.indexOf(c.id);
                      return (
                        <button
                          key={c.id}
                          type="button"
                          aria-pressed={i >= 0}
                          onClick={() => setForm({ ...form, guest_rotation: i >= 0 ? rot.filter((x) => x !== c.id) : [...rot, c.id].slice(0, 6) })}
                          className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm ${i >= 0 ? "bg-primary font-semibold text-on-accent" : "bg-surface-2"}`}
                        >
                          {i >= 0 ? `${i + 1}. ` : ""}
                          {c.name}
                        </button>
                      );
                    })}
                </div>
              </fieldset>
              <fieldset>
                <legend className="mb-1 text-sm text-muted">Giọng của từng nhân vật trong chuỗi</legend>
                <p className="mb-2 text-xs text-muted">Mọi tập của chuỗi dùng đúng giọng này cho nhân vật, kể cả khi bạn chọn giọng khác lúc tạo video. Để trống = giọng của nhân vật.</p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {castIds(form).map((cid) => (
                    <VoiceField
                      key={cid}
                      label={<span className="text-sm">{name(cid)}</span>}
                      ariaLabel={`Giọng của ${name(cid)} trong chuỗi`}
                      emptyLabel={`Giọng của nhân vật${lib.characters.find((c) => c.id === cid)?.voice ? ` (${lib.characters.find((c) => c.id === cid)?.voice})` : ""}`}
                      voices={lib.voices}
                      className={fieldCls}
                      value={form.voices?.[String(cid)] ?? ""}
                      onChange={(v) => setForm({ ...form, voices: { ...(form.voices ?? {}), [String(cid)]: v } })}
                    />
                  ))}
                </div>
              </fieldset>
              <div className="grid gap-4 sm:grid-cols-2">
                <label className="block space-y-2">
                  <span className="text-sm text-muted">Phong cách hình cho mọi tập</span>
                  <select aria-label="Phong cách hình của chuỗi" className={fieldCls} value={form.look ?? ""} onChange={(e) => setForm({ ...form, look: e.target.value as SeriesInput["look"] })}>
                    {SERIES_LOOKS.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block space-y-2">
                  <span className="text-sm text-muted">Khung hình cho mọi tập</span>
                  <select aria-label="Khung hình của chuỗi" className={fieldCls} value={form.aspect ?? ""} onChange={(e) => setForm({ ...form, aspect: e.target.value as SeriesInput["aspect"] })}>
                    {SERIES_ASPECTS.map((l) => (
                      <option key={l.id} value={l.id}>
                        {l.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField label="Câu mở đầu của chuỗi" name="intro" value={form.intro} maxLength={80} onChange={(e) => setForm({ ...form, intro: e.target.value })} hint="Trống = câu mở của kênh" />
                <TextField label="Câu kết của chuỗi" name="outro" value={form.outro} maxLength={100} onChange={(e) => setForm({ ...form, outro: e.target.value })} hint="Trống = câu kết của kênh" />
              </div>
              <StockModeSelect value={form.stock_mode ?? "auto"} onChange={(v) => setForm({ ...form, stock_mode: v ?? "auto" })} />
              <TextField label="Chủ đề mặc định (tuỳ chọn)" name="pillar" value={form.pillar} maxLength={40} onChange={(e) => setForm({ ...form, pillar: e.target.value })} />
              <div className="flex gap-3">
                <SubmitButton busy={busy}>{editing ? "Lưu chuỗi" : "Tạo chuỗi"}</SubmitButton>
                <Button onClick={() => (setForm(null), setEditing(null))}>Huỷ</Button>
              </div>
            </form>
          )}
          {data.length === 0 && !form ? (
            <p className="text-sm text-muted">Chưa có chuỗi nào. Tạo một chuỗi để các tập giữ cùng nhân vật và bối cảnh.</p>
          ) : (
            <ul className="divide-y divide-border">
              {data.map((s) => (
                <li key={s.id} className="py-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="font-semibold">
                      {s.name} <span className="ml-1 rounded-full bg-surface-2 px-2 py-0.5 text-xs font-normal text-muted">{MODE_LABEL[s.mode ?? "topic"]}</span>
                    </p>
                    {s.mode === "story" ? (
                      <p className="text-xs text-muted">
                        {(s.cast_ids ?? []).map(name).join(", ")} · {s.episodes} tập đã dựng · tập tiếp theo: {s.next_episode}
                      </p>
                    ) : (
                    <p className="text-xs text-muted">
                      {name(s.host_id)}
                      {s.guest_rotation?.length ? ` + luân phiên ${s.guest_rotation.map(name).join(" → ")} (tập tới: ${name(s.next_guest_id ?? null)})` : s.guest_id ? ` + ${name(s.guest_id)}` : ""} · {lib.settings.find((x) => x.id === s.setting)?.label ?? s.setting} · {s.episodes} tập · tập tiếp theo: {s.next_episode}
                    </p>
                    )}
                  </div>
                  <div className="flex gap-2">
                    <Button aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? null : s.id)}>
                      {open === s.id ? "Ẩn tập" : "Xem tập"}
                    </Button>
                    {s.mode === "story" ? (
                      <Button variant="primary" aria-pressed={openStory === s.id} onClick={() => goStory(openStory === s.id ? null : s.id)}>
                        {openStory === s.id ? "Đóng chuỗi" : "Mở chuỗi"}
                      </Button>
                    ) : (
                    <Button onClick={() => (setEditing(s), setForm({ name: s.name, description: s.description, host_id: s.host_id, guest_id: s.guest_id, guest_rotation: s.guest_rotation ?? [], setting: s.setting, intro: s.intro, outro: s.outro, pillar: s.pillar, stock_mode: s.stock_mode ?? "auto", voices: s.voices ?? {}, look: s.look ?? "", aspect: s.aspect ?? "" }))}>
                      Sửa
                    </Button>
                    )}
                    <Button
                      onClick={async () => {
                        await api.archiveSeries(s.id);
                        await reload();
                      }}
                    >
                      Lưu trữ
                    </Button>
                  </div>
                  </div>
                  {open === s.id ? <SeriesEpisodes id={s.id} /> : null}
                </li>
              ))}
            </ul>
          )}
          {openStory ? (
            <section aria-label="Chuỗi kể chuyện đang mở" className="border-t border-border pt-4">
              <StoryStudio storyId={openStory} onOpen={(id) => goStory(id)} />
            </section>
          ) : null}
        </div>
      )}
      <ConfirmDialog
        open={voiceAsk !== null}
        title="Đổi giọng cho cả các tập đã có?"
        confirmLabel="Cả tập cũ"
        secondaryLabel="Chỉ tập mới"
        busy={busy}
        onCancel={() => setVoiceAsk(null)}
        onSecondary={() => void submit("new")}
        onConfirm={() => void submit("all")}
      >
        <p>{voiceAsk}</p>
        <p>“Cả tập cũ”: các cảnh đó về nháp, app không tự đọc lại. Bạn bấm tạo cảnh ở từng tập khi sẵn sàng. Tập đã đăng giữ nguyên.</p>
      </ConfirmDialog>
    </Card>
  );
}

export function CharacterStudio() {
  const toast = useToast();
  const { data, error, reload } = useApi(api.characters);
  const [selected, setSelected] = useState<number | "new" | null>(null);

  if (error && !data) return <LoadError error={error} onRetry={reload} />;
  if (!data) return <Skeleton className="h-[420px] rounded-[24px]" />;
  const current = selected === "new" ? null : (data.characters.find((c) => c.id === selected) ?? data.characters.find((c) => c.is_host) ?? null);
  const editorKey = selected === "new" ? "new" : String(current?.id ?? "none");

  return (
    <div className="space-y-6">
      <section aria-label="Danh sách nhân vật" className="flex flex-wrap gap-3 pb-2">
        {data.characters.map((c) => (
          <button
            key={c.id}
            type="button"
            aria-pressed={current?.id === c.id && selected !== "new"}
            onClick={() => setSelected(c.id)}
            className={`flex w-32 shrink-0 flex-col items-center gap-1 rounded-3xl p-3 ring-2 transition ${current?.id === c.id && selected !== "new" ? "bg-surface ring-primary" : "bg-surface ring-transparent hover:ring-surface-2"}`}
          >
            <span className="grid h-28 place-items-end" aria-hidden>
              <CharacterPreview spec={c} size={80} pose="idle" animate={false} />
            </span>
            <span className="max-w-full truncate text-sm font-semibold">{c.name}</span>
            <span className="text-xs text-muted">
              {c.species_label}
              {c.is_host ? " · người dẫn" : ""}
            </span>
          </button>
        ))}
        <button
          type="button"
          onClick={() => setSelected("new")}
          aria-pressed={selected === "new"}
          className={`flex w-32 shrink-0 flex-col items-center justify-center gap-2 whitespace-nowrap rounded-3xl border-2 border-dashed p-3 text-xs font-semibold ${selected === "new" ? "border-primary text-text" : "border-border text-muted hover:text-text"}`}
        >
          <Plus aria-hidden /> <span>Thêm nhân vật</span>
        </button>
      </section>

      <Editor
        key={editorKey}
        lib={data}
        current={current}
        onSaved={async (c, msg) => {
          await reload();
          if (c) setSelected(c.id);
          toast({ kind: "success", title: msg });
        }}
      />
      <SeriesPanel lib={data} />
    </div>
  );
}
