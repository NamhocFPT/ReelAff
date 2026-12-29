"use client";

import { ArrowRight, BookOpenCheck, Check, FileClock, Layers, Lock, Pencil, ShoppingBag, Sparkles, Wand2, type LucideIcon, Palette, PenLine } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/Feedback";
import { StatusBadge } from "@/components/ui/StatusBadge";
import { AutoView } from "@/features/auto/AutoView";
import { BatchView } from "@/features/auto/BatchView";
import { FreeVideoForm } from "@/features/freeform/FreeVideoForm";
import { unfinished } from "@/features/home/QuickStart";
import { ReferencesView } from "@/features/references/ReferencesView";
import { CreateVideoForm } from "@/features/storyboard/CreateVideoForm";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";

import { bodyFor, flowQuery, parseFlow, SOURCE_INFO, WIZARD_STEPS, type Count, type Flow, type Mode, type Source, presetFor } from "./flow";

const SOURCE_ICON: Record<Source, LucideIcon> = { product: ShoppingBag, topic: Sparkles, reference: BookOpenCheck, draft: FileClock };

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

function SourceStep({ flow, set }: { flow: Flow; set: (p: Partial<Flow>) => void }) {
  const single = flow.source === "reference" || flow.source === "draft";
  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
      <Card title="1. Nguồn nội dung" subtitle="Chọn video làm từ đâu và muốn tự làm từng bước hay để máy làm hết.">
        <div className="space-y-6">
          <div role="radiogroup" aria-label="Nguồn nội dung" className="grid gap-3 md:grid-cols-2">
            {(Object.keys(SOURCE_INFO) as Source[]).map((s) => (
              <Choice key={s} on={flow.source === s} onClick={() => set({ source: s })} icon={SOURCE_ICON[s]} title={SOURCE_INFO[s].title} text={SOURCE_INFO[s].text} />
            ))}
          </div>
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
                text={single ? "Không áp dụng cho nguồn này." : "Máy làm từ ý tưởng đến video, dừng ở Chờ duyệt."}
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
                text={single ? "Không áp dụng cho nguồn này." : "Nhiều sản phẩm / chủ đề, tạo lần lượt, duyệt cả lô."}
              />
            </div>
          </div>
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
                onClick={() => set({ style: "stickman" })}
                disabled={flow.source === "draft"}
                icon={PenLine}
                title="Người que kể chuyện"
                text={flow.source === "draft" ? "Bản nháp giữ phong cách cũ (đổi trong Phân cảnh)." : "Người que vẽ tay trên bảng trắng, từng nét hiện theo lời, có hiệu ứng âm thanh."}
              />
            </div>
          </div>
          <div className="flex justify-end border-t border-border pt-4">
            <button
              type="button"
              disabled={!flow.source}
              onClick={() => set({ step: 2 })}
              className="inline-flex h-11 items-center gap-2 whitespace-nowrap rounded-full bg-primary px-6 text-sm font-semibold text-on-accent shadow-sm shadow-primary/30 hover:brightness-110 disabled:opacity-50"
            >
              Tiếp tục <ArrowRight size={16} />
            </button>
          </div>
        </div>
      </Card>
      <Summary flow={flow} />
    </div>
  );
}

function summaryLines(flow: Flow): [string, string][] {
  return [
    ["Nguồn", flow.source ? SOURCE_INFO[flow.source].title : "Chưa chọn"],
    ["Cách làm", flow.mode === "auto" ? "Tự động 1 bấm" : "Tự làm từng bước"],
    ["Số lượng", flow.count === "batch" ? "Hàng loạt" : "1 video"],
    ["Phong cách", flow.style === "stickman" ? "Người que kể chuyện" : flow.style === "auto" ? "Tự chọn theo nội dung" : "Mặc định"],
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
        Chuỗi, nhân vật, độ dài, khung hình và cảnh nền chọn ở bước 2 ngay cạnh nội dung. Video không tự đăng: luôn dừng ở Duyệt.
      </p>
    </Card>
  );
}

function SummaryBar({ flow, onEdit }: { flow: Flow; onEdit: () => void }) {
  return (
    <div className="mb-6 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl border border-border bg-surface px-4 py-3 text-sm">
      {summaryLines(flow).map(([k, v]) => (
        <span key={k} className="whitespace-nowrap">
          <span className="text-muted">{k}: </span>
          <span className="font-semibold">{v}</span>
        </span>
      ))}
      <button type="button" onClick={onEdit} className="ml-auto inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-full border border-border px-4 text-sm font-semibold hover:bg-surface-2">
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

export function CreateWizard() {
  const params = useSearchParams();
  const router = useRouter();
  const flow = parseFlow((k) => params.get(k));
  const set = (p: Partial<Flow>) => {
    const next: Flow = { ...flow, ...p };
    if (p.source === "reference" || p.source === "draft") Object.assign(next, { mode: "manual" as Mode, count: "one" as Count });
    router.replace(flowQuery(next), { scroll: false });
  };

  if (flow.step === 1) {
    return (
      <>
        <WizardSteps current={1} />
        <SourceStep flow={flow} set={set} />
      </>
    );
  }
  const body = bodyFor(flow);
  return (
    <>
      <WizardSteps current={2} />
      <SummaryBar flow={flow} onEdit={() => set({ step: 1, run: undefined })} />
      {body === "batch" && <BatchView preset={presetFor(flow)} />}
      {body === "auto" && <AutoView key={flow.source} productId={flow.product} runId={flow.run} mode={flow.source === "topic" ? "topic" : "product"} preset={presetFor(flow)} />}
      {body === "product" && <CreateVideoForm productId={flow.product} embedded preset={presetFor(flow)} />}
      {body === "topic" && <FreeVideoForm embedded preset={presetFor(flow)} />}
      {body === "reference" && <ReferencesView />}
      {body === "draft" && <DraftList />}
    </>
  );
}
