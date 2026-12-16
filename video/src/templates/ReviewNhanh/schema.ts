import { z } from "zod";

export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;
const TAIL_SECONDS = 0.6;

const timed = z.object({
  text: z.string().min(1),
  start: z.number().min(0),
  end: z.number().positive(),
});

export const scriptLineSchema = timed.refine((l) => l.end > l.start, {
  message: "end phải lớn hơn start",
});

export const reviewNhanhSchema = z
  .object({
    productName: z.string().min(1, "Thiếu tên sản phẩm").max(80),
    productImage: z.string().min(1, "Thiếu ảnh sản phẩm"),
    /** Đường dẫn trong public/ (staticFile) hoặc URL tuyệt đối tới file giọng đọc. */
    voiceAudio: z.string().optional(),
    /** Các câu thoại kèm mốc thời gian (giây), lấy từ faster-whisper. */
    lines: z.array(scriptLineSchema).min(1, "Cần ít nhất 1 câu thoại"),
    /** Mốc từng từ cho karaoke; bỏ trống thì chia đều theo câu. */
    words: z.array(timed).optional(),
    accentColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .default("#FFD400"),
    ctaText: z.string().default("Link ở bình luận đầu tiên 👇"),
  })
  .superRefine((p, ctx) => {
    for (let i = 1; i < p.lines.length; i++) {
      if (p.lines[i].start < p.lines[i - 1].start) {
        ctx.addIssue({ code: "custom", path: ["lines", i], message: "Các câu phải theo thứ tự thời gian" });
      }
    }
  });

export type ReviewNhanhProps = z.input<typeof reviewNhanhSchema>;
export type ReviewNhanhParsed = z.output<typeof reviewNhanhSchema>;
export type TimedWord = z.infer<typeof timed>;

export function parseProps(input: unknown): ReviewNhanhParsed {
  return reviewNhanhSchema.parse(input);
}

export function durationInFrames(props: Pick<ReviewNhanhProps, "lines">): number {
  const last = Math.max(...props.lines.map((l) => l.end));
  return Math.ceil((last + TAIL_SECONDS) * FPS);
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
