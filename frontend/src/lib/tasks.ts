/**
 * Tác vụ chạy nền trên máy chủ (AI viết, phân tích video mẫu, chia cảnh…).
 *
 * Trang gửi "bắt đầu" → máy chủ trả mã tác vụ ngay → kho này hỏi tiến độ cho tới khi xong. Kho nằm ngoài
 * React nên vẫn hỏi tiếp khi người dùng chuyển trang / đổi tab; quay lại trang, `useBgTask` lấy kết quả
 * về (hoặc hiện "đang chạy"). Tải lại cả trình duyệt cũng không mất: tác vụ đang chạy được nạp lại từ máy chủ.
 */
import { ApiError } from "./api-error";

export type TaskStatus = "queued" | "running" | "done" | "failed";
export type BgTaskInfo = {
  id: number;
  key: string;
  label: string;
  link: string;
  status: TaskStatus;
  error: string | null;
  error_status: number | null;
  created_at: string;
  finished_at: string | null;
  result?: unknown;
  /** Đích đến chính xác (máy chủ tính): kết quả / bước tiếp theo, và tên mục */
  target?: { href: string; action: string; subject: string };
};
export type TaskSpec = { method?: string; path: string; body?: unknown; label: string; link?: string };

type Owner = { key: string; alive: () => boolean };
type Entry = BgTaskInfo & { owner?: Owner; delivered?: boolean };

const tasks = new Map<number, Entry>();
const listeners = new Set<() => void>();
const waiters = new Map<number, { resolve: (v: unknown) => void; reject: (e: unknown) => void }[]>();
const polling = new Set<number>();
let currentOwner: Owner | null = null;
let version = 0;

const DELIVERED_KEY = "reelaff.tasks.delivered";
function deliveredSet(): Set<number> {
  try {
    return new Set(JSON.parse(sessionStorage.getItem(DELIVERED_KEY) || "[]") as number[]);
  } catch {
    return new Set();
  }
}
function markDelivered(id: number) {
  const e = tasks.get(id);
  if (e) e.delivered = true;
  try {
    const s = deliveredSet();
    s.add(id);
    sessionStorage.setItem(DELIVERED_KEY, JSON.stringify([...s].slice(-200)));
  } catch {
    /* sessionStorage có thể bị chặn */
  }
}

function emit() {
  version++;
  for (const l of listeners) l();
}
export function subscribe(fn: () => void) {
  listeners.add(fn);
  return () => void listeners.delete(fn);
}
export const snapshotVersion = () => version;
export const allTasks = (): Entry[] => [...tasks.values()].sort((a, b) => b.id - a.id);
export const isActive = (t: { status: TaskStatus }) => t.status === "queued" || t.status === "running";

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      credentials: "same-origin",
      cache: "no-store",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw new ApiError("Không kết nối được máy chủ. Kiểm tra backend (cổng 8000) đã chạy chưa.", 0);
  }
  if (res.status === 204) return undefined as T;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const d = data && typeof data === "object" && "detail" in data ? (data as { detail: unknown }).detail : null;
    throw new ApiError(typeof d === "string" ? d : `Máy chủ báo lỗi ${res.status}`, res.status);
  }
  return data as T;
}

function settle(e: Entry) {
  const ws = waiters.get(e.id) ?? [];
  waiters.delete(e.id);
  if (e.status === "done") {
    // Người gọi còn ở trang → nó tự nhận kết quả từ lệnh await; đã rời trang thì để dành cho lần quay lại.
    if (e.owner?.alive()) markDelivered(e.id);
    for (const w of ws) w.resolve(e.result);
  } else if (e.status === "failed") {
    if (e.owner?.alive()) markDelivered(e.id);
    const err = new ApiError(e.error || "Tác vụ bị lỗi", e.error_status ?? 500);
    for (const w of ws) w.reject(err);
  }
}

function upsert(info: BgTaskInfo, owner?: Owner): Entry {
  const prev = tasks.get(info.id);
  const e: Entry = { ...prev, ...info, owner: owner ?? prev?.owner, delivered: prev?.delivered ?? deliveredSet().has(info.id) };
  tasks.set(info.id, e);
  return e;
}

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function poll(id: number) {
  if (polling.has(id)) return;
  polling.add(id);
  try {
    let fails = 0;
    for (;;) {
      const cur = tasks.get(id);
      if (!cur || !isActive(cur)) break;
      const hidden = typeof document !== "undefined" && document.visibilityState === "hidden";
      await delay(hidden ? 5000 : 1500);
      try {
        const info = await call<BgTaskInfo>("GET", `/api/tasks/${id}`);
        fails = 0;
        const e = upsert(info);
        if (!isActive(e)) settle(e); // đánh dấu "đã nhận" trước khi báo cho các trang
        emit();
        if (!isActive(e)) break;
      } catch {
        // Mất kết nối tạm (máy chủ khởi động lại…): thử lại, quá lâu thì báo lỗi.
        if (++fails >= 40) {
          const e = upsert({ ...tasks.get(id)!, status: "failed", error: "Mất kết nối máy chủ khi đang chờ kết quả." });
          settle(e);
          emit();
          break;
        }
      }
    }
  } finally {
    polling.delete(id);
  }
}

/** Bắt đầu một tác vụ nền; trả về kết quả khi xong (hoặc lỗi y như gọi API trực tiếp). */
export async function startTask<T>(spec: TaskSpec): Promise<T> {
  const owner = currentOwner ?? undefined;
  currentOwner = null;
  const info = await call<BgTaskInfo>("POST", "/api/tasks", {
    method: spec.method ?? "POST",
    path: spec.path,
    body: spec.body ?? {},
    key: owner?.key ?? "",
    label: spec.label,
    link: spec.link ?? (typeof window !== "undefined" ? window.location.pathname + window.location.search : ""),
  });
  const e = upsert(info, owner);
  const p = new Promise<unknown>((resolve, reject) => {
    waiters.set(e.id, [...(waiters.get(e.id) ?? []), { resolve, reject }]);
  });
  if (isActive(e)) void poll(e.id);
  else settle(e);
  emit();
  return p as Promise<T>;
}

/** Gắn "chủ" (trang đang mở) cho tác vụ sắp bắt đầu trong `fn`, để biết trang còn đó lúc xong không. */
export function withOwner<T>(owner: Owner, fn: () => Promise<T>): Promise<T> {
  currentOwner = owner;
  try {
    return fn();
  } finally {
    currentOwner = null;
  }
}

/** Kết quả đã xong mà chưa trang nào nhận (người dùng rời trang lúc đang chạy). */
/** Kết quả cũ hơn mức này không tự đổ vào trang nữa (vd. mở tab mới hôm sau) — vẫn xem được ở Tác vụ. */
export const DELIVER_WITHIN_MS = 15 * 60 * 1000;
function finishedAgo(e: Entry): number {
  if (!e.finished_at) return 0;
  const iso = /[zZ]|[+-]\d\d:?\d\d$/.test(e.finished_at) ? e.finished_at : `${e.finished_at}Z`;
  const t = Date.parse(iso);
  return Number.isNaN(t) ? 0 : Date.now() - t;
}
export function takeUndelivered(key: string): Entry | undefined {
  const e = allTasks().find((t) => t.key === key);
  if (!e || isActive(e) || e.delivered) return undefined;
  markDelivered(e.id);
  return finishedAgo(e) > DELIVER_WITHIN_MS ? undefined : e;
}
export const activeFor = (key: string) => allTasks().find((t) => t.key === key && isActive(t));

/** Nạp danh sách tác vụ từ máy chủ (mở lại trình duyệt, quay lại tab) và theo dõi tiếp cái đang chạy. */
export async function refreshTasks() {
  try {
    const list = await call<BgTaskInfo[]>("GET", "/api/tasks");
    for (const info of list) {
      const e = upsert(info);
      if (isActive(e)) void poll(e.id);
    }
    emit();
  } catch {
    /* chưa đăng nhập / máy chủ tắt: bỏ qua */
  }
}

/** Ẩn mọi tác vụ đã xong / lỗi. */
export async function clearFinished() {
  await call<{ cleared: number }>("POST", "/api/tasks/clear-finished");
  for (const [id, t] of tasks) if (!isActive(t)) tasks.delete(id);
  emit();
}

/** Đường dẫn và nhãn của bước tiếp theo cho một tác vụ (dùng link cũ nếu máy chủ chưa tính). */
export function taskTarget(t: BgTaskInfo) {
  const href = t.target?.href || t.link || "/";
  const action = t.target?.action || (t.status === "failed" ? "Mở để thử lại" : "Mở trang kết quả");
  return { href: href + (href.includes("?") ? "&" : "?") + "from=task", action, subject: t.target?.subject ?? "" };
}

/** Lấy đầy đủ (kèm kết quả) một tác vụ đã xong. */
export async function fetchTask(id: number) {
  const info = await call<BgTaskInfo>("GET", `/api/tasks/${id}`);
  return upsert(info);
}

export async function dismissTask(id: number) {
  tasks.delete(id);
  emit();
  await call("DELETE", `/api/tasks/${id}`).catch(() => {});
}

/** Chỉ dùng trong test. */
export function resetTasks() {
  tasks.clear();
  waiters.clear();
  polling.clear();
  try {
    sessionStorage.removeItem(DELIVERED_KEY);
  } catch {
    /* */
  }
  emit();
}
