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
  tone: "mint" | "yellow" | "lilac";
  href: string;
}

export interface MonthlyPoint {
  month: string;
  revenue: number; // doanh số (VND) qua link aff
  views: number; // lượt xem Reels
}

export interface WeeklyPoint {
  day: string;
  reels: number;
}

export interface PostRow {
  id: string;
  product: string;
  date: string;
  commission: number;
  status: VideoStatus;
}

export interface ChannelShare {
  name: string;
  value: number;
}

export interface StatItem {
  label: string;
  value: string;
}

export interface ProgressItem {
  label: string;
  value: number;
  target: number;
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
  greetingName: string;
  kpis: Kpi[];
  monthly: MonthlyPoint[];
  weekly: WeeklyPoint[];
  posts: PostRow[];
  /** Ngày có lịch đăng trong tháng đang xem (YYYY-MM-DD). */
  scheduledDays: string[];
  channels: ChannelShare[];
  stats: StatItem[];
  progress: ProgressItem[];
  daily: DailyPoint[];
  topSubIds: SubIdRow[];
  pendingReview: number;
}
