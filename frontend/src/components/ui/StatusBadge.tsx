import type { VideoStatus } from "@/lib/types";

// Viên màu nhạt + chữ đậm cùng màu (dễ quét nhanh trong bảng).
const LABEL: Record<VideoStatus, [string, string]> = {
  draft: ["Nháp", "bg-surface-2 text-muted"],
  rendering: ["Đang dựng", "bg-violet/15 text-violet"],
  pending_review: ["Chờ duyệt", "bg-amber/15 text-amber"],
  approved: ["Đã duyệt", "bg-mint/15 text-mint"],
  rejected: ["Từ chối", "bg-danger/15 text-danger"],
  scheduled: ["Đã lên lịch", "bg-primary/15 text-primary"],
  published: ["Đã đăng", "bg-green/15 text-green"],
  failed: ["Lỗi", "bg-danger/15 text-danger"],
};

export function statusLabel(status: VideoStatus): string {
  return LABEL[status][0];
}

export function StatusBadge({ status }: { status: VideoStatus }) {
  const [label, cls] = LABEL[status];
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}>
      <span className="size-1.5 rounded-full bg-current" aria-hidden />
      {label}
    </span>
  );
}
