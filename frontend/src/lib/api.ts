/**
 * Lớp API client. Mọi trang chỉ gọi qua đây — không fetch trực tiếp trong component.
 * Khi NEXT_PUBLIC_USE_SAMPLE_DATA !== "0" sẽ trả dữ liệu mẫu (mặc định, để dựng UI trước).
 */
import {
  sampleDashboard,
  sampleIdeas,
  sampleProducts,
  sampleSubIds,
  sampleVideos,
} from "./sample-data";
import type { DashboardData, Idea, Product, SubIdRow, Video } from "./types";

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";
const USE_SAMPLE = process.env.NEXT_PUBLIC_USE_SAMPLE_DATA !== "0";

async function get<T>(path: string, sample: T): Promise<T> {
  if (USE_SAMPLE) return sample;
  const res = await fetch(`${API_URL}${path}`, { cache: "no-store" });
  if (!res.ok) throw new Error(`API ${path} lỗi ${res.status}`);
  return (await res.json()) as T;
}

async function post<T>(path: string, body: unknown): Promise<T | null> {
  if (USE_SAMPLE) return null;
  const res = await fetch(`${API_URL}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`API ${path} lỗi ${res.status}`);
  return (await res.json()) as T;
}

export const api = {
  dashboard: () => get<DashboardData>("/api/dashboard", sampleDashboard),
  products: () => get<Product[]>("/api/products", sampleProducts),
  ideas: () => get<Idea[]>("/api/ideas", sampleIdeas),
  videos: () => get<Video[]>("/api/videos", sampleVideos),
  subIdReport: () => get<SubIdRow[]>("/api/reports/sub-ids", sampleSubIds),
  approveVideo: (id: number, note?: string) => post<Video>(`/api/videos/${id}/approve`, { note }),
  rejectVideo: (id: number, note?: string) => post<Video>(`/api/videos/${id}/reject`, { note }),
};
