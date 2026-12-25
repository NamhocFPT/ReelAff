"use client";

import { ArrowRight, Clapperboard, Layers, PlayCircle, Wand2 } from "lucide-react";
import Link from "next/link";

import { StatusBadge } from "@/components/ui/StatusBadge";
import { api } from "@/lib/api";
import type { Video, VideoStatus } from "@/lib/types";
import { useApi } from "@/lib/useApi";

/** Video còn dở: đang sửa, lỗi, bị trả lại hoặc đang dựng. */
const UNFINISHED: VideoStatus[] = ["draft", "failed", "rejected", "rendering"];

export function unfinished(videos: Video[]): Video[] {
  return videos
    .filter((v) => !v.archived && UNFINISHED.includes(v.status))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
}

const card =
  "lift group flex flex-col gap-3 rounded-[24px] border border-border bg-surface shadow-[var(--shadow-card)] p-5 transition hover:border-primary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/70";

/** Ba việc chính ở trang chủ: tạo 1 video, tạo hàng loạt, làm tiếp video dở. */
export function QuickStart() {
  const { data } = useApi(api.videos);
  const todo = data ? unfinished(data) : [];
  const review = data ? data.filter((v) => !v.archived && v.status === "pending_review").length : 0;

  return (
    <section aria-label="Bắt đầu nhanh" className="grid grid-cols-1 gap-4 md:grid-cols-3">
      <Link href="/create" className={card}>
        <span className="flex size-11 items-center justify-center rounded-2xl bg-primary/15 text-primary">
          <Wand2 size={22} />
        </span>
        <span className="text-lg font-semibold">Tạo 1 video</span>
        <span className="text-sm text-muted">Chọn sản phẩm có ảnh thật hoặc gõ chủ đề — app làm từ ý tưởng đến video, dừng ở Chờ duyệt.</span>
        <span className="mt-auto inline-flex items-center gap-1 text-sm font-medium text-primary">
          Bắt đầu <ArrowRight size={14} className="transition group-hover:translate-x-1" /> <kbd className="ml-auto hidden rounded bg-surface-2 px-1.5 text-[11px] text-muted md:inline">N</kbd>
        </span>
      </Link>
      <Link href="/create?source=product&mode=auto&count=batch&step=2" className={card}>
        <span className="flex size-11 items-center justify-center rounded-2xl bg-violet/15 text-violet">
          <Layers size={22} />
        </span>
        <span className="text-lg font-semibold">Tạo hàng loạt</span>
        <span className="text-sm text-muted">Chọn nhiều sản phẩm / chủ đề, máy tạo lần lượt từng video. Duyệt và xếp lịch cả lô một lần.</span>
        <span className="mt-auto inline-flex items-center gap-1 text-sm font-medium text-primary">
          Mở hàng loạt <ArrowRight size={14} className="transition group-hover:translate-x-1" /> <kbd className="ml-auto hidden rounded bg-surface-2 px-1.5 text-[11px] text-muted md:inline">B</kbd>
        </span>
      </Link>
      <div className="flex flex-col gap-3 rounded-[24px] border border-border bg-surface shadow-[var(--shadow-card)] p-5">
        <span className="flex size-11 items-center justify-center rounded-2xl bg-mint/15 text-mint">
          <PlayCircle size={22} />
        </span>
        <span className="text-lg font-semibold">Tiếp tục video dở</span>
        {data === undefined ? (
          <span className="text-sm text-muted">Đang tải…</span>
        ) : todo.length === 0 ? (
          <span className="text-sm text-muted">
            Không có video nào đang dở.{" "}
            <Link href="/videos" className="text-primary hover:underline">
              Mở Kho video
            </Link>
          </span>
        ) : (
          <ul className="space-y-2">
            {todo.slice(0, 3).map((v) => (
              <li key={v.id} className="flex items-center gap-2">
                <Link href={v.status === "rendering" ? `/videos/${v.id}` : `/videos/${v.id}/edit`} className="min-w-0 flex-1 truncate text-sm font-medium hover:text-primary hover:underline">
                  {v.title}
                </Link>
                <StatusBadge status={v.status} />
              </li>
            ))}
            {todo.length > 3 && (
              <li>
                <Link href="/videos" className="text-xs text-muted hover:underline">
                  + {todo.length - 3} video khác trong Kho video
                </Link>
              </li>
            )}
          </ul>
        )}
        {review > 0 && (
          <Link href="/queue" className="mt-auto inline-flex items-center gap-1 text-sm font-medium text-primary">
            <Clapperboard size={14} /> {review} video chờ bạn duyệt <ArrowRight size={14} />
          </Link>
        )}
      </div>
    </section>
  );
}
