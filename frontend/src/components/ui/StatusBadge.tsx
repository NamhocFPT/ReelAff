import type { VideoStatus } from "@/lib/types";

// Theo Figma: trạng thái là chữ màu có chấm tròn (Shipped=amber, Delivered=green, Paid=violet).
const LABEL: Record<VideoStatus, [string, string]> = {
  draft: ["Nháp", "text-muted"],
  rendering: ["Đang dựng", "text-violet"],
  pending_review: ["Chờ duyệt", "text-amber"],
  approved: ["Đã duyệt", "text-mint"],
  rejected: ["Từ chối", "text-danger"],
  scheduled: ["Đã lên lịch", "text-violet"],
  published: ["Đã đăng", "text-green"],
  failed: ["Lỗi", "text-danger"],
};

export function StatusBadge({ status }: { status: VideoStatus }) {
  const [label, cls] = LABEL[status];
  return (
    <span className={`inline-flex items-center gap-2 text-sm font-medium ${cls}`}>
      <span className="size-2 rounded-full bg-current" aria-hidden />
      {label}
    </span>
  );
}
