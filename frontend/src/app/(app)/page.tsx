"use client";

import { Skeleton } from "@/components/ui/Feedback";
import { LoadError } from "@/components/ui/PageState";
import { DashboardView } from "@/features/dashboard/DashboardView";
import { api } from "@/lib/api";
import { useApi } from "@/lib/useApi";

export default function DashboardPage() {
  const { data, error, loading, reload } = useApi(api.dashboard);
  if (error) return <LoadError error={error} onRetry={reload} />;
  if (loading || !data)
    return (
      <div className="space-y-6" role="status" aria-label="Đang tải tổng quan">
        <Skeleton className="h-9 w-72" />
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-44 rounded-[24px]" />
          ))}
        </div>
        <Skeleton className="h-80 rounded-[24px]" />
      </div>
    );
  return <DashboardView data={data} />;
}
