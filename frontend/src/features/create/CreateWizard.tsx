"use client";

import { ArrowRight, BookHeart, BookOpenCheck, Check, FileClock, Layers, Lightbulb, Lock, Pencil, Repeat2, ShoppingBag, Sparkles, UserRound, Wand2, type LucideIcon, Palette, PenLine } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";

import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/Feedback";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { AutoView } from "@/features/auto/AutoView";
import { BatchView } from "@/features/auto/BatchView";
import { FreeVideoForm } from "@/features/freeform/FreeVideoForm";
import { unfinished } from "@/features/home/QuickStart";
import { AnalysisPanel, ApplyPanel } from "@/features/references/ReferencesView";
import { ResearchView } from "@/features/research/ResearchView";
import { TrendsView } from "@/features/trends/TrendsView";
import { CreateVideoForm } from "@/features/storyboard/CreateVideoForm";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";

import type { Brief, ContentLength, NextPart } from "@/lib/types";

import { MusicLibraryButton } from "../music/MusicPicker";
import { VoiceField } from "../voices/VoicePicker";
import { IdeaManual, IdeaPanel, ideaTitle, useIdeas } from "./IdeaStep";
import { briefOf, bodyFor, castOf, flowQuery, parseFlow, SOURCE_INFO, WIZARD_STEPS, type Count, type Flow, type Mode, type Source, presetFor } from "./flow";
import { CastDrawer, castLabel, Drawer, REWRITE_INFO, SamplePanel } from "./Pickers";

const LENGTH_LABEL: Record<ContentLength, string> = { short: "Ngắn ~20s", medium: "Vừa ~40s", long: "Dài ~60s" };
const NEXT_PART_INFO: [NextPart, string, string][] = [
  ["auto", "Tự động", "Còn đủ tư liệu thì giữ lại cho phần sau (lưu thành ý tưởng) và câu kết dẫn vào nó; không thì làm video lẻ."],
  ["yes", "Có phần sau", "Luôn để dành một phần cho phần sau; câu kết dừng ở một sự kiện / câu hỏi cụ thể của phần sau."],
  ["no", "Video lẻ", "Trả lời trọn vẹn, kết bằng một câu hỏi cụ thể; không hứa phần sau."],
];

const SOURCE_ICON: Record<Source, LucideIcon> = { product: ShoppingBag, topic: Sparkles, idea: Lightbulb, reference: BookOpenCheck, story: BookHeart, draft: FileClock };

/** Thanh 8 bước gọn: bước 1–2 ở đây; từ Phân cảnh trở đi tiếp tục ở trang video. */
function WizardSteps({ current }: { current: 1 | 2 }) {
  return (
    <nav aria-label="Các bước tạo video" className="mb-6 rounded-[20px] border border-border bg-surface p-3 shadow-[var(--shadow-card)]">
      <p className="px-1 pb-2 text-sm font-semibold lg:hidden">
        Bước {current}/8 · {WIZARD_STEPS[current - 1]}
      </p>
      <ol className="grid grid-cols-8 gap-1">
        {WIZARD_STEPS.map((label, i) => {
          const n = i + 1;
          const state = n < current ? "done" : n === current ? "now" : "later";
          return (
            <li key={label} aria-current={state === "now" ? "step" : undefined} className="min-w-0">
              <div className={`h-1.5 rounded-full ${state === "later" ? "bg-surface-2" : state === "done" ? "bg-green" : "bg-primary"}`} />
              <div className="mt-2 hidden min-w-0 items-center gap-1.5 lg:flex">
                <span
                  className={`grid size-5 shrink-0 place-items-center rounded-full text-[11px] font-bold ${
                    state === "done" ? "bg-green text-on-accent" : state === "now" ? "bg-primary text-on-accent" : "bg-surface-2 text-muted"
                  }`}
                >
                  {state === "done" ? <Check size={12} strokeWidth={3} /> : n > 2 ? <Lock size={10} /> : n}
                </span>
                <span className={`truncate text-xs ${state === "now" ? "font-semibold text-text" : "text-muted"}`} title={label}>
                  {label}
                </span>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 px-1 text-xs text-muted">Từ bước 3 (Phân cảnh) trở đi, video mở ở trang riêng và tiến trình được lưu trên máy chủ — làm dở quay lại vẫn còn.</p>
    </nav>
  );
}

function Choice({ on, onClick, icon: Icon, title, text, disabled }: { on: boolean; onClick: () => void; icon: LucideIcon; title: string; text: string; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={on}
      disabled={disabled}
      onClick={onClick}
      className={`flex min-w-0 cursor-pointer items-start gap-3 rounded-2xl border p-4 text-left transition disabled:cursor-not-allowed disabled:opacity-45 ${
        on ? "border-primary bg-primary/10 ring-1 ring-primary/40" : "border-border bg-surface-2/50 hover:border-primary/40"
      }`}
    >
      <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${on ? "bg-primary text-on-accent" : "bg-surface text-primary"}`}>
        <Icon size={19} />
      </span>
      <span className="min-w-0">
        <span className="block font-semibold">{title}</span>
        <span className="mt-0.5 block text-xs text-muted">{text}</span>
      </span>
    </button>
  );
}

/** Khép vòng: video đã đăng có kết quả -> "làm thêm kiểu này" */
function MoreLikeThis({ set }: { set: (p: Partial<Flow>) => void }) {
  const { data } = useApi(api.briefSuggestions);
  if (!data?.length) return null;
  return (
    <div>
      <p className="mb-2 text-sm font-semibold">Làm thêm kiểu này</p>
      <ul className="grid gap-2 md:grid-cols-2">
        {data.map((s) => (
          <li key={s.video_id} className="min-w-0">
            <button
              type="button"
              onClick={() => set({ source: s.brief.source, product: s.brief.product ?? undefined, style: s.brief.style, host: s.brief.host ?? undefined, series: s.brief.series ?? undefined, step: 2 })}
              className="flex w-full min-w-0 items-center gap-2 rounded-xl border border-border bg-surface px-3 py-2 text-left text-sm hover:border-primary/40"
            >
              <Repeat2 size={15} className="shrink-0 text-primary" aria-hidden />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{s.title}</span>
                <span className="block truncate text-xs text-muted">{s.why}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StoryRedirect({ story }: { story?: number }) {
  const router = useRouter();
  const to = story ? `/characters?story=${story}` : "/characters?series=new";
  useEffect(() => {
    router.replace(to);
  }, [router, to]);
  return (
    <Card title="Truyện nhiều tập đã chuyển vào Chuỗi video">
      <p className="text-sm text-muted">
        Đang mở <Link href={to} className="font-semibold text-primary underline">Nhân vật &amp; chuỗi</Link>…
      </p>
    </Card>
  );
}

function SourceStep({ flow, set }: { flow: Flow; set: (p: Partial<Flow>) => void }) {
  const single = flow.source === "draft" || flow.source === "story";
  const [castOpen, setCastOpen] = useState(false);
  const [find, setFind] = useState<"trends" | "research" | null>(null);
  const lib = useApi(api.characters);
  const series = useApi(api.series);
  const lastRef = useRef(flow.ref);
  useEffect(() => {
    // chọn được mẫu từ Xu hướng / Nghiên cứu -> đóng ngăn tìm mẫu
    if (flow.ref !== lastRef.current) setFind(null);
    lastRef.current = flow.ref;
  }, [flow.ref]);
  const voices = useApi(api.voices);
  const needRef = flow.source === "reference" && !flow.ref && !flow.refs.length;
  const needIdea = flow.source === "idea" && !flow.idea && !flow.ideas.length;
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <Card title="1. Nguồn nội dung" subtitle="Chọn video làm từ đâu và muốn tự làm từng bước hay để máy làm hết.">
        <div className="space-y-6">
          <div role="radiogroup" aria-label="Nguồn nội dung" className="grid gap-3 md:grid-cols-2">
            {(Object.keys(SOURCE_INFO) as Source[]).filter((s) => s !== "story").map((s) => (
              <Choice key={s} on={flow.source === s} onClick={() => set({ source: s })} icon={SOURCE_ICON[s]} title={SOURCE_INFO[s].title} text={SOURCE_INFO[s].text} />
            ))}
          </div>
          {flow.source === "reference" && <SamplePanel flow={flow} set={set} onFind={() => setFind("trends")} />}
          {flow.source === "idea" && <IdeaPanel flow={flow} set={set} />}
          <MoreLikeThis set={set} />
          <div>
            <p className="mb-2 text-sm font-semibold">Cách làm</p>
            <div role="radiogroup" aria-label="Cách làm" className="grid gap-3 md:grid-cols-2">
              <Choice on={flow.mode === "manual"} onClick={() => set({ mode: "manual", count: "one" })} icon={Pencil} title="Tự làm từng bước" text="AI viết nội dung chính, bạn sửa từng phần rồi chia cảnh." />
              <Choice
                on={flow.mode === "auto"}
                onClick={() => set({ mode: "auto" })}
                disabled={single}
                icon={Wand2}
                title="Tự động 1 bấm"
                text={flow.source === "story" ? "Truyện: người duyệt dàn ý và từng tập, không chạy tự động." : single ? "Bản nháp mở lại đúng chỗ đang dừng." : "Máy làm từ ý tưởng (hoặc video mẫu) đến video, dừng ở Chờ duyệt."}
              />
            </div>
          </div>
          <div>
            <p className="mb-2 text-sm font-semibold">Số lượng</p>
            <div role="radiogroup" aria-label="Số lượng" className="grid gap-3 md:grid-cols-2">
              <Choice on={flow.count === "one"} onClick={() => set({ count: "one" })} icon={Sparkles} title="1 video" text="Làm một video, theo dõi từng bước." />
              <Choice
                on={flow.count === "batch"}
                onClick={() => set({ count: "batch", mode: "auto" })}
                disabled={single}
                icon={Layers}
                title="Hàng loạt"
                text={flow.source === "story" ? "Truyện làm lần lượt từng tập, tập sau sau khi duyệt tập trước." : single ? "Bản nháp mở lại từng video." : "Nhiều sản phẩm / chủ đề / video mẫu, tạo lần lượt, duyệt cả lô."}
              />
            </div>
          </div>
          {flow.source === "story" ? (
            <p className="rounded-2xl bg-surface-2/60 p-4 text-sm text-muted">
              Truyện chọn dàn nhân vật (2–4 người), giọng cố định của từng người, số tập và độ dài ở bước sau.
            </p>
          ) : (
          <>
          <div>
            <p className="mb-2 text-sm font-semibold">Phong cách</p>
            <div role="radiogroup" aria-label="Phong cách" className="grid gap-3 md:grid-cols-3">
              <Choice
                on={flow.style === "auto"}
                onClick={() => set({ style: "auto" })}
                disabled={flow.source === "draft"}
                icon={Sparkles}
                title="Tự chọn theo nội dung"
                text="Máy xem nội dung rồi chọn phong cách, người dẫn và âm thanh; luôn đổi tay được."
              />
              <Choice on={flow.style === "default"} onClick={() => set({ style: "default" })} icon={Palette} title="Mặc định" text="Linh vật của kênh, bối cảnh màu, hoạt cảnh theo lời nói." />
              <Choice
                on={flow.style === "stickman"}
                onClick={() => {
                  const chosen = (lib.data?.characters ?? []).find((c) => c.id === flow.host);
                  set({ style: "stickman", ...(chosen && chosen.species !== "stickman" ? { host: 0 } : {}) });
                }}
                disabled={flow.source === "draft"}
                icon={PenLine}
                title="Người que kể chuyện"
                text={flow.source === "draft" ? "Bản nháp giữ phong cách cũ (đổi trong Phân cảnh)." : "Người que vẽ tay trên bảng trắng, từng nét hiện theo lời, có hiệu ứng âm thanh."}
              />
            </div>
            {flow.style === "auto" && (
              <p className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted">
                Nhạc nền chọn theo nội dung từ thư viện nhạc (chuyện nghiêm túc không dùng nhạc vui); bật/tắt và nghe thử trong
                <MusicLibraryButton label="Thư viện nhạc" />
              </p>
            )}
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <VoiceField
                label={<span className="font-semibold">Giọng đọc</span>}
                ariaLabel="Giọng đọc của video"
                emptyLabel="Giọng của người dẫn"
                voices={voices.data ?? []}
                value={flow.voice}
                onChange={(v) => set({ voice: v })}
                disabled={single}
                className="h-11 rounded-2xl border border-border bg-surface-2/50 px-3 text-sm"
              />
            </div>
            {flow.mode === "auto" && (
              <fieldset className="md:col-span-2">
                <legend className="mb-2 text-sm font-semibold">Phần sau</legend>
                <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Phần sau">
                  {NEXT_PART_INFO.map(([v, label, hint]) => (
                    <button
                      key={v}
                      type="button"
                      role="radio"
                      aria-checked={flow.nextPart === v}
                      title={hint}
                      onClick={() => set({ nextPart: v })}
                      className={`min-h-11 rounded-2xl border px-4 py-2 text-sm ${flow.nextPart === v ? "border-primary bg-primary/10 font-semibold" : "border-border bg-surface-2/50"}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <p className="mt-1 text-xs text-muted">{NEXT_PART_INFO.find(([v]) => v === flow.nextPart)?.[2]}</p>
              </fieldset>
            )}
            <div>
              <p className="mb-2 text-sm font-semibold">Người dẫn & chuỗi</p>
              <button
                type="button"
                disabled={single}
                onClick={() => setCastOpen(true)}
                className="flex h-11 w-full min-w-0 items-center gap-2 rounded-2xl border border-border bg-surface-2/50 px-4 text-left text-sm hover:border-primary/40 disabled:opacity-45"
              >
                <UserRound size={16} className="shrink-0 text-primary" />
                <span className="min-w-0 flex-1 truncate font-medium">{castLabel(flow, lib.data?.characters ?? [], series.data ?? [])}</span>
                <span className="shrink-0 text-xs text-primary">Đổi</span>
              </button>
            </div>
            <div>
              <p className="mb-2 text-sm font-semibold">Độ dài</p>
              <div role="radiogroup" aria-label="Độ dài" className="grid grid-cols-3 gap-2">
                {(Object.keys(LENGTH_LABEL) as ContentLength[]).map((l) => (
                  <button key={l} type="button" role="radio" aria-checked={flow.length === l} disabled={single} onClick={() => set({ length: l })} className={`h-11 truncate rounded-2xl border px-2 text-sm disabled:opacity-45 ${flow.length === l ? "border-primary bg-primary/10 font-semibold" : "border-border bg-surface-2/50"}`}>
                    {LENGTH_LABEL[l]}
                  </button>
                ))}
              </div>
            </div>
          </div>
          </>
          )}
          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-border pt-4">
            {needRef && <p className="text-sm text-amber">Chọn ít nhất một video mẫu ở trên.</p>}
            {needIdea && <p className="text-sm text-amber">Chọn ít nhất một ý tưởng ở trên.</p>}
            <button
              type="button"
              disabled={!flow.source || needRef || needIdea}
              onClick={() => set({ step: 2 })}
              className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full bg-primary px-6 text-sm font-semibold text-on-accent shadow-sm shadow-primary/30 hover:brightness-110 disabled:opacity-50"
            >
              Tiếp tục <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </Card>
      <Summary flow={flow} />
      <CastDrawer open={castOpen} onClose={() => setCastOpen(false)} flow={flow} set={set} />
      <Drawer open={find !== null} title="Tìm video mẫu" onClose={() => setFind(null)}>
        <div role="tablist" aria-label="Tìm mẫu ở" className="mb-4 flex gap-2">
          {(["trends", "research"] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={find === k} onClick={() => setFind(k)} className={`h-9 rounded-full px-4 text-sm ${find === k ? "bg-primary font-semibold text-on-accent" : "bg-surface-2"}`}>
              {k === "trends" ? "Xu hướng" : "Nghiên cứu"}
            </button>
          ))}
        </div>
        <p className="mb-4 text-xs text-muted">Bấm “Phân tích” rồi “Làm video từ mẫu”: mẫu được chọn ngay trong phiếu, giữ phong cách và người dẫn bạn đã chọn.</p>
        {find === "trends" && <TrendsView />}
        {find === "research" && <ResearchView />}
      </Drawer>
    </div>
  );
}

function summaryLines(flow: Flow): [string, string][] {
  const refN = flow.refs.length || (flow.ref ? 1 : 0);
  const ideaN = flow.ideas.length || (flow.idea ? 1 : 0);
  if (flow.source === "story") return [["Nguồn", SOURCE_INFO.story.title], ["Cách làm", "Duyệt dàn ý và từng tập"]];
  return [
    ["Nguồn", flow.source ? SOURCE_INFO[flow.source].title : "Chưa chọn"],
    ...(flow.source === "reference" ? ([["Video mẫu", refN ? `${refN} mẫu · ${REWRITE_INFO[flow.rewrite].title}` : "Chưa chọn"]] as [string, string][]) : []),
    ...(flow.source === "idea" ? ([["Ý tưởng", ideaN ? `${ideaN} ý tưởng` : "Chưa chọn"]] as [string, string][]) : []),
    ["Cách làm", flow.mode === "auto" ? "Tự động 1 bấm" : "Tự làm từng bước"],
    ["Số lượng", flow.count === "batch" ? "Hàng loạt" : "1 video"],
    ["Phong cách", flow.style === "stickman" ? "Người que kể chuyện" : flow.style === "auto" ? "Tự chọn theo nội dung" : "Mặc định"],
    ["Người dẫn", flow.series ? "Theo chuỗi" : flow.host ? "Đã chọn" : "Tự chọn"],
    ["Giọng đọc", flow.voice || "Giọng của người dẫn"],
    ...(flow.mode === "auto" ? ([["Phần sau", NEXT_PART_INFO.find(([v]) => v === flow.nextPart)?.[1] ?? "Tự động"]] as [string, string][]) : []),
    ["Độ dài", LENGTH_LABEL[flow.length]],
  ];
}

function Summary({ flow }: { flow: Flow }) {
  return (
    <Card title="Bạn đã chọn">
      <dl className="space-y-2 text-sm">
        {summaryLines(flow).map(([k, v]) => (
          <div key={k} className="flex justify-between gap-3">
            <dt className="text-muted">{k}</dt>
            <dd className="truncate font-medium">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 border-t border-border pt-3 text-xs text-muted">
        Mọi lựa chọn được lưu thành phiếu sản xuất trên máy chủ: đi sang Xu hướng, Video mẫu hay Sản phẩm rồi quay lại vẫn còn. Video không tự đăng: luôn dừng ở Duyệt.
      </p>
    </Card>
  );
}

function SummaryBar({ flow, onEdit, onMode }: { flow: Flow; onEdit: () => void; onMode?: (m: Mode) => void }) {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-border bg-surface px-4 py-3 text-sm">
      {summaryLines(flow).map(([k, v]) => (
        <span key={k} className="whitespace-nowrap">
          <span className="text-muted">{k}: </span>
          <span className="font-semibold">{v}</span>
        </span>
      ))}
      {onMode && (
        <button
          type="button"
          onClick={() => onMode(flow.mode === "auto" ? "manual" : "auto")}
          className="ml-auto inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-border px-4 text-sm font-semibold hover:bg-surface-2"
        >
          {flow.mode === "auto" ? <Pencil size={14} /> : <Wand2 size={14} />}
          {flow.mode === "auto" ? "Đổi sang Tự làm từng bước" : "Đổi sang Tự động 1 bấm"}
        </button>
      )}
      <button type="button" onClick={onEdit} className={`${onMode ? "" : "ml-auto "}inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-border px-4 text-sm font-semibold hover:bg-surface-2`}>
        <Pencil size={14} /> Sửa lựa chọn
      </button>
    </div>
  );
}

function DraftList() {
  const { data } = useApi(api.videos);
  const todo = data ? unfinished(data) : null;
  return (
    <Card title="Video đang làm dở" subtitle="Mở lại để chạy tiếp từ bước đang dừng.">
      {todo === null ? (
        <p className="text-sm text-muted">Đang tải…</p>
      ) : todo.length === 0 ? (
        <EmptyState icon={FileClock} title="Không có video nào đang dở" description="Chọn nguồn khác để tạo video mới." />
      ) : (
        <ul className="divide-y divide-border">
          {todo.map((v) => (
            <li key={v.id} className="flex items-center gap-3 py-2.5">
              <Link href={v.status === "rendering" ? `/videos/${v.id}` : `/videos/${v.id}/edit`} className="min-w-0 flex-1 truncate font-medium hover:text-primary hover:underline">
                {v.title}
              </Link>
              <StatusBadge status={v.status} />
              <Link href={`/videos/${v.id}`} className="whitespace-nowrap text-sm font-semibold text-primary hover:underline">
                Tiếp tục
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/** Bước 2 khi làm từng bước từ một video mẫu: xem phân tích + viết lại, giữ phong cách / người dẫn. */
function ReferenceStep({ flow }: { flow: Flow }) {
  const { data: r, error } = useApi(() => (flow.ref ? api.reference(flow.ref) : Promise.resolve(null)), [flow.ref]);
  if (!flow.ref) return <Card><EmptyState icon={BookOpenCheck} title="Chưa chọn video mẫu" description="Bấm “Sửa lựa chọn” để chọn một mẫu." /></Card>;
  if (error) return <Card><p className="text-sm text-danger">{error.message}</p></Card>;
  if (!r) return <Card><p className="text-sm text-muted">Đang tải mẫu…</p></Card>;
  const cast = castOf(flow);
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <ApplyPanel r={r} initialMode="remix" cast={{ preset: presetFor(flow), host_id: cast.host_id, series_id: cast.series_id, rewrite: flow.rewrite, product: flow.product }} />
      <Card title={r.title}>
        <AnalysisPanel r={r} />
      </Card>
    </div>
  );
}

export function CreateWizard() {
  const params = useSearchParams();
  const router = useRouter();
  const saved = useApi(api.getBrief);
  const refList = useApi(api.references);
  const ideaList = useIdeas();
  const bare = params.toString() === "";
  const flow = parseFlow((k) => params.get(k), saved.data);
  const lastSaved = useRef<string>("");
  // Vào /create không kèm gì: mở lại phiếu đang soạn
  const restored = useRef(false);
  useEffect(() => {
    // chỉ một lần, ngay khi đọc xong phiếu — không ghi đè lựa chọn bạn vừa bấm
    if (restored.current || !saved.data) return;
    restored.current = true;
    if (bare && saved.data.source) router.replace(flowQuery({ ...parseFlow(() => null, saved.data), source: saved.data.source }), { scroll: false });
  }, [bare, saved.data, router]);
  // Lưu phiếu lên máy chủ mỗi khi đổi lựa chọn (sau khi đã đọc phiếu cũ)
  const brief: Brief = briefOf(flow);
  const key = JSON.stringify(brief);
  useEffect(() => {
    if (!saved.data || (bare && saved.data.source) || key === lastSaved.current) return;
    lastSaved.current = key;
    const t = window.setTimeout(() => void api.saveBrief(JSON.parse(key) as Brief).catch(() => undefined), 300);
    return () => window.clearTimeout(t);
  }, [key, saved.data, bare]);

  // Bấm nhanh nhiều lựa chọn liền nhau: URL chưa kịp cập nhật thì gộp vào lựa chọn mới nhất,
  // không để lần bấm sau ghi đè lần bấm trước.
  const stateKey = `${params.toString()}|${saved.data ? 1 : 0}`;
  const [pending, setPending] = useState<{ key: string; flow: Flow } | null>(null);
  const current = pending?.key === stateKey ? pending.flow : flow;
  const set = (p: Partial<Flow>) => {
    const next: Flow = { ...current, ...p };
    if (p.source === "draft" || p.source === "story") Object.assign(next, { mode: "manual" as Mode, count: "one" as Count });
    if (p.source && p.source !== "story") next.story = undefined;
    if (p.count === "batch") next.mode = "auto";
    if (p.source && p.source !== "reference") Object.assign(next, { ref: undefined, refs: [] });
    if (p.source && p.source !== "idea") Object.assign(next, { idea: undefined, ideas: [] });
    setPending({ key: stateKey, flow: next });
    router.replace(flowQuery(next), { scroll: false });
  };

  // Truyện đã gộp vào Chuỗi video: link cũ /create?source=story(&story=id) chuyển sang đó
  if (current.source === "story") return <StoryRedirect story={current.story} />;
  if (current.step === 1) {
    return (
      <>
        <WizardSteps current={1} />
        <SourceStep flow={current} set={set} />
      </>
    );
  }
  const body = bodyFor(current);
  const cast = castOf(current);
  const refTitle = (id: number) => refList.data?.find((r) => r.id === id)?.title ?? `Mẫu #${id}`;
  const refItems = (f: Flow) => (f.refs.length ? f.refs : f.ref ? [f.ref] : []).map((id) => ({ id, title: refTitle(id) }));
  const ideaName = (id: number) => {
    const i = ideaList.items.find((x) => x.id === id);
    return i ? ideaTitle(i) : `Ý tưởng #${id}`;
  };
  const ideaItems = (f: Flow) => (f.ideas.length ? f.ideas : f.idea ? [f.idea] : []).map((id) => ({ id, title: ideaName(id) }));
  return (
    <>
      <WizardSteps current={2} />
      <SummaryBar
        flow={current}
        onEdit={() => set({ step: 1, run: undefined })}
        // đổi cách làm ngay ở bước 2, không phải quay lại bước 1 (chưa chạy gì, chưa tốn gì)
        onMode={current.count === "one" && !current.run && current.source !== "draft" ? (m) => set({ mode: m }) : undefined}
      />
      {body === "batch" && (
        <BatchView
          key={`${refList.data ? "r" : "n"}${ideaList.data ? "i" : ""}`}
          preset={presetFor(current)}
          cast={cast}
          refs={current.source === "reference" ? { items: refItems(current), rewrite: current.rewrite } : undefined}
          ideas={current.source === "idea" ? ideaItems(current) : undefined}
        />
      )}
      {body === "auto" && (
        <AutoView
          key={`${current.source}-${current.ref ?? ""}-${current.idea ?? ""}-${refList.data ? "r" : "n"}${ideaList.data ? "i" : ""}`}
          productId={current.product}
          runId={current.run}
          mode={current.source === "topic" ? "topic" : "product"}
          preset={presetFor(current)}
          cast={cast}
          reference={current.source === "reference" && current.ref ? { id: current.ref, title: refTitle(current.ref), rewrite: current.rewrite } : undefined}
          idea={current.source === "idea" && current.idea ? { id: current.idea, title: ideaName(current.idea) } : undefined}
        />
      )}
      {body === "idea" && <IdeaManual flow={current} />}
      {body === "product" && <CreateVideoForm productId={current.product} embedded preset={presetFor(current)} cast={cast} />}
      {body === "topic" && <FreeVideoForm embedded preset={presetFor(current)} cast={cast} />}
      {body === "reference" && <ReferenceStep flow={current} />}
      {body === "draft" && <DraftList />}
    </>
  );
}

