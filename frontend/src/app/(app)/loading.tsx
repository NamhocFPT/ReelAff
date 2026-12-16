import { CardSkeleton, Skeleton } from "@/components/ui/Feedback";

/** Khung chờ khi chuyển trang (Next hiển thị trong lúc tải mã của trang). */
export default function Loading() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-64" />
      <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <Skeleton key={i} className="h-40 rounded-[24px]" />
        ))}
      </div>
      <CardSkeleton lines={6} />
    </div>
  );
}
