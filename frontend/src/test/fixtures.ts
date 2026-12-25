// Dữ liệu dựng sẵn CHỈ dùng trong test (không import từ code chạy thật).
import { vi } from "vitest";

import type { CheckResult, DashboardData, Integration, Video } from "@/lib/types";

export const emptyDashboard: DashboardData = {
  greeting_name: "An",
  connections: { facebook: false, shopee: false },
  kpis: [
    { label: "Hoa hồng tạm tính (30 ngày)", value: 0, format: "vnd", hint: "0 đơn hợp lệ", tone: "mint", href: "/reports" },
    { label: "Hoa hồng đã đối soát", value: 0, format: "vnd", hint: "", tone: "yellow", href: "/reports" },
    { label: "Video chờ duyệt", value: 0, format: "number", hint: "", tone: "lilac", href: "/queue#review" },
    { label: "Video đã tạo (30 ngày)", value: 0, format: "number", hint: "", tone: "sky", href: "/videos", trend: null },
  ],
  monthly: ["T7/26", "T8/26", "T9/26", "T10/26", "T11/26", "T12/26"].map((month) => ({ month, commission: 0, orders: 0 })),
  weekly: ["T2", "T3", "T4", "T5", "T6", "T7", "CN"].map((day) => ({ day, reels: 0 })),
  posts: [],
  scheduled_days: [],
  order_status: [],
  stats: [{ label: "Sản phẩm đã lưu", value: 0 }],
  progress: [{ label: "Reels đăng hôm nay", value: 0, target: 2 }],
  pending_review: 0,
  output: Array.from({ length: 14 }, (_, i) => ({ day: `${String(i + 10).padStart(2, "0")}/12`, created: 0, published: 0 })),
  upcoming: [],
  top_products: [],
  video_status: { draft: 0, rendering: 0, pending_review: 0, approved: 0, rejected: 0, scheduled: 0, published: 0, failed: 0 },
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

export const scene = (id: number, over: Partial<import("@/lib/types").Scene> = {}): import("@/lib/types").Scene => ({
  id,
  position: id - 1,
  role: "product",
  narration: `Lời đọc cảnh ${id}, có dấu phẩy.`,
  caption: `Chữ ${id}`,
  visual: "Ảnh sản phẩm",
  asset: "product",
  icon: null,
  image: null,
  duration: 4,
  effective_duration: 4,
  approved: false,
  status: "draft",
  error: null,
  attempts: 0,
  audio_url: null,
  audio_duration: null,
  timing_source: null,
  preview_url: null,
  elapsed_seconds: null,
  updated_at: "2026-12-22T09:00:00Z",
  template: "san_pham",
  pose: "point_left",
  pose_is_default: true,
  bullets: [],
  speaker: "mascot",
  background: null,
  stickers: [],
  ...over,
});

export const storyboard = (
  scenes: import("@/lib/types").Scene[],
  over: Partial<import("@/lib/types").Storyboard["summary"]> = {},
  video: Partial<import("@/lib/types").Storyboard["video"]> = {},
): import("@/lib/types").Storyboard => {
  const busy = scenes.filter((s) => ["queued", "generating_voice", "generating_subtitles", "rendering"].includes(s.status)).length;
  return {
    video: {
      id: 7,
      title: "Review Bình giữ nhiệt",
      kind: "product",
      affiliate: true,
      topic: "",
      setting: "studio",
      use_friend: false,
      friend_voice: null,
      friend_name: "Mây",
      product_id: 1,
      product_name: "Bình giữ nhiệt",
      product_image: null,
      product_images: [],
      voice: "Thùy Dung",
      aspect: "9:16",
      template: "ReviewNhanh",
      status: "draft",
      script_text: "",
      split_source: "rules",
      render_url: null,
      download_url: null,
      render_error: null,
      ...video,
    },
    scenes,
    summary: {
      total_duration: scenes.reduce((t, s) => t + s.effective_duration, 0),
      scene_count: scenes.length,
      done: scenes.filter((s) => s.status === "done").length,
      failed: scenes.filter((s) => s.status === "failed").length,
      busy,
      approved: scenes.filter((s) => s.approved).length,
      status_counts: {} as never,
      warnings: [],
      ideal_range: [15, 20],
      ...over,
    },
    voices: ["Thùy Dung", "Hải Đăng"],
    settings: [
      { id: "studio", label: "Studio màu thương hiệu" },
      { id: "living_room", label: "Phòng khách" },
    ],
    templates:
      video.affiliate === false
        ? ["hook", "van_de", "so_sanh", "diem_noi_bat", "talk", "dialogue", "list_tips", "fact_card", "qanda", "story"]
        : ["hook", "van_de", "san_pham", "so_sanh", "diem_noi_bat", "cta", "talk", "dialogue", "list_tips", "fact_card", "qanda", "story"],
  };
};

export const product = (id: number, over: Partial<import("@/lib/types").Product> = {}): import("@/lib/types").Product => ({
  id,
  shopee_item_id: `manual-${id}`,
  name: `Sản phẩm ${id}`,
  price: 129000,
  commission_rate: 0,
  commission: 0,
  sales: 0,
  rating: 0,
  shop_name: "",
  image_url: null,
  product_link: null,
  offer_link: null,
  aff_link: null,
  sub_id: null,
  source: "manual",
  description: "",
  images: [],
  created_at: "2026-12-22T09:00:00Z",
  ...over,
});

/** fetch giả theo đường dẫn: { "POST /api/ideas/1/scripts": body | (init) => body }. Khớp tiền tố dài nhất. */
export function routeFetch(routes: Record<string, unknown | ((init?: RequestInit) => unknown)>) {
  const resolve = (method: string, url: string, init?: RequestInit): { status: number; body: unknown } | null => {
    const key = Object.keys(routes)
      .filter((k) => {
        const [m, p] = k.split(" ");
        return m === method && url.startsWith(p);
      })
      .sort((a, b) => b.length - a.length)[0];
    if (!key) return null;
    const r = routes[key];
    const raw = typeof r === "function" ? (r as (i?: RequestInit) => unknown)(init) : r;
    const wrapped = raw && typeof raw === "object" && "__status" in raw ? (raw as unknown as { __status: number; body: unknown }) : null;
    return { status: wrapped ? wrapped.__status : 200, body: wrapped ? wrapped.body : raw };
  };
  // Giả lập tác vụ nền: POST /api/tasks chạy ngay route thật bên trong và trả về tác vụ đã xong.
  const done = new Map<number, unknown>();
  let seq = 0;
  const json = (status: number, body: unknown) =>
    new Response(status === 204 ? null : JSON.stringify(body ?? null), { status, headers: { "Content-Type": "application/json" } });
  const fn: ReturnType<typeof vi.fn<(input: RequestInfo | URL, init?: RequestInit) => Promise<Response>>> = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const method = (init?.method ?? "GET").toUpperCase();
    const url = String(input);
    const direct = resolve(method, url, init);
    if (direct) return json(direct.status, direct.body);
    if (method === "POST" && url === "/api/tasks") {
      const t = JSON.parse(String(init?.body ?? "{}")) as { method: string; path: string; body: unknown; key: string; label: string; link: string };
      // Gọi lại chính fetch giả để test vẫn thấy yêu cầu thật (đường dẫn + body) trong mock.calls.
      const innerRes = await fn(t.path, { method: t.method, body: JSON.stringify(t.body ?? {}) });
      const inner = innerRes.status === 404 && !resolve(t.method, t.path) ? null : { status: innerRes.status, body: await innerRes.json().catch(() => null) };
      const id = ++seq;
      const base = { id, key: t.key, label: t.label, link: t.link, created_at: "2026-12-25T00:00:00Z", finished_at: "2026-12-25T00:00:01Z" };
      const ok = inner && inner.status < 400;
      const detail = inner && !ok && inner.body && typeof inner.body === "object" ? (inner.body as { detail?: unknown }).detail : null;
      const task = ok
        ? { ...base, status: "done", result: inner!.body, error: null, error_status: null }
        : { ...base, status: "failed", result: null, error: typeof detail === "string" ? detail : `Không có route giả: ${t.method} ${t.path}`, error_status: inner?.status ?? 404 };
      done.set(id, task);
      return json(202, task);
    }
    const m = /^\/api\/tasks\/(\d+)$/.exec(url);
    if (method === "GET" && m && done.has(Number(m[1]))) return json(200, done.get(Number(m[1])));
    if (method === "GET" && url === "/api/tasks") return json(200, []);
    return json(404, { detail: `Không có route giả: ${method} ${url}` });
  });
  vi.stubGlobal("fetch", fn);
  return fn;
}

export const idea = (id: number, over: Partial<import("@/lib/types").Idea> = {}): import("@/lib/types").Idea => ({
  id,
  product_id: 1,
  product_name: "Bình giữ nhiệt 500ml",
  topic: "",
  kind: "product",
  pillar: "Vẹt soi giá",
  hook: `Hook ${id}: 159.000đ có đáng không?`,
  angle: "Soi xem nhận được gì với giá này",
  why: "Người xem tò mò về giá",
  templates: ["hook", "san_pham", "cta"],
  slots: ["Bạn dùng nó vào việc gì?"],
  lines: [],
  caption: "",
  status: "new",
  source: "rules",
  created_at: "2026-12-23T03:00:00Z",
  ...over,
});

const AUTO_STAGES: [string, string, import("@/lib/types").AutoRun["stages"][number]["who"]][] = [
  ["ideas", "Lên ý tưởng", "ai"],
  ["pick", "Chọn ý tưởng hay nhất", "ai"],
  ["script", "Viết kịch bản", "ai"],
  ["render", "Dựng video", "auto"],
  ["review", "Chờ bạn duyệt", "you"],
];

export const autoRun = (id: number, over: Partial<import("@/lib/types").AutoRun> = {}): import("@/lib/types").AutoRun => ({
  id,
  status: "done",
  stage: "review",
  error: null,
  source: "gemini",
  product_id: 1,
  product_name: "Bình giữ nhiệt",
  topic: "",
  series_id: null,
  host_id: null,
  guest_id: null,
  video_id: 9,
  video_status: "pending_review",
  title: "So với bình thường?",
  idea: { pillar: "Vẹt so sánh", hook: "So với bình thường?", angle: "" },
  pick_reason: "Hook so sánh dễ hiểu",
  batch_id: null,
  progress: 80,
  stages: AUTO_STAGES.map(([key, label, who]) => ({ key, label, who, status: key === "review" ? "waiting" : "done", detail: "" })),
  created_at: "2026-12-24T03:00:00Z",
  updated_at: "2026-12-24T03:05:00Z",
  ...over,
});

