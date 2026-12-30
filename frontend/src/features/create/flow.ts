/** Quy trình "Tạo video" duy nhất: lựa chọn ở bước 1 nằm trên URL nên rời trang, quay lại vẫn còn. */

import type { Brief, ContentLength, NextPart, Rewrite } from "@/lib/types";

export type Source = "product" | "topic" | "idea" | "reference" | "story" | "draft";
export type Mode = "manual" | "auto";
export type Count = "one" | "batch";
export type Style = "auto" | "default" | "stickman";

/** Lựa chọn của luồng Tạo video = phiếu sản xuất (lưu trên máy chủ) + bước đang xem. */
export interface Flow {
  source: Source | null;
  mode: Mode;
  count: Count;
  style: Style;
  step: 1 | 2;
  product?: number;
  run?: number;
  /** video mẫu (1 video) / nhiều mẫu (hàng loạt) */
  ref?: number;
  refs: number[];
  rewrite: Rewrite;
  /** 0 = bạn đã chọn "không" (khác với chưa chọn: chưa chọn thì lấy từ phiếu đã lưu) */
  host?: number;
  series?: number;
  length: ContentLength;
  /** ý tưởng đã lưu (1 video) / nhiều ý tưởng (hàng loạt) */
  idea?: number;
  ideas: number[];
  /** "" = giọng của người dẫn */
  voice: string;
  /** Phần sau: Tự động / Có / Không (quy chế kịch bản) */
  nextPart: NextPart;
  /** Truyện đang mở (nguồn "Truyện") */
  story?: number;
}

const SOURCES: Source[] = ["product", "topic", "idea", "reference", "story", "draft"];
const STYLES: Style[] = ["auto", "default", "stickman"];
const REWRITES: Rewrite[] = ["close", "balanced", "creative"];
const LENGTHS: ContentLength[] = ["short", "medium", "long"];
const NEXT_PARTS: NextPart[] = ["auto", "yes", "no"];
const num = (v: string | null | undefined) => (v && Number(v) > 0 ? Number(v) : undefined);
const pick = <T extends string>(v: string | null | undefined, list: readonly T[], dflt: T): T => (list.includes(v as T) ? (v as T) : dflt);

/** Đọc lựa chọn từ URL; ô nào URL không có thì lấy từ phiếu đã lưu (`saved`) —
 *  nhờ vậy đi từ Xu hướng / Video mẫu / Sản phẩm sang vẫn giữ phong cách, người dẫn, chuỗi. */
export function parseFlow(get: (k: string) => string | null | undefined, saved?: Partial<Brief> | null): Flow {
  const has = (k: string) => get(k) != null && get(k) !== "";
  const b = saved ?? {};
  const s = get("source");
  const source = SOURCES.includes(s as Source) ? (s as Source) : null;
  const run = num(get("run"));
  let mode: Mode = has("mode") ? (get("mode") === "auto" ? "auto" : "manual") : b.mode === "auto" && source === b.source ? "auto" : "manual";
  if (run) mode = "auto";
  let count: Count = has("count") ? (get("count") === "batch" ? "batch" : "one") : b.count === "batch" && source === b.source ? "batch" : "one";
  // Hàng loạt luôn chạy tự động. Chỉ "Tiếp tục bản nháp" là thật sự một video, từng bước.
  if (count === "batch") mode = "auto";
  if (source === "draft" || source === "story") {
    mode = "manual";
    count = "one";
  }
  const ready = !!source || count === "batch" || !!run;
  const style: Style = source === "draft" ? "default" : pick(get("style") ?? b.style, STYLES, "auto");
  const refsRaw = has("refs") ? (get("refs") ?? "").split(",").map(Number).filter((n) => n > 0) : (b.refs ?? []);
  const ideasRaw = has("ideas") ? (get("ideas") ?? "").split(",").map(Number).filter((n) => n > 0) : source === "idea" ? (b.ideas ?? []) : [];
  return {
    source: source ?? (ready ? "product" : null),
    mode,
    count,
    style,
    step: get("step") === "2" && ready ? 2 : 1,
    product: num(get("product")) ?? (has("source") ? undefined : (b.product ?? undefined)),
    run,
    ref: num(get("ref")) ?? (source === "reference" && !has("ref") ? (b.ref ?? undefined) : undefined),
    refs: refsRaw.slice(0, 20),
    rewrite: pick(get("rewrite") ?? b.rewrite, REWRITES, "close"),
    host: has("host") ? Math.max(0, Number(get("host")) || 0) : (b.host ?? undefined),
    series: has("series") ? Math.max(0, Number(get("series")) || 0) : (b.series ?? undefined),
    length: pick(get("length") ?? b.length, LENGTHS, "medium"),
    idea: num(get("idea")) ?? (source === "idea" && !has("idea") ? (b.idea ?? undefined) : undefined),
    ideas: ideasRaw.slice(0, 20),
    voice: (has("voice") ? get("voice") : b.voice) ?? "",
    nextPart: pick(get("next") ?? b.next_part, NEXT_PARTS, "auto"),
    story: source === "story" ? num(get("story")) : undefined,
  };
}

export function flowQuery(f: Partial<Flow>): string {
  const q = new URLSearchParams();
  if (f.source) q.set("source", f.source);
  if (f.mode) q.set("mode", f.mode);
  if (f.count) q.set("count", f.count);
  if (f.style && f.source !== "draft") q.set("style", f.style);
  if (f.step === 2) q.set("step", "2");
  if (f.product) q.set("product", String(f.product));
  if (f.run) q.set("run", String(f.run));
  if (f.ref) q.set("ref", String(f.ref));
  if (f.refs?.length) q.set("refs", f.refs.join(","));
  if (f.rewrite && f.source === "reference") q.set("rewrite", f.rewrite);
  if (f.host !== undefined && f.source !== "draft") q.set("host", String(f.host));
  if (f.series !== undefined && f.source !== "draft") q.set("series", String(f.series));
  if (f.length && f.source !== "draft") q.set("length", f.length);
  if (f.idea) q.set("idea", String(f.idea));
  if (f.ideas?.length) q.set("ideas", f.ideas.join(","));
  if (f.voice && f.source !== "draft") q.set("voice", f.voice);
  if (f.nextPart && f.nextPart !== "auto" && f.source !== "draft") q.set("next", f.nextPart);
  if (f.story && f.source === "story") q.set("story", String(f.story));
  const s = q.toString();
  return s ? `/create?${s}` : "/create";
}

/** Phiếu gửi lên máy chủ */
export function briefOf(f: Flow): Brief {
  return {
    source: f.source,
    mode: f.mode,
    count: f.count,
    style: f.style,
    ref: f.ref ?? null,
    refs: f.refs,
    rewrite: f.rewrite,
    product: f.product ?? null,
    topic: "",
    host: f.host || null,
    series: f.series || null,
    length: f.length,
    idea: f.idea ?? null,
    ideas: f.ideas,
    voice: f.voice,
    next_part: f.nextPart,
  };
}

/** Link mở luồng Tạo video từ một video mẫu (Xu hướng, Nghiên cứu, Video mẫu…): chỉ điền nguồn,
 *  các lựa chọn khác lấy từ phiếu đã lưu. */
/** Mẫu đã chọn sẵn -> vào thẳng bước 2 (cách làm / phong cách / người dẫn lấy từ phiếu; "Sửa" ở thanh tóm tắt để đổi). */
export const createFromRef = (ref: number, rewrite?: Rewrite) => `/create?source=reference&ref=${ref}${rewrite && rewrite !== "close" ? `&rewrite=${rewrite}` : ""}&step=2`;

/** Lựa chọn người dẫn / chuỗi / độ dài gửi kèm khi tạo video */
export const castOf = (f: Flow) => ({ host_id: f.series ? null : f.host || null, series_id: f.series || null, length: f.length, voice: f.voice, next_part: f.nextPart });

/** Bước 2 hiển thị phần nào (dùng lại các form có sẵn, không lặp code). */
export type Body = "batch" | "auto" | "product" | "topic" | "idea" | "reference" | "story" | "draft";
export function bodyFor(f: Flow): Body {
  if (f.source === "draft") return "draft";
  if (f.source === "story") return "story";
  if (f.count === "batch") return "batch";
  if (f.source === "reference") return f.mode === "auto" ? "auto" : "reference";
  if (f.mode === "auto") return "auto";
  if (f.source === "idea") return "idea";
  return f.source === "topic" ? "topic" : "product";
}

/** Mẫu phong cách gửi lên máy chủ */
export const presetFor = (f: Pick<Flow, "style">) => (f.style === "stickman" ? ("stickman_story" as const) : f.style === "auto" ? ("auto" as const) : ("" as const));

export const WIZARD_STEPS = ["Nguồn nội dung", "Nội dung", "Phân cảnh", "Giọng & hình", "Dựng", "Chỉnh sửa", "Duyệt", "Lên lịch / Đăng"] as const;

export const SOURCE_INFO: Record<Source, { title: string; text: string }> = {
  product: { title: "Từ sản phẩm", text: "Sản phẩm affiliate đã lưu, dùng ảnh thật. Vẹt giới thiệu, link nằm ở bình luận đầu." },
  topic: { title: "Chủ đề tự do", text: "Mẹo, kiến thức, giải trí — không bán hàng. Gõ chủ đề, AI viết nội dung chính." },
  idea: { title: "Từ ý tưởng đã lưu", text: "Ý tưởng đã lên ở Xưởng sản xuất: giữ đúng móc mở đầu và kịch bản của ý tưởng. Làm được tự làm, tự động hoặc hàng loạt." },
  reference: { title: "Từ video mẫu", text: "Chọn mẫu đã lưu hoặc dán link / lời thoại; xoay mới cùng câu chuyện hoặc áp cấu trúc cho sản phẩm. Làm được tự động, hàng loạt, với bất kỳ nhân vật nào." },
  story: {
    title: "Truyện nhiều tập / tập lẻ",
    text: "Nhiều nhân vật, mỗi người một giọng cố định. Duyệt dàn ý cả truyện, rồi viết và duyệt từng tập.",
  },
  draft: { title: "Tiếp tục bản nháp", text: "Mở lại video đang làm dở, chạy tiếp từ bước đang dừng." },
};
