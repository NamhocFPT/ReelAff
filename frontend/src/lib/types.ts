export type VideoStatus =
  | "draft"
  | "rendering"
  | "pending_review"
  | "approved"
  | "rejected"
  | "scheduled"
  | "published"
  | "failed";

export interface Product {
  id: number;
  name: string;
  price: number;
  commissionRate: number;
  imageUrl: string;
  subId: string;
  sold30d: number;
}

export interface Idea {
  id: number;
  productId: number;
  productName: string;
  hook: string;
  angle: string;
  createdAt: string;
}

export interface Video {
  id: number;
  productName: string;
  title: string;
  voice: string;
  durationSec: number;
  status: VideoStatus;
  scheduledAt?: string;
  publishedAt?: string;
  views?: number;
}

export interface Kpi {
  label: string;
  value: string;
  delta: string;
  tone: "pink" | "orange" | "green" | "purple";
}

export interface DailyPoint {
  day: string;
  clicks: number;
  orders: number;
  commission: number;
}

export interface SubIdRow {
  subId: string;
  videoTitle: string;
  clicks: number;
  orders: number;
  commission: number;
}

export interface DashboardData {
  kpis: Kpi[];
  daily: DailyPoint[];
  topSubIds: SubIdRow[];
  pendingReview: number;
}
