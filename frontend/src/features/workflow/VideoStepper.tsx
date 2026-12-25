"use client";

import { ArrowRight, Check, ChevronDown, CircleHelp, Lock, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { api } from "@/lib/api";
import type { WorkflowStep } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { HELP, STATE, WHO } from "./steps";

function StepIcon({ step, index }: { step: WorkflowStep; index: number }) {
  if (step.state === "done") return <Check size={14} strokeWidth={3} />;
  if (step.state === "locked") return <Lock size={12} />;
  if (step.state === "error") return <TriangleAlert size={13} />;
  return <span className="text-xs font-bold">{index + 1}</span>;
}

const CIRCLE: Record<WorkflowStep["state"], string> = {
  done: "bg-green text-on-accent",
  running: "bg-violet text-white animate-pulse",
  needs_you: "bg-primary text-on-accent",
  todo: "bg-surface-2 text-text",
  error: "bg-danger text-white",
  locked: "bg-surface-2 text-muted",
};

/** Hướng dẫn chi tiết của một bước: bạn làm gì, cái gì tự động, thời gian, luật. */
export function StepHelpPanel({ step }: { step: WorkflowStep }) {
  const h = HELP[step.key];
  return (
    <div className="grid gap-4 text-sm md:grid-cols-2" data-testid={`help-${step.key}`}>
      <div>
        <p className="mb-1 font-semibold text-amber">Bạn làm</p>
        <ul className="list-disc space-y-1 pl-5 text-muted">
          {h.you.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
      </div>
      <div>
        <p className="mb-1 font-semibold text-mint">Tự động</p>
        <ul className="list-disc space-y-1 pl-5 text-muted">
          {h.auto.map((t) => (
            <li key={t}>{t}</li>
          ))}
        </ul>
        {h.time && <p className="mt-2 text-xs text-muted">Thời gian: {h.time}</p>}
      </div>
      {h.rules && (
        <div className="md:col-span-2">
          <p className="mb-1 font-semibold text-danger">Luật cần nhớ</p>
          <ul className="list-disc space-y-1 pl-5 text-muted">
            {h.rules.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Thanh tiến trình 8 bước: dính ở đầu trang, bấm bước để tới chỗ làm, luôn có "Bước tiếp theo". */
export function Stepper({ steps, sticky = true }: { steps: WorkflowStep[]; sticky?: boolean }) {
  const current = steps.find((s) => s.state !== "done") ?? null;
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [helpOpen, setHelpOpen] = useState(false);
  const selected = steps.find((s) => s.key === openKey) ?? current ?? steps[steps.length - 1];
  const done = steps.filter((s) => s.state === "done").length;
  const listRef = useRef<HTMLOListElement>(null);
  // Màn hình hẹp: cuộn ngang tới bước đang làm
  useEffect(() => {
    const ol = listRef.current;
    const li = ol?.querySelector<HTMLElement>('[aria-current="step"]')?.parentElement;
    if (ol && li && ol.scrollWidth > ol.clientWidth) ol.scrollLeft = li.offsetLeft - ol.clientWidth / 2 + li.clientWidth / 2;
  }, [current?.key]);
  return (
    <nav
      aria-label="Tiến trình video"
      className={`@container ${sticky ? "z-10 md:sticky md:top-[76px]" : ""} rounded-[24px] border border-border bg-surface/95 p-4 shadow-lg shadow-black/10 backdrop-blur`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3">
        <p className="whitespace-nowrap text-sm font-semibold">
          Tiến trình <span className="text-muted">· {done}/{steps.length} bước</span>
        </p>
        {current && current.state !== "locked" && (
          <Link
            href={current.href}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-primary px-4 py-1.5 text-sm font-semibold text-on-accent hover:brightness-95"
          >
            Bước tiếp theo: {HELP[current.key].action} <ArrowRight size={15} />
          </Link>
        )}
      </div>
      <ol ref={listRef} data-allow-hscroll className="flex gap-0.5 overflow-x-auto pb-1 [scrollbar-width:thin] @2xl:overflow-visible">
        {steps.map((s, i) => {
          const isSel = s.key === selected?.key;
          return (
            <li key={s.key} className="min-w-[84px] flex-1 @2xl:min-w-0">
              <button
                type="button"
                onClick={() => setOpenKey(s.key)}
                aria-current={s.key === current?.key ? "step" : undefined}
                aria-label={`Bước ${i + 1}: ${s.label} — ${STATE[s.state].label}, ${WHO[s.who].label}`}
                title={s.detail}
                className={`flex w-full flex-col items-center gap-1.5 rounded-2xl px-1 py-2 text-center transition ${
                  isSel ? "bg-surface" : "hover:bg-surface/60"
                }`}
              >
                <span className="flex w-full items-center">
                  <span className={`h-0.5 flex-1 ${i === 0 ? "opacity-0" : steps[i - 1].state === "done" ? "bg-green" : "bg-surface-2"}`} />
                  <span className={`flex size-7 shrink-0 items-center justify-center rounded-full ring-4 ${CIRCLE[s.state]} ${STATE[s.state].ring}`}>
                    <StepIcon step={s} index={i} />
                  </span>
                  <span className={`h-0.5 flex-1 ${i === steps.length - 1 ? "opacity-0" : s.state === "done" ? "bg-green" : "bg-surface-2"}`} />
                </span>
                <span className={`text-[11px] font-medium leading-tight @4xl:text-xs ${s.state === "locked" ? "text-muted" : ""}`}>{s.label}</span>
                <span className={`hidden rounded-full px-2 py-0.5 text-[10px] font-semibold leading-tight @4xl:inline-block ${WHO[s.who].cls}`}>{WHO[s.who].label}</span>
              </button>
            </li>
          );
        })}
      </ol>
      {selected && (
        <div className="mt-3 space-y-3 rounded-2xl bg-surface p-3" data-testid="step-detail">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className={`size-2 rounded-full ${STATE[selected.state].dot}`} aria-hidden />
            <span className="font-semibold">{selected.label}</span>
            <span className="text-muted">· {STATE[selected.state].label}</span>
            <span className="w-full text-muted sm:w-auto sm:min-w-0 sm:flex-1">{selected.detail}</span>
            {selected.state !== "locked" && selected.href !== "#" && selected.key !== current?.key && (
              <Link href={selected.href} className="text-sm font-semibold text-primary hover:underline">
                Tới bước này
              </Link>
            )}
            <button
              type="button"
              onClick={() => setHelpOpen((v) => !v)}
              aria-expanded={helpOpen}
              className="inline-flex items-center gap-1 text-sm text-muted hover:text-text"
            >
              <CircleHelp size={15} /> Hướng dẫn <ChevronDown size={14} className={`transition ${helpOpen ? "rotate-180" : ""}`} />
            </button>
          </div>
          {helpOpen && <StepHelpPanel step={selected} />}
        </div>
      )}
    </nav>
  );
}

/** Tiến trình của một video đã tạo: tải lại mỗi khi `version` (trạng thái video/cảnh) đổi. */
export function VideoStepper({ videoId, version }: { videoId: number; version: string }) {
  const { data } = useApi(() => api.workflow(videoId), [videoId, version]);
  if (!data) return <div className="skeleton h-[148px] rounded-[24px]" aria-hidden />;
  return <Stepper steps={data.steps} />;
}
