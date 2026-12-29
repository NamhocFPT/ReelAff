/** Quy trình "Tạo video" duy nhất: lựa chọn ở bước 1 nằm trên URL nên rời trang, quay lại vẫn còn. */

export type Source = "product" | "topic" | "reference" | "draft";
export type Mode = "manual" | "auto";
export type Count = "one" | "batch";
export type Style = "auto" | "default" | "stickman";

export interface Flow {
  source: Source | null;
  mode: Mode;
  count: Count;
  style: Style;
  step: 1 | 2;
  product?: number;
  run?: number;
}

const SOURCES: Source[] = ["product", "topic", "reference", "draft"];
const num = (v: string | null | undefined) => (v && Number(v) > 0 ? Number(v) : undefined);

export function parseFlow(get: (k: string) => string | null | undefined): Flow {
  const s = get("source");
  const source = SOURCES.includes(s as Source) ? (s as Source) : null;
  const run = num(get("run"));
  let mode: Mode = get("mode") === "auto" || run ? "auto" : "manual";
  let count: Count = get("count") === "batch" ? "batch" : "one";
  // Hàng loạt luôn chạy tự động; mẫu tham khảo và bản nháp chỉ làm từng bước, một video.
  if (count === "batch") mode = "auto";
  if (source === "reference" || source === "draft") {
    mode = "manual";
    count = "one";
  }
  const ready = !!source || count === "batch" || !!run;
  const raw = get("style");
  const style: Style = source === "draft" ? "default" : raw === "stickman" ? "stickman" : raw === "default" ? "default" : "auto";
  return { source: source ?? (ready ? "product" : null), mode, count, style, step: get("step") === "2" && ready ? 2 : 1, product: num(get("product")), run };
}

export function flowQuery(f: Partial<Flow>): string {
  const q = new URLSearchParams();
  if (f.source) q.set("source", f.source);
  if (f.mode) q.set("mode", f.mode);
  if (f.count) q.set("count", f.count);
  if ((f.style === "stickman" || f.style === "default") && f.source !== "draft") q.set("style", f.style);
  if (f.step === 2) q.set("step", "2");
  if (f.product) q.set("product", String(f.product));
  if (f.run) q.set("run", String(f.run));
  const s = q.toString();
  return s ? `/create?${s}` : "/create";
}

/** Bước 2 hiển thị phần nào (dùng lại các form có sẵn, không lặp code). */
export type Body = "batch" | "auto" | "product" | "topic" | "reference" | "draft";
export function bodyFor(f: Flow): Body {
  if (f.source === "draft") return "draft";
  if (f.source === "reference") return "reference";
  if (f.count === "batch") return "batch";
  if (f.mode === "auto") return "auto";
  return f.source === "topic" ? "topic" : "product";
}

/** Mẫu phong cách gửi lên máy chủ */
export const presetFor = (f: Flow) => (f.style === "stickman" ? ("stickman_story" as const) : f.style === "auto" ? ("auto" as const) : ("" as const));

export const WIZARD_STEPS = ["Nguồn nội dung", "Nội dung", "Phân cảnh", "Giọng & hình", "Dựng", "Chỉnh sửa", "Duyệt", "Lên lịch / Đăng"] as const;

export const SOURCE_INFO: Record<Source, { title: string; text: string }> = {
  product: { title: "Từ sản phẩm", text: "Sản phẩm affiliate đã lưu, dùng ảnh thật. Vẹt giới thiệu, link nằm ở bình luận đầu." },
  topic: { title: "Chủ đề tự do", text: "Mẹo, kiến thức, giải trí — không bán hàng. Gõ chủ đề, AI viết nội dung chính." },
  reference: { title: "Từ video mẫu", text: "Dán link YouTube, tải file hoặc dán lời thoại; học cấu trúc rồi viết nội dung mới." },
  draft: { title: "Tiếp tục bản nháp", text: "Mở lại video đang làm dở, chạy tiếp từ bước đang dừng." },
};
