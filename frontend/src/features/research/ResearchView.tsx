"use client";

import { History, Microscope, Trash2 } from "lucide-react";
import { useState } from "react";

import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/Feedback";
import { LoadError, PageSkeleton } from "@/components/ui/PageState";
import { api } from "@/lib/api";
import type { ResearchHistoryItem } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { ChannelTab, CompareTab, KeywordTab, NicheTab, ScoreTab, TABS, VideosTab, VideoTab } from "./tabs";

type Tab = (typeof TABS)[number]["id"] | "history";
const KIND_LABEL: Record<string, string> = {
  videos: "Video nhiều view",
  niche: "Quét ngách",
  channel: "Kênh",
  compare: "So sánh",
  keyword: "Từ khoá",
  video: "Video",
  score: "Chấm điểm",
};

export function ResearchView({ initialTab = "videos" }: { initialTab?: Tab }) {
  const opts = useApi(api.researchOptions);
  const [tab, setTab] = useState<Tab>(initialTab);
  const reload = () => void opts.reload();

  if (opts.error && !opts.data) return <LoadError error={opts.error} onRetry={opts.reload} />;
  if (!opts.data) return <PageSkeleton cards={2} />;
  const o = opts.data;
  const pct = Math.min(100, Math.round((o.units_today / o.daily_quota) * 100));
  const needsYouTube = tab !== "score" && tab !== "history" && !o.connected;

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <div role="tablist" aria-label="Công cụ nghiên cứu" className="flex flex-wrap gap-1 rounded-3xl bg-surface-2 p-1">
          {[...TABS, { id: "history" as const, label: "Lịch sử", icon: History }].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => setTab(id)}
              className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-3.5 py-1.5 text-sm ${tab === id ? "bg-primary font-semibold text-on-accent" : "text-muted hover:text-text"}`}
            >
              <Icon size={15} aria-hidden /> {label}
            </button>
          ))}
        </div>
        <div className="space-y-1">
          <div className="flex flex-wrap justify-between gap-2 text-xs text-muted">
            <span>
              Hạn mức YouTube hôm nay: {o.units_today.toLocaleString("vi-VN")} / {o.daily_quota.toLocaleString("vi-VN")} đơn vị (đặt lại lúc 14–15h giờ VN)
            </span>
            <span>Giá ghi trên mỗi nút · kết quả giữ 6–12 giờ, xem lại không tốn thêm</span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-surface" role="meter" aria-label="Hạn mức YouTube đã dùng" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className={`h-full ${pct > 80 ? "bg-danger" : "bg-primary"}`} style={{ width: `${pct}%` }} />
          </div>
        </div>
      </div>

      {needsYouTube ? (
        <Card>
          <EmptyState
            icon={Microscope}
            title="Thêm khoá YouTube Data API để nghiên cứu"
            description="Miễn phí 10.000 đơn vị mỗi ngày. Google Cloud → bật “YouTube Data API v3” → Credentials → API key, rồi dán vào Cài đặt. Chấm kịch bản dùng được ngay với khoá AI."
            action={{ href: "/settings#youtube", label: "Mở Cài đặt → YouTube" }}
          />
        </Card>
      ) : tab === "videos" ? (
        <VideosTab o={o} onUsed={reload} />
      ) : tab === "niche" ? (
        <NicheTab o={o} onUsed={reload} />
      ) : tab === "channel" ? (
        <ChannelTab o={o} onUsed={reload} />
      ) : tab === "compare" ? (
        <CompareTab o={o} onUsed={reload} />
      ) : tab === "keyword" ? (
        <KeywordTab o={o} onUsed={reload} />
      ) : tab === "video" ? (
        <VideoTab o={o} onUsed={reload} />
      ) : tab === "score" ? (
        <ScoreTab o={o} />
      ) : (
        <HistoryList />
      )}

      <p className="text-xs text-muted">
        Chỉ dùng YouTube Data API chính thức (dữ liệu công khai), không tải video. TikTok, Douyin, Bilibili chưa có API công khai cho việc này: dán lời thoại hoặc tải file của bạn ở Video mẫu.
      </p>
    </div>
  );
}

function HistoryList() {
  const list = useApi(() => api.researchHistory());
  const [open, setOpen] = useState<ResearchHistoryItem | null>(null);
  if (list.error && !list.data) return <LoadError error={list.error} onRetry={list.reload} />;
  if (!list.data) return <PageSkeleton cards={1} />;
  if (!list.data.length)
    return (
      <Card>
        <EmptyState icon={History} title="Chưa có lần nghiên cứu nào" description="Mỗi lần quét ngách, phân tích kênh, từ khoá, video hay chấm kịch bản đều được lưu ở đây để xem lại." />
      </Card>
    );
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <ul aria-label="Lịch sử nghiên cứu" className="space-y-2">
        {list.data.map((it) => (
          <li key={it.id} className={`flex min-w-0 items-center gap-2 rounded-2xl border bg-surface p-3 ${open?.id === it.id ? "border-primary" : "border-border"}`}>
            <button type="button" className="min-w-0 flex-1 text-left" onClick={async () => setOpen(await api.researchItem(it.id))}>
              <span className="block truncate text-sm font-semibold">{it.title}</span>
              <span className="block truncate text-xs text-muted">
                {KIND_LABEL[it.kind] ?? it.kind} · {it.summary} · {new Date(it.created_at).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" })}
              </span>
            </button>
            <button
              type="button"
              aria-label={`Xoá ${it.title}`}
              className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-surface-2 hover:text-danger"
              onClick={async () => {
                await api.deleteResearchItem(it.id);
                if (open?.id === it.id) setOpen(null);
                void list.reload();
              }}
            >
              <Trash2 size={15} aria-hidden />
            </button>
          </li>
        ))}
      </ul>
      <Card>
        {open ? (
          <div className="min-w-0">
            <p className="mb-2 text-sm font-semibold">{open.title}</p>
            <pre className="max-h-[60vh] overflow-auto whitespace-pre-wrap break-words rounded-xl bg-surface-2/50 p-3 text-xs">{JSON.stringify(open.data, null, 2)}</pre>
          </div>
        ) : (
          <p className="text-sm text-muted">Chọn một mục để xem lại dữ liệu đã lưu.</p>
        )}
      </Card>
    </div>
  );
}
