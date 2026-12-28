"use client";

import { Loader2, Sparkles } from "lucide-react";
import { useState } from "react";

import { Button, Card } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { api, ApiError } from "@/lib/api";
import type { BrandDna, DnaAnalysis } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const input = "w-full rounded-2xl bg-surface-2 px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary";
const EMPTY: BrandDna = { tone_words: [], vocabulary: [], banned: [], hook_styles: [], cta_styles: [], emoji: "light", sentence_length: "short", palette: [], notes: "" };

const toText = (v: string[]) => v.join(", ");
const toList = (v: string) =>
  v
    .split(/[,\n]/)
    .map((x) => x.trim())
    .filter(Boolean);
const toLines = (v: string) =>
  v
    .split("\n")
    .map((x) => x.trim())
    .filter(Boolean);

/** Ô nhập danh sách: gõ tự do, chỉ tách thành danh sách khi rời ô (để gõ được dấu phẩy, xuống dòng). */
function ListInput({ label, value, onCommit, lines = false, className }: { label: string; value: string[]; onCommit: (v: string[]) => void; lines?: boolean; className: string }) {
  const joined = lines ? value.join("\n") : toText(value);
  const [text, setText] = useState<string | null>(null);
  const shown = text ?? joined;
  const commit = () => {
    if (text == null) return;
    onCommit(lines ? toLines(text) : toList(text));
    setText(null);
  };
  return lines ? (
    <textarea aria-label={label} className={className} value={shown} onChange={(e) => setText(e.target.value)} onBlur={commit} />
  ) : (
    <input aria-label={label} className={className} value={shown} onChange={(e) => setText(e.target.value)} onBlur={commit} />
  );
}

function Field({ label, hint, children }: { label: string; hint: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-sm font-medium">{label}</span>
      {children}
      <span className="block text-xs text-muted">{hint}</span>
    </label>
  );
}

/** Brand DNA: điền theo hướng dẫn hoặc để AI đọc bài cũ của bạn, lưu thành phiên bản. */
export function BrandDnaCard() {
  const toast = useToast();
  const raw = useApi(api.brandDna);
  // phòng dữ liệu cũ/không đúng dạng
  const state = { ...raw, data: raw.data && Array.isArray(raw.data.versions) ? raw.data : undefined };
  const [draft, setDraft] = useState<BrandDna | null>(null);
  const [posts, setPosts] = useState("");
  const [analysis, setAnalysis] = useState<DnaAnalysis | null>(null);
  const [busy, setBusy] = useState<"analyze" | "save" | null>(null);
  const [note, setNote] = useState("");

  const d: BrandDna = draft ?? state.data?.active ?? EMPTY;
  const set = (p: Partial<BrandDna>) => setDraft({ ...d, ...p });

  async function analyze() {
    setBusy("analyze");
    try {
      const r = await api.analyzeDna(posts);
      setAnalysis(r);
      setDraft(r.dna);
      setNote(r.source === "rules" ? "Từ phân tích bài (đếm tự động)" : "Từ phân tích bài (AI)");
    } catch (e) {
      toast({ kind: "error", title: "Chưa phân tích được", body: e instanceof ApiError ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  }

  async function save() {
    setBusy("save");
    try {
      const r = await api.saveDna(d, note, analysis ? "analysis" : "manual");
      state.setData(() => r);
      setDraft(null);
      setAnalysis(null);
      setNote("");
      toast({ kind: "success", title: "Đã lưu Brand DNA", body: "AI sẽ viết theo bản này từ lần tạo nội dung tiếp theo." });
    } catch (e) {
      toast({ kind: "error", title: "Chưa lưu được", body: e instanceof ApiError ? e.message : String(e) });
    } finally {
      setBusy(null);
    }
  }

  async function activate(id: number) {
    try {
      const r = await api.activateDna(id);
      state.setData(() => r);
      setDraft(null);
      toast({ kind: "success", title: "Đã dùng lại phiên bản này" });
    } catch (e) {
      toast({ kind: "error", title: e instanceof ApiError ? e.message : "Có lỗi xảy ra" });
    }
  }

  return (
    <Card
      title="Brand DNA"
      subtitle="Cá tính viết của Fanpage. Bản đang dùng được đưa vào mọi lần AI viết ý tưởng, kịch bản, sửa video."
    >
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] [&>*]:min-w-0">
        <div className="space-y-4">
          <details className="rounded-2xl border border-border p-3" open={!state.data?.active}>
            <summary className="cursor-pointer text-sm font-medium">Để AI đọc bài cũ của bạn (không bắt buộc)</summary>
            <p className="mt-2 text-xs text-muted">
              Dán 3–20 bài hoặc caption <b>của chính Fanpage bạn</b>, mỗi bài cách nhau một dòng trống. Có khoá Gemini/Claude thì AI tóm tắt, không có thì ứng dụng đếm đơn giản. Kết quả chỉ là bản nháp để bạn sửa.
            </p>
            <textarea aria-label="Bài của Fanpage" className={`${input} mt-2 h-32`} maxLength={30000} value={posts} onChange={(e) => setPosts(e.target.value)} placeholder={"Bài 1…\n\nBài 2…"} />
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <Button className="whitespace-nowrap" disabled={posts.trim().length < 40 || busy !== null} onClick={() => void analyze()}>
                {busy === "analyze" ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Sparkles size={14} aria-hidden />} Phân tích
              </Button>
              {analysis && (
                <span className="text-xs text-muted">
                  Đã đọc {analysis.stats.posts} bài · {analysis.stats.avg_words_per_sentence} từ/câu · {analysis.stats.emoji_per_post} emoji/bài ·{" "}
                  {analysis.source === "rules" ? "đếm tự động" : `AI (${analysis.source})`}
                </span>
              )}
            </div>
          </details>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2 [&>*]:min-w-0">
            <Field label="Tính cách giọng văn" hint="Vài tính từ, cách nhau dấu phẩy. Vd: hóm hỉnh, thẳng thắn, gần gũi">
              <ListInput label="Tính cách giọng văn" className={input} value={d.tone_words} onCommit={(v) => set({ tone_words: v })} />
            </Field>
            <Field label="Từ không bao giờ dùng" hint="Cộng thêm vào “Từ cấm” ở Hồ sơ kênh. Vd: rẻ nhất, cam kết">
              <ListInput label="Từ không bao giờ dùng" className={input} value={d.banned} onCommit={(v) => set({ banned: v })} />
            </Field>
            <Field label="Từ / cụm từ đặc trưng" hint="Câu cửa miệng, hashtag riêng. AI dùng tự nhiên, không nhồi.">
              <ListInput label="Từ đặc trưng" className={input} value={d.vocabulary} onCommit={(v) => set({ vocabulary: v })} />
            </Field>
            <div className="grid grid-cols-2 gap-3 [&>*]:min-w-0">
              <Field label="Emoji" hint="Mức dùng emoji">
                <select aria-label="Mức emoji" className={input} value={d.emoji} onChange={(e) => set({ emoji: e.target.value as BrandDna["emoji"] })}>
                  <option value="none">Không dùng</option>
                  <option value="light">Ít</option>
                  <option value="heavy">Nhiều</option>
                </select>
              </Field>
              <Field label="Nhịp câu" hint="Độ dài câu">
                <select aria-label="Nhịp câu" className={input} value={d.sentence_length} onChange={(e) => set({ sentence_length: e.target.value as BrandDna["sentence_length"] })}>
                  <option value="short">Rất ngắn</option>
                  <option value="medium">Vừa</option>
                  <option value="long">Dài</option>
                </select>
              </Field>
            </div>
            <Field label="Kiểu câu mở" hint="Mỗi dòng một kiểu. Vd: Câu hỏi gây tò mò “Bạn có biết…?”">
              <ListInput lines label="Kiểu câu mở" className={`${input} h-24`} value={d.hook_styles} onCommit={(v) => set({ hook_styles: v })} />
            </Field>
            <Field label="Kiểu kêu gọi" hint="Mỗi dòng một kiểu. Link luôn chỉ ở bình luận đầu.">
              <ListInput lines label="Kiểu kêu gọi" className={`${input} h-24`} value={d.cta_styles} onCommit={(v) => set({ cta_styles: v })} />
            </Field>
            <Field label="Bảng màu" hint="Mã màu #RRGGBB, cách nhau dấu phẩy (tối đa 6)">
              <div className="flex items-center gap-2">
                <ListInput label="Bảng màu" className={input} value={d.palette} onCommit={(v) => set({ palette: v })} />
                <span className="flex shrink-0 gap-1">
                  {d.palette
                    .filter((c) => /^#[0-9a-fA-F]{6}$/.test(c))
                    .map((c) => (
                      <span key={c} className="size-5 rounded-full border border-border" style={{ background: c }} title={c} />
                    ))}
                </span>
              </div>
            </Field>
            <Field label="Ghi chú thêm" hint="Điều AI cần nhớ, tối đa 400 ký tự">
              <input aria-label="Ghi chú Brand DNA" className={input} maxLength={400} value={d.notes} onChange={(e) => set({ notes: e.target.value })} />
            </Field>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <input aria-label="Ghi chú phiên bản" className={`${input} min-w-0 max-w-xs flex-1`} maxLength={120} placeholder="Ghi chú phiên bản (vd: bớt emoji)" value={note} onChange={(e) => setNote(e.target.value)} />
            <Button variant="primary" className="whitespace-nowrap" disabled={busy !== null || (!draft && !!state.data?.active)} onClick={() => void save()}>
              {busy === "save" ? <Loader2 size={14} className="animate-spin" aria-hidden /> : null} Lưu thành phiên bản mới
            </Button>
            {draft && (
              <Button onClick={() => setDraft(null)} disabled={busy !== null}>
                Bỏ thay đổi
              </Button>
            )}
          </div>
        </div>

        <aside className="space-y-3">
          <div className="rounded-2xl bg-surface-2/60 p-3">
            <p className="text-sm font-medium">AI sẽ đọc thế này</p>
            <pre className="mt-2 max-h-56 overflow-y-auto whitespace-pre-wrap break-words font-sans text-xs text-muted">{state.data?.prompt_preview || "Chưa có Brand DNA: AI chỉ dựa vào Hồ sơ kênh."}</pre>
            {state.data?.active && (
              <button type="button" className="mt-2 text-xs text-muted underline" onClick={() => void api.dnaOff().then((r) => state.setData(() => r))}>
                Tạm không dùng
              </button>
            )}
          </div>
          <div>
            <p className="mb-1 text-sm font-medium">Phiên bản</p>
            {state.data?.versions.length ? (
              <ul className="space-y-1">
                {state.data.versions.map((v) => {
                  const on = v.id === state.data?.active_version_id;
                  return (
                    <li key={v.id} className="flex items-center justify-between gap-2 rounded-xl px-2 py-1.5 text-xs hover:bg-surface-2">
                      <span className="min-w-0 truncate">
                        <b>Bản {v.number}</b> · {v.source === "analysis" ? "từ phân tích" : "tự điền"}
                        {v.note ? ` · ${v.note}` : ""}
                      </span>
                      {on ? (
                        <span className="shrink-0 text-primary">Đang dùng</span>
                      ) : (
                        <button type="button" onClick={() => void activate(v.id)} className="shrink-0 whitespace-nowrap rounded-full bg-surface-2 px-2 py-0.5 hover:text-primary">
                          Dùng bản này
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="text-xs text-muted">Chưa có phiên bản nào.</p>
            )}
          </div>
        </aside>
      </div>
    </Card>
  );
}
