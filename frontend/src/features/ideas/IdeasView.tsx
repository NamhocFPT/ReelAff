"use client";

import { Lightbulb, Sparkles } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";

import { Card } from "@/components/ui/Card";
import { EmptyState, Notice } from "@/components/ui/Feedback";
import { LoadError, PageSkeleton } from "@/components/ui/PageState";
import { api } from "@/lib/api";
import { useBgTask } from "@/lib/useBgTask";
import type { ContentSource, Idea, IdeasResult, IdeaStatus, ScriptsResult } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { AiSourceBanner } from "./AiSourceBanner";
import { IdeaCard } from "./IdeaCard";
import { ScriptComposer } from "./ScriptComposer";

const field = "rounded-xl bg-surface-2 px-3 py-2 text-sm outline-none focus:ring-1 focus:ring-primary/60";
const FILTERS: { id: IdeaStatus | "all"; label: string }[] = [
  { id: "all", label: "Tất cả" },
  { id: "new", label: "Mới" },
  { id: "used", label: "Đã dùng" },
  { id: "skipped", label: "Bỏ qua" },
];

export function IdeasView() {
  const params = useSearchParams();
  const products = useApi(api.products);
  const channel = useApi(api.channel);
  const [selected, setSelected] = useState<number | undefined>(Number(params.get("product")) || undefined);
  const [ideas, setIdeas] = useState<Idea[] | null>(null);
  const [filter, setFilter] = useState<IdeaStatus | "all">("all");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [last, setLast] = useState<{ source: ContentSource; error: string | null } | null>(null);
  const [writing, setWriting] = useState<number | null>(null);
  const [composer, setComposer] = useState<{ idea: Idea; result: ScriptsResult } | null>(null);

  const list = products.data ?? [];
  const product = list.find((p) => p.id === selected) ?? list[0];

  const productId = product?.id;
  // Chạy nền: rời trang lúc Vẹt đang nghĩ, quay lại vẫn nhận ý tưởng (không bị trùng).
  const ideasBg = useBgTask<IdeasResult>(`ideas:${productId ?? ""}`, (out) => {
    setLast({ source: out.source, error: out.ai_error });
    setIdeas((xs) => [...out.ideas, ...(xs ?? []).filter((x) => !out.ideas.some((n) => n.id === x.id))]);
  }, setError);
  const thinking = busy || ideasBg.running;
  useEffect(() => {
    if (productId === undefined) return;
    let alive = true;
    api.ideas({ product_id: productId }).then(
      (xs) => alive && setIdeas(xs),
      (e) => {
        if (!alive) return;
        setError((e as Error).message);
        setIdeas([]);
      },
    );
    return () => {
      alive = false;
    };
  }, [productId]);

  async function generate() {
    if (!product) return;
    setBusy(true);
    setError(null);
    setComposer(null);
    try {
      const out = await ideasBg.run(() => api.generateIdeas(product.id));
      setLast({ source: out.source, error: out.ai_error });
      setIdeas((xs) => [...out.ideas, ...(xs ?? []).filter((x) => !out.ideas.some((n) => n.id === x.id))]);
      setFilter("all");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function write(idea: Idea) {
    setWriting(idea.id);
    setError(null);
    try {
      setComposer({ idea, result: await api.ideaScripts(idea.id) });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setWriting(null);
    }
  }

  async function setStatus(idea: Idea, status: IdeaStatus) {
    try {
      const next = await api.setIdeaStatus(idea.id, status);
      setIdeas((xs) => (xs ?? []).map((x) => (x.id === next.id ? next : x)));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (products.error) return <LoadError error={products.error} onRetry={products.reload} />;
  if (products.loading || !products.data) return <PageSkeleton />;
  if (!product)
    return (
      <Card>
        <EmptyState
          icon={Lightbulb}
          title="Chưa có sản phẩm nào"
          description="Lưu một sản phẩm (hoặc thêm sản phẩm thủ công) rồi để Vẹt lên ý tưởng."
          action={{ href: "/products", label: "Đến trang Sản phẩm" }}
        />
      </Card>
    );

  const shown = (ideas ?? []).filter((i) => filter === "all" || i.status === filter);
  const pageName = channel.data?.page_name ?? "Vẹt Biết Hết";

  return (
    <div className="space-y-6">
      <Card title={`Vẹt lên ý tưởng cho “${pageName}”`} subtitle="Chọn sản phẩm, Vẹt đề xuất 3–5 ý tưởng theo các chủ đề của kênh.">
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex min-w-64 flex-1 flex-col gap-1 text-sm">
            <span className="font-medium">Sản phẩm</span>
            <select
              aria-label="Sản phẩm"
              className={field}
              value={product.id}
              onChange={(e) => {
                setSelected(Number(e.target.value));
                setIdeas(null);
                setComposer(null);
                setLast(null);
              }}
            >
              {list.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="button"
            onClick={() => void generate()}
            disabled={thinking}
            className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-sm font-semibold text-on-accent hover:brightness-95 disabled:opacity-60"
          >
            <Sparkles size={16} /> {thinking ? "Vẹt đang nghĩ..." : "Vẹt lên ý tưởng"}
          </button>
        </div>
        {channel.data && (
          <p className="mt-3 text-xs text-muted">Chủ đề của kênh: {channel.data.pillars.join(" · ")} — mỗi chủ đề không lặp lại cho cùng sản phẩm trong 14 ngày.</p>
        )}
        {last && (
          <div className="mt-4">
            <AiSourceBanner source={last.source} error={last.error} />
          </div>
        )}
        {error && (
          <div className="mt-4">
            <Notice kind="error">{error}</Notice>
          </div>
        )}
      </Card>

      {composer && (
        <Card title={`Kịch bản: “${composer.idea.hook}”`} subtitle={`${composer.idea.pillar} · ${product.name}`}>
          <ScriptComposer key={composer.idea.id} productId={product.id} ideaId={composer.idea.id} result={composer.result} />
        </Card>
      )}

      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Lọc ý tưởng">
        {FILTERS.map((f) => (
          <button
            key={f.id}
            role="tab"
            aria-selected={filter === f.id}
            onClick={() => setFilter(f.id)}
            className={`rounded-full px-4 py-1.5 text-sm ${filter === f.id ? "bg-primary text-on-accent" : "bg-surface-2 hover:brightness-125"}`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {ideas === null ? (
        <PageSkeleton cards={2} />
      ) : shown.length === 0 ? (
        <Card>
          <EmptyState
            icon={Lightbulb}
            title={ideas.length ? "Không có ý tưởng ở mục này" : "Chưa có ý tưởng cho sản phẩm này"}
            description="Bấm “Vẹt lên ý tưởng” để nhận đề xuất theo hồ sơ kênh."
          />
        </Card>
      ) : (
        <div className="stagger grid grid-cols-1 gap-6 xl:grid-cols-2">
          {shown.map((i, idx) => (
            <div key={i.id} style={{ "--i": idx } as React.CSSProperties}>
              <IdeaCard idea={i} busy={writing === i.id} onWrite={(x) => void write(x)} onStatus={(x, s) => void setStatus(x, s)} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
