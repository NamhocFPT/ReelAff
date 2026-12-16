// Dữ liệu dựng sẵn CHỈ dùng trong test (không import từ code chạy thật).
import { vi } from "vitest";

import type { CheckResult, DashboardData, Integration, Video } from "@/lib/types";

export const emptyDashboard: DashboardData = {
  greeting_name: "An",
  connections: { facebook: false, shopee: false },
  kpis: [
    { label: "Hoa hồng tạm tính (30 ngày)", value: 0, format: "vnd", hint: "0 đơn hợp lệ", tone: "mint", href: "/reports" },
    { label: "Hoa hồng đã đối soát", value: 0, format: "vnd", hint: "", tone: "yellow", href: "/reports" },
    { label: "Video chờ duyệt", value: 0, format: "number", hint: "", tone: "lilac", href: "/review" },
  ],
  monthly: ["T7/26", "T8/26", "T9/26", "T10/26", "T11/26", "T12/26"].map((month) => ({ month, commission: 0, orders: 0 })),
  weekly: ["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((day) => ({ day, reels: 0 })),
  posts: [],
  scheduled_days: [],
  order_status: [],
  stats: [{ label: "Sản phẩm đã lưu", value: 0 }],
  progress: [{ label: "Reels đăng hôm nay", value: 0, target: 2 }],
  pending_review: 0,
};

export const video = (id: number, status: Video["status"], title = `Video ${id}`): Video => ({
  id,
  product_id: 1,
  product_name: "Bình giữ nhiệt",
  title,
  caption: "",
  voice: "Hải Đăng",
  status,
  review_note: null,
  scheduled_at: null,
  published_at: null,
  created_at: "2026-12-16T08:00:00",
});

export const integration = (over: Partial<Integration> = {}): Integration => ({
  provider: "shopee",
  connected: false,
  source: null,
  public_id: null,
  secret_masked: null,
  display_name: null,
  last_check: null,
  ...over,
});

export const checkResult = (over: Partial<CheckResult> = {}): CheckResult => ({
  ok: true,
  status: "ok",
  message: "Kết nối Shopee Affiliate thành công",
  hint: null,
  code: null,
  raw_error: null,
  latency_ms: 210,
  details: [{ label: "Sản phẩm lấy thử", value: "Bình giữ nhiệt 500ml" }],
  checked_at: "2026-12-16T09:00:00Z",
  ...over,
});

export const failedCheck = (over: Partial<CheckResult> = {}): CheckResult =>
  checkResult({
    ok: false,
    status: "error",
    message: "Sai App ID hoặc Secret",
    hint: "Sao chép lại App ID và Secret ở affiliate.shopee.vn → Open API.",
    code: "invalid_credentials",
    raw_error: "Shopee báo lỗi: Invalid Signature",
    details: [],
    ...over,
  });

/** Giả lập fetch: mỗi lệnh gọi lấy phản hồi tiếp theo trong hàng đợi. */
export function mockFetch(...responses: { status?: number; body?: unknown }[]) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const fn = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => {
    const r = responses.length > 1 ? responses.shift()! : responses[0];
    const status = r?.status ?? 200;
    return new Response(status === 204 ? null : JSON.stringify(r?.body ?? null), {
      status,
      headers: { "Content-Type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}
