"use client";

import dynamic from "next/dynamic";

import { Skeleton } from "@/components/ui/Feedback";

// Recharts khá nặng → tách bundle, chỉ tải khi trang cần, hiện khung chờ trong lúc tải.
const chartSkeleton = (h: string) =>
  function ChartLoading() {
    return <Skeleton className={`${h} w-full`} />;
  };

export const SalesLineChart = dynamic(() => import("./Charts").then((m) => m.SalesLineChart), {
  ssr: false,
  loading: chartSkeleton("h-64"),
});
export const WeeklyBarChart = dynamic(() => import("./Charts").then((m) => m.WeeklyBarChart), {
  ssr: false,
  loading: chartSkeleton("h-56"),
});
export const StatusPie = dynamic(() => import("./Charts").then((m) => m.StatusPie), {
  ssr: false,
  loading: chartSkeleton("h-48"),
});
export const CommissionChart = dynamic(() => import("./Charts").then((m) => m.CommissionChart), {
  ssr: false,
  loading: chartSkeleton("h-64"),
});
export const OutputChart = dynamic(() => import("./Charts").then((m) => m.OutputChart), {
  ssr: false,
  loading: chartSkeleton("h-64"),
});
