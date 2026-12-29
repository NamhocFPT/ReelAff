"use client";

import { CheckCircle2, ListChecks, ShieldAlert } from "lucide-react";
import { useState } from "react";

import { Button } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import type { AutoRun, RuleProblem, RulesVerdict } from "@/lib/types";

const fieldCls =
  "w-full rounded-2xl bg-surface-2 px-4 py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-primary";

function where(p: RuleProblem) {
  return p.index === null || p.index === undefined ? "" : ` · cảnh ${p.index + 1}`;
}

/** Danh sách lỗi (chặn) và lưu ý (không chặn) của quy chế kịch bản. */
export function RulesList({ verdict, compact = false }: { verdict: RulesVerdict; compact?: boolean }) {
  const Icon = verdict.ok ? CheckCircle2 : ShieldAlert;
  return (
    <div className={`space-y-2 rounded-2xl p-3 text-sm ${verdict.ok ? "bg-green/10" : "bg-amber/10"}`}>
      <p className="flex items-center gap-2 font-semibold">
        <Icon size={16} className={verdict.ok ? "text-green" : "text-amber"} aria-hidden />
        {verdict.ok ? "Đạt quy chế kịch bản" : "Chưa đạt quy chế kịch bản"}
      </p>
      {verdict.problems.length > 0 && (
        <ul className="space-y-1.5" aria-label="Chỗ chưa đạt">
          {verdict.problems.map((p, i) => (
            <li key={i} className="min-w-0 break-words">
              <b>
                {p.part_label}
                {where(p)}:
              </b>{" "}
              {p.reason}
              {p.line && !compact && <span className="block text-xs text-muted">“{p.line}”</span>}
            </li>
          ))}
        </ul>
      )}
      {verdict.warnings.length > 0 && (
        <details className="text-xs text-muted">
          <summary className="cursor-pointer">Lưu ý thêm ({verdict.warnings.length}, không chặn)</summary>
          <ul className="mt-1 space-y-1">
            {verdict.warnings.map((p, i) => (
              <li key={i} className="break-words">
                {p.part_label}
                {where(p)}: {p.reason}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

/** Lần chạy tự động dừng ở "Cần sửa": sửa lời (kiểm lại bằng code, không gọi AI) hoặc "Vẫn dùng". */
export function NeedsFix({ run, onChange }: { run: AutoRun; onChange: (r: AutoRun) => void }) {
  const toast = useToast();
  const [text, setText] = useState(run.script ?? "");
  const [busy, setBusy] = useState(false);
  async function act(fn: () => Promise<AutoRun>, ok: string) {
    setBusy(true);
    try {
      const r = await fn();
      onChange(r);
      toast(r.status === "needs_fix" ? { kind: "error", title: "Vẫn chưa đạt quy chế" } : { kind: "success", title: ok });
    } catch (e) {
      toast({ kind: "error", title: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  const lines = text.split("\n").map((x) => x.trim()).filter(Boolean);
  return (
    <section aria-label="Cần sửa kịch bản" className="space-y-3 rounded-2xl border border-amber/40 p-3">
      <p className="text-sm">
        <b>Cần sửa:</b> kịch bản chưa đạt quy chế sau 1 lần tự sửa, nên chưa chia cảnh và chưa dựng. Sửa các câu bên dưới
        (mỗi dòng một cảnh) rồi kiểm tra lại — kiểm bằng code, không tốn lượt AI.
      </p>
      {run.rules && <RulesList verdict={run.rules} />}
      <label className="block space-y-1">
        <span className="text-xs font-semibold text-muted">Lời đọc (mỗi dòng một cảnh)</span>
        <textarea className={`${fieldCls} min-h-40`} value={text} onChange={(e) => setText(e.target.value)} />
      </label>
      <div className="flex flex-wrap gap-2">
        <Button variant="primary" disabled={busy || lines.length < 2} onClick={() => act(() => api.fixScript(run.id, lines), "Đạt quy chế, đang chạy tiếp")}>
          <ListChecks size={15} aria-hidden /> Kiểm tra lại và chạy tiếp
        </Button>
        <Button disabled={busy} onClick={() => act(() => api.acceptScript(run.id), "Dùng kịch bản này, đang chạy tiếp")}>
          Vẫn dùng
        </Button>
      </div>
    </section>
  );
}

/** Nút "Kiểm tra quy chế" cho bản nháp: miễn phí, không đổi gì. */
export function ScriptCheckButton({ videoId }: { videoId: number }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [verdict, setVerdict] = useState<RulesVerdict | null>(null);
  async function run() {
    setBusy(true);
    try {
      setVerdict(await api.scriptCheck(videoId));
    } catch (e) {
      toast({ kind: "error", title: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="space-y-2">
      <Button disabled={busy} onClick={run} title="Kiểm câu mở đầu, câu trả lời, câu kết, câu bị cấm (miễn phí, không đổi kịch bản)">
        <ListChecks size={15} aria-hidden /> Kiểm tra quy chế
      </Button>
      {verdict && <RulesList verdict={verdict} />}
    </div>
  );
}
