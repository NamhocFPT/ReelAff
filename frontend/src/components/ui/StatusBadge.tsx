import type { VideoStatus } from "@/lib/types";

const LABEL: Record<VideoStatus, [string, string]> = {
  draft: ["Nháp", "bg-background text-muted"],
  rendering: ["Đang dựng", "bg-tint-purple text-primary"],
  pending_review: ["Chờ duyệt", "bg-tint-orange text-warning"],
  approved: ["Đã duyệt", "bg-tint-green text-success"],
  rejected: ["Từ chối", "bg-tint-pink text-danger"],
  scheduled: ["Đã lên lịch", "bg-primary-soft text-primary"],
  published: ["Đã đăng", "bg-tint-green text-success"],
  failed: ["Lỗi", "bg-tint-pink text-danger"],
};

export function StatusBadge({ status }: { status: VideoStatus }) {
  const [label, cls] = LABEL[status];
  return <span className={`rounded-full px-3 py-1 text-xs font-medium ${cls}`}>{label}</span>;
}
