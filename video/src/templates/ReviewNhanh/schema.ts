import { z } from "zod";

import { ACCESSORIES, EXPRESSIONS, OUTFITS, SPECIES } from "../../mascot/Character";
import { ACTION_IDS, CAMERAS, EMOTIONS, PROPS, STAGES } from "../../acting/catalog";
import { POSES } from "../../mascot/pose";
import { HAIRS, LOOKS } from "../../mascot/Stickman";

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

export const SCENE_TEMPLATES = [
  "classic",
  "hook",
  "van_de",
  "san_pham",
  "so_sanh",
  "diem_noi_bat",
  "cta",
  // Không cần sản phẩm (video nội dung tự do)
  "talk",
  "dialogue",
  "list_tips",
  "fact_card",
  "qanda",
  "story",
  // Truyện: cả dàn nhân vật trên sân khấu, chỉ người đang nói cử động miệng
  "cast",
] as const;
export type SceneTemplate = (typeof SCENE_TEMPLATES)[number];

/** Bối cảnh vẽ bằng code (settings.tsx) khi cảnh không có cảnh nền kho. */
export const SETTINGS = ["studio", "living_room", "kitchen", "office", "outdoor", "classroom", "shop"] as const;
export type Setting = (typeof SETTINGS)[number];

/** Bạn diễn thứ hai (nhân vật tròn tự vẽ) cho cảnh thoại. */
/** Thông số nhân vật (thư viện nhân vật): cùng thông số -> cùng hình qua mọi tập. */
const rigFields = {
  species: z.enum(SPECIES).nullish(),
  accessory: z.enum(ACCESSORIES).nullish(),
  expression: z.enum(EXPRESSIONS).nullish(),
  outfit: z.enum(OUTFITS).nullish(),
  hair: z.enum(HAIRS).nullish(),
  outfitColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullish(),
};

/** Một nhân vật của truyện (vẽ giống nhau mọi tập). `key` khớp với `speaker` của cảnh. */
export const castMemberSchema = z.object({
  key: z.string().min(1).max(40),
  name: z.string().max(40),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#FAD85D"),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullish(),
  /** false = không đứng trên sân khấu (người dẫn truyện chỉ có giọng). */
  show: z.boolean().default(true),
  ...rigFields,
});

export const friendSchema = z.object({
  name: z.string().max(40).default("Mây"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#7CC6FE"),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullish(),
  show: z.boolean().default(false),
  ...rigFields,
});

/** Cảnh nền từ kho Pexels/Pixabay: làm mờ + tối phía sau mẫu cảnh. */
export const backgroundSchema = z.object({
  src: z.string().min(1),
  kind: z.enum(["video", "image"]),
  /** Thời lượng clip (giây) để lặp lại nếu ngắn hơn cảnh. */
  duration: z.number().positive().nullish(),
  /** Máy chủ đã thu nhỏ + làm mờ sẵn (ffmpeg): bỏ bộ lọc blur CSS để dựng nhanh. */
  blurred: z.boolean().nullish(),
  /** Cảnh quay của chính người dùng: hiện rõ cả khung (cắt theo tỉ lệ), zoom / lia chậm. */
  footage: z.boolean().nullish(),
  /** Bắt đầu từ giây này của clip. */
  offset: z.number().min(0).nullish(),
});

export const mascotSchema = z.object({
  name: z.string().max(40).default("Vẹt"),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#FAD85D"),
  accent: z.string().regex(/^#[0-9a-fA-F]{6}$/).default("#2BB673"),
  show: z.boolean().default(true),
  ...rigFields,
});

/** Một cảnh do backend tạo (phân cảnh). `words` có mốc tương đối trong cảnh. */
/** Nhãn dán trên cảnh (chữ / emoji), vị trí theo % khung hình. */
export const stickerSchema = z.object({
  text: z.string().min(1).max(40),
  x: z.number().min(0).max(100).default(50),
  y: z.number().min(0).max(100).default(30),
  size: z.number().min(0.5).max(3).default(1),
});

/** Hoạt cảnh: nhân vật diễn theo lời nói (danh mục trong acting/catalog.json). Trống = mẫu cảnh thường. */
export const actingSchema = z.object({
  action: z.enum(ACTION_IDS),
  setting: z.enum(STAGES).nullish(),
  props: z.array(z.enum(PROPS)).max(4).nullish(),
  costume: z.enum(ACCESSORIES).nullish(),
  emotion: z.enum(EMOTIONS).nullish(),
  camera: z.enum(CAMERAS).nullish(),
  caption_position: z.enum(["top", "bottom"]).nullish(),
});

export const TRANSITIONS = ["cut", "fade", "slide", "zoom", "wipe"] as const;
export type Transition = (typeof TRANSITIONS)[number];

export const textStyleSchema = z.object({
  size: z.number().min(0.6).max(1.6).default(1),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).nullish(),
  outline: z.enum(["none", "thin", "thick"]).default("thick"),
  position: z.enum(["top", "middle", "bottom"]).default("bottom"),
});
export type TextStyle = z.input<typeof textStyleSchema>;

/** Hiệu ứng khi vào cảnh: trả về style cho khung cảnh ở khung hình `f` (tính từ đầu cảnh). */
export function transitionStyle(kind: Transition | null | undefined, f: number, frames = 9): { opacity?: number; transform?: string; clipPath?: string } {
  if (!kind || kind === "cut" || f >= frames) return {};
  const p = Math.max(0, Math.min(1, f / frames));
  const ease = 1 - Math.pow(1 - p, 3);
  switch (kind) {
    case "fade":
      return { opacity: ease };
    case "slide":
      return { transform: `translateX(${(1 - ease) * 100}%)` };
    case "zoom":
      return { opacity: ease, transform: `scale(${1.25 - 0.25 * ease})` };
    case "wipe":
      return { clipPath: `inset(0 ${(1 - ease) * 100}% 0 0)` };
  }
}

/** Viền chữ phụ đề theo kiểu đã chọn. */
export function subtitleShadow(outline: TextStyle["outline"], u: number): string {
  if (outline === "none") return "0 2px 8px rgba(0,0,0,0.5)";
  if (outline === "thin") return `0 ${3 * u}px 0 #000, 0 0 ${12 * u}px rgba(0,0,0,0.7)`;
  return `0 ${6 * u}px 0 #000, 0 0 ${24 * u}px rgba(0,0,0,0.8)`;
}

export const sceneSchema = z.object({
  acting: actingSchema.nullish(),
  template: z.enum(SCENE_TEMPLATES).default("classic"),
  pose: z.enum(POSES).nullish(),
  /** True nếu người dùng chủ động đổi tư thế cho cảnh này (ưu tiên vẽ đúng tư thế đó). */
  poseCustom: z.boolean().nullish(),
  /** Gạch đầu dòng (Điểm nổi bật) hoặc 2 vế so sánh (Trước / Sau). */
  bullets: z.array(z.string().max(80)).max(3).nullish(),
  /** Ai đang nói: vẹt, bạn diễn, hoặc (truyện) khoá nhân vật trong `cast` / "narrator". */
  speaker: z.string().max(40).nullish(),
  /** Cảm xúc của người nói (truyện). */
  emotion: z.enum(["neutral", "happy", "sad", "surprised", "excited", "sleepy"]).nullish(),
  background: backgroundSchema.nullish(),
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
  stickers: z.array(stickerSchema).max(4).nullish(),
  /** Chuyển cảnh khi vào cảnh này. */
  transition: z.enum(TRANSITIONS).nullish(),
  /** Kiểu phụ đề của cảnh. */
  textStyle: textStyleSchema.nullish(),
});

export const reviewNhanhSchema = z
  .object({
    /** Tên sản phẩm, hoặc tiêu đề video khi là nội dung tự do. */
    productName: z.string().min(1, "Thiếu tên sản phẩm").max(80),
    /** Trống = video nội dung tự do (không có sản phẩm). */
    productImage: z.string().default(""),
    setting: z.enum(SETTINGS).default("studio"),
    friend: friendSchema.optional(),
    /** Truyện: cả dàn nhân vật (2–4 người + người dẫn truyện chỉ có giọng). */
    cast: z.array(castMemberSchema).max(6).optional(),
    aspect: z.enum(["9:16", "1:1", "16:9"]).default("9:16"),
    /** Giá bán (VND) hiển thị ở mẫu Sản phẩm, nếu có. */
    price: z.number().int().nonnegative().nullish(),
    mascot: mascotSchema.optional(),
    /** Dòng công khai tiếp thị liên kết; trống khi video không gắn sản phẩm. */
    disclosure: z.string().default(DISCLOSURE),
    /** Phân cảnh (ưu tiên). Có `scenes` thì không cần `lines`. */
    scenes: z.array(sceneSchema).min(1).max(30).optional(),
    /** Kiểu cũ: một file giọng + các câu có mốc thời gian. */
    voiceAudio: z.string().optional(),
    lines: z.array(scriptLineSchema).optional(),
    words: z.array(timed).optional(),
    accentColor: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .default("#FFD400"),
    ctaText: z.string().default("Link ở bình luận đầu tiên 👇"),
    /** Nhạc nền do người dùng tải lên (file của họ), lặp suốt video. */
    music: z.string().nullish(),
    musicVolume: z.number().min(0).max(1).default(0.15),
    /** Phong cách hình: màu (mặc định) | trắng đen tối giản | bảng trắng vẽ tay | màu vẽ tay. */
    look: z.enum(LOOKS).default("color"),
    /** Âm thanh hiệu ứng tự tạo (data URL theo loại); trống = không có hiệu ứng. */
    sfx: z.record(z.string()).nullish(),
    /** Chuyển cảnh nối tiếp không xoá nhân vật vẽ lại ở mỗi nhịp. */
    continuous: z.boolean().optional(),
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
export type MascotInput = z.input<typeof mascotSchema>;
export type FriendInput = z.input<typeof friendSchema>;
export type CastMember = z.input<typeof castMemberSchema>;

/** Giá kiểu Việt Nam: 159000 -> "159.000đ". */
export function formatPrice(vnd: number): string {
  return `${vnd.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ".")}đ`;
}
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
