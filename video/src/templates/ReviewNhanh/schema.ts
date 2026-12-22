import { z } from "zod";

export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;
const TAIL_SECONDS = 0.6;
export const DISCLOSURE = "Video có chứa link tiếp thị liên kết Shopee";

export const ASPECTS = {
  "9:16": { width: 1080, height: 1920 },
  "1:1": { width: 1080, height: 1080 },
  "16:9": { width: 1920, height: 1080 },
} as const;
export type Aspect = keyof typeof ASPECTS;

const timed = z.object({
  text: z.string().min(1),
  start: z.number().min(0),
  end: z.number().positive(),
});

export const scriptLineSchema = timed.refine((l) => l.end > l.start, {
  message: "end phải lớn hơn start",
});

/** Một cảnh do backend tạo (phân cảnh). `words` có mốc tương đối trong cảnh. */
export const sceneSchema = z.object({
  caption: z.string().default(""),
  narration: z.string().min(1, "Cảnh thiếu lời đọc"),
  visual: z.string().default(""),
  asset: z.enum(["product", "icon", "mascot"]).default("product"),
  icon: z.string().nullish(),
  /** Ảnh riêng của cảnh (data URL / URL / file trong public dir); trống = ảnh sản phẩm chính. */
  image: z.string().nullish(),
  duration: z.number().min(0.5, "Cảnh quá ngắn").max(20, "Cảnh quá dài"),
  /** Tên file trong public dir (staticFile) hoặc URL tới giọng đọc của cảnh. */
  audio: z.string().nullish(),
  words: z.array(timed).nullish(),
});

export const reviewNhanhSchema = z
  .object({
    productName: z.string().min(1, "Thiếu tên sản phẩm").max(80),
    productImage: z.string().min(1, "Thiếu ảnh sản phẩm"),
    aspect: z.enum(["9:16", "1:1", "16:9"]).default("9:16"),
    /** Dòng công khai tiếp thị liên kết, luôn hiện trên video. */
    disclosure: z.string().default(DISCLOSURE),
    /** Phân cảnh (ưu tiên). Có `scenes` thì không cần `lines`. */
    scenes: z.array(sceneSchema).min(1).max(12).optional(),
    /** Kiểu cũ: một file giọng + các câu có mốc thời gian. */
    voiceAudio: z.string().optional(),
    lines: z.array(scriptLineSchema).optional(),
    words: z.array(timed).optional(),
    accentColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .default("#FFD400"),
    ctaText: z.string().default("Link ở bình luận đầu tiên 👇"),
  })
  .superRefine((p, ctx) => {
    if (!p.scenes?.length && !p.lines?.length) {
      ctx.addIssue({ code: "custom", path: ["scenes"], message: "Cần ít nhất 1 cảnh hoặc 1 câu thoại" });
    }
    const lines = p.lines ?? [];
    for (let i = 1; i < lines.length; i++) {
      if (lines[i].start < lines[i - 1].start) {
        ctx.addIssue({ code: "custom", path: ["lines", i], message: "Các câu phải theo thứ tự thời gian" });
      }
    }
  });

export type ReviewNhanhProps = z.input<typeof reviewNhanhSchema>;
export type ReviewNhanhParsed = z.output<typeof reviewNhanhSchema>;
export type SceneInput = z.input<typeof sceneSchema>;
export type TimedWord = z.infer<typeof timed>;
export type TimedScene = SceneInput & { start: number; end: number };

export function parseProps(input: unknown): ReviewNhanhParsed {
  return reviewNhanhSchema.parse(input);
}

/** Các cảnh nối tiếp nhau trên trục thời gian (giây). */
export function sceneTimeline(scenes: SceneInput[]): TimedScene[] {
  let t = 0;
  return scenes.map((s) => {
    const start = t;
    t += s.duration;
    return { ...s, start, end: t };
  });
}

/** Câu thoại (và từ, nếu có) theo thời gian tuyệt đối — dùng chung cho karaoke. */
export function linesFromScenes(scenes: SceneInput[]): { lines: TimedWord[]; words?: TimedWord[] } {
  const timeline = sceneTimeline(scenes);
  const lines = timeline.map((s) => ({ text: s.narration, start: s.start, end: s.end }));
  const hasWords = timeline.every((s) => s.words?.length);
  if (!hasWords) return { lines };
  const words = timeline.flatMap((s) =>
    (s.words ?? []).map((w) => ({ text: w.text, start: s.start + w.start, end: s.start + w.end })),
  );
  return { lines, words };
}

export function totalSeconds(props: Pick<ReviewNhanhProps, "lines" | "scenes">): number {
  if (props.scenes?.length) return props.scenes.reduce((sum, s) => sum + s.duration, 0);
  const lines = props.lines ?? [];
  return lines.length ? Math.max(...lines.map((l) => l.end)) : 0;
}

export function durationInFrames(props: Pick<ReviewNhanhProps, "lines" | "scenes">): number {
  return Math.ceil((totalSeconds(props) + TAIL_SECONDS) * FPS);
}

export function dimensions(aspect: Aspect | undefined = "9:16"): { width: number; height: number } {
  return ASPECTS[aspect] ?? ASPECTS["9:16"];
}

/** Chia đều thời lượng câu cho từng từ khi không có mốc từ whisper. */
export function wordsForLine(line: TimedWord): TimedWord[] {
  const parts = line.text.split(/\s+/).filter(Boolean);
  const step = (line.end - line.start) / parts.length;
  return parts.map((text, i) => ({ text, start: line.start + i * step, end: line.start + (i + 1) * step }));
}

export function activeIndex<T extends { start: number; end: number }>(items: T[], t: number): number {
  return items.findIndex((it) => t >= it.start && t < it.end);
}
