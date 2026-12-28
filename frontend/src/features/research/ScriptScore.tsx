"use client";

import { Gauge, Loader2 } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/Card";
import { api, ApiError } from "@/lib/api";
import type { ScoreCriterion, ScriptScoreResult } from "@/lib/types";

const LABELS: [keyof Pick<ScriptScoreResult, "hook" | "pacing" | "structure" | "ending">, string][] = [
  ["hook", "Mở đầu (3 giây đầu)"],
  ["pacing", "Nhịp kể"],
  ["structure", "Bố cục"],
  ["ending", "Kết bài, kêu gọi"],
];

const tone = (n: number) => (n >= 8 ? "text-green" : n >= 6 ? "text-primary" : n >= 4 ? "text-amber" : "text-danger");
const bar = (n: number) => (n >= 8 ? "bg-green" : n >= 6 ? "bg-primary" : n >= 4 ? "bg-amber" : "bg-danger");

export function ScoreReport({ r, onUseHook }: { r: ScriptScoreResult; onUseHook?: (hook: string) => void }) {
  return (
    <div className="space-y-3" aria-label="Kết quả chấm điểm">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className={`text-3xl font-bold ${tone(r.overall)}`}>{r.overall.toLocaleString("vi-VN")}</span>
        <span className="text-sm text-muted">/10 điểm chung (mở đầu tính gấp đôi)</span>
      </div>
      {r.summary && <p className="text-sm">{r.summary}</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {LABELS.map(([k, label]) => (
          <Criterion key={k} label={label} c={r[k]} />
        ))}
      </div>
      {r.better_hook && (
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-primary/10 px-3 py-2 text-sm">
          <span className="min-w-0 flex-1">
            <span className="block text-xs text-muted">Câu mở đề xuất</span>“{r.better_hook}”
          </span>
          {onUseHook && (
            <Button className="whitespace-nowrap" onClick={() => onUseHook(r.better_hook)}>
              Dùng câu này
            </Button>
          )}
        </div>
      )}
      {r.retention_risks.length > 0 && (
        <div className="text-sm">
          <p className="text-xs font-semibold text-muted">Chỗ người xem dễ bỏ đi</p>
          <ul className="ml-4 list-disc">
            {r.retention_risks.map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Criterion({ label, c }: { label: string; c: ScoreCriterion }) {
  return (
    <div className="min-w-0 rounded-2xl border border-border p-3">
      <div className="flex items-center justify-between gap-2 text-sm">
        <span className="font-semibold">{label}</span>
        <span className={`font-bold ${tone(c.score)}`}>{c.score}/10</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-surface-2">
        <div className={`h-full ${bar(c.score)}`} style={{ width: `${c.score * 10}%` }} />
      </div>
      {c.comment && <p className="mt-2 text-xs text-muted">{c.comment}</p>}
      {c.fixes.length > 0 && (
        <ul className="mt-1 ml-4 list-disc text-xs">
          {c.fixes.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Nút "Chấm điểm kịch bản" dùng được ở bước Nội dung và trình chỉnh sửa. */
export function ScriptScore({ script, title = "", onUseHook, className = "" }: { script: string; title?: string; onUseHook?: (hook: string) => void; className?: string }) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ScriptScoreResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const tooShort = script.trim().length < 20;

  async function run() {
    setBusy(true);
    setError(null);
    try {
      setResult(await api.scoreScript({ script, title }));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={`space-y-3 ${className}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Button onClick={() => void run()} disabled={busy || tooShort} className="whitespace-nowrap">
          {busy ? <Loader2 size={15} className="animate-spin" aria-hidden /> : <Gauge size={15} aria-hidden />} {result ? "Chấm lại" : "Chấm điểm kịch bản"}
        </Button>
        <span className="text-xs text-muted">AI chấm mở đầu, nhịp kể, bố cục, kết bài và gợi ý cách sửa.</span>
      </div>
      {error && <p className="text-sm text-danger">{error}</p>}
      {result && (
        <ScoreReport
          r={result}
          onUseHook={
            onUseHook &&
            ((h) => {
              onUseHook(h);
              setResult(null);
            })
          }
        />
      )}
    </div>
  );
}
