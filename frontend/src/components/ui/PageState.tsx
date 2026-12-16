import { PlugZap } from "lucide-react";

import type { ApiError } from "@/lib/api";

import { CardSkeleton, EmptyState, Notice } from "./Feedback";

/** Hiển thị lỗi tải dữ liệu; lỗi "chưa kết nối" có nút dẫn tới Cài đặt. */
export function LoadError({ error, onRetry }: { error: ApiError; onRetry?: () => void }) {
  if (error.code?.endsWith("_not_connected")) {
    return (
      <EmptyState
        icon={PlugZap}
        title="Chưa kết nối"
        description={error.message}
        action={{ href: "/settings", label: "Mở Cài đặt" }}
      />
    );
  }
  return (
    <div className="space-y-3">
      <Notice kind="error">{error.message}</Notice>
      {onRetry && (
        <button type="button" onClick={onRetry} className="text-sm font-semibold text-primary hover:underline">
          Thử lại
        </button>
      )}
    </div>
  );
}

export function PageSkeleton({ cards = 2 }: { cards?: number }) {
  return (
    <div className="space-y-6">
      {Array.from({ length: cards }, (_, i) => (
        <CardSkeleton key={i} lines={4} />
      ))}
    </div>
  );
}
