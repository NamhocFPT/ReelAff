import { PenLine, RotateCcw, X } from "lucide-react";

import { Card } from "@/components/ui/Card";
import { TEMPLATE_LABEL } from "@/features/storyboard/labels";
import { formatDateTime } from "@/lib/format";
import type { Idea } from "@/lib/types";

const STATUS: Record<Idea["status"], { label: string; tone: string }> = {
  new: { label: "Mới", tone: "bg-primary/15 text-primary" },
  used: { label: "Đã dùng", tone: "bg-green/15 text-green" },
  skipped: { label: "Bỏ qua", tone: "bg-surface-2 text-muted" },
};

export function IdeaCard({
  idea,
  busy,
  onWrite,
  onStatus,
}: {
  idea: Idea;
  busy?: boolean;
  onWrite: (i: Idea) => void;
  onStatus: (i: Idea, s: Idea["status"]) => void;
}) {
  const st = STATUS[idea.status];
  return (
    <Card className={`lift ${idea.status === "skipped" ? "opacity-60" : ""}`}>
      <article aria-label={`Ý tưởng: ${idea.hook}`} className="space-y-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-full bg-violet/25 px-2.5 py-1 font-semibold">{idea.pillar || "Ý tưởng"}</span>
          <span className={`rounded-full px-2.5 py-1 ${st.tone}`}>{st.label}</span>
          {idea.source === "rules" && <span className="rounded-full bg-surface-2 px-2.5 py-1 text-muted">Mẫu có sẵn</span>}
          <span className="ml-auto text-muted">{formatDateTime(idea.created_at)}</span>
        </div>
        <h3 className="text-base font-semibold">“{idea.hook}”</h3>
        {idea.angle && <p className="text-sm text-muted">{idea.angle}</p>}
        {idea.why && (
          <p className="text-sm">
            <span className="font-medium">Vì sao có thể bán được: </span>
            {idea.why}
          </p>
        )}
        {idea.templates.length > 0 && (
          <ol aria-label="Chuỗi mẫu cảnh gợi ý" className="flex flex-wrap items-center gap-1 text-xs">
            {idea.templates.map((t, i) => (
              <li key={i} className="rounded-full bg-surface-2 px-2 py-0.5">
                {i + 1}. {TEMPLATE_LABEL[t] ?? t}
              </li>
            ))}
          </ol>
        )}
        {idea.slots.length > 0 && (
          <div className="text-sm">
            <p className="font-medium">Bạn cần tự kể (trải nghiệm thật):</p>
            <ul className="list-disc pl-5 text-muted">
              {idea.slots.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            disabled={busy}
            onClick={() => onWrite(idea)}
            className="inline-flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-accent hover:brightness-95 disabled:opacity-60"
          >
            <PenLine size={15} /> {busy ? "Đang viết..." : "Viết kịch bản"}
          </button>
          {idea.status === "skipped" ? (
            <button type="button" onClick={() => onStatus(idea, "new")} className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-4 py-2 text-sm hover:brightness-125">
              <RotateCcw size={15} /> Khôi phục
            </button>
          ) : (
            idea.status === "new" && (
              <button type="button" onClick={() => onStatus(idea, "skipped")} className="inline-flex items-center gap-1.5 rounded-full bg-surface-2 px-4 py-2 text-sm hover:brightness-125">
                <X size={15} /> Bỏ qua
              </button>
            )
          )}
        </div>
      </article>
    </Card>
  );
}
