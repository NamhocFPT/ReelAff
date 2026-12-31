/**
 * Nét mặt người que theo cảm xúc (hàm thuần, có test): mỗi cảm xúc một bộ mắt / lông mày / miệng riêng,
 * kèm nước mắt, mồ hôi, má đỏ, gân giận khi cảm xúc cần. Nét "chi tiết": mắt to có chấm sáng.
 */
import type { Expression } from "./Character";

export const FACE_EMOTIONS = [
  "happy",
  "neutral",
  "surprised",
  "sad",
  "excited",
  "sleepy",
  "angry",
  "scared",
  "embarrassed",
  "crying",
  "confident",
  "confused",
] as const;
export type FaceEmotion = (typeof FACE_EMOTIONS)[number];

/** dot: chấm to có chấm sáng · wide: tròng trắng + con ngươi nhỏ · arc: mắt cười (∩) · shut: nhắm chặt (><)
 *  half: mí sụp (buồn ngủ) · squint: híp lại (giận) · droop: chấm + mí xệ (buồn) */
export type EyeKind = "dot" | "wide" | "arc" | "shut" | "half" | "squint" | "droop";
/** flat: ngang · up: nhướng cao (cong) · angry: chụm xuống giữa · worried: xếch lên giữa · one: một bên nhướng · none */
export type BrowKind = "none" | "flat" | "up" | "angry" | "worried" | "one";
export type MouthKind = "smile" | "grin" | "flat" | "frown" | "o" | "wobble" | "teeth" | "smirk" | "wail";

export interface FaceSpec {
  eyes: EyeKind;
  /** bán kính mắt (khung 200x240, đầu bán kính 25) */
  eyeR: number;
  brows: BrowKind;
  mouth: MouthKind;
  /** 0 không · 1 một giọt · 2 thành dòng */
  tears: 0 | 1 | 2;
  sweat: boolean;
  blush: boolean;
  vein: boolean;
}

const BASE: FaceSpec = { eyes: "dot", eyeR: 5, brows: "none", mouth: "smile", tears: 0, sweat: false, blush: false, vein: false };

const FACES: Record<FaceEmotion, Partial<FaceSpec>> = {
  happy: { eyes: "dot", mouth: "smile" },
  neutral: { brows: "flat", mouth: "flat", eyeR: 4.5 },
  surprised: { eyes: "wide", eyeR: 7, brows: "up", mouth: "o" },
  sad: { eyes: "droop", brows: "worried", mouth: "frown", tears: 1 },
  excited: { eyes: "arc", brows: "up", mouth: "grin", blush: true },
  sleepy: { eyes: "half", brows: "flat", mouth: "wobble", eyeR: 4.5 },
  angry: { eyes: "squint", brows: "angry", mouth: "teeth", vein: true },
  scared: { eyes: "wide", eyeR: 6.5, brows: "worried", mouth: "wobble", sweat: true },
  embarrassed: { eyes: "arc", brows: "worried", mouth: "wobble", blush: true, sweat: true },
  crying: { eyes: "shut", brows: "worried", mouth: "wail", tears: 2 },
  confident: { eyes: "dot", brows: "one", mouth: "smirk" },
  confused: { eyes: "dot", brows: "one", mouth: "wobble", sweat: true, eyeR: 4.5 },
};

/** Cảm xúc mặc định theo tính cách nhân vật khi cảnh không nói cảm xúc. */
const FROM_EXPRESSION: Record<Expression, FaceEmotion> = { happy: "happy", calm: "neutral", excited: "excited", cheeky: "confident" };

export function isFaceEmotion(e: unknown): e is FaceEmotion {
  return typeof e === "string" && (FACE_EMOTIONS as readonly string[]).includes(e);
}

/** Cảm xúc dùng để vẽ: cảm xúc của cảnh (nếu hợp lệ), không thì theo tính cách nhân vật. */
export function emotionFor(emotion: string | null | undefined, expression: Expression | null | undefined): FaceEmotion {
  if (isFaceEmotion(emotion)) return emotion;
  return FROM_EXPRESSION[expression ?? "happy"] ?? "happy";
}

export function faceOf(emotion: FaceEmotion): FaceSpec {
  return { ...BASE, ...FACES[emotion] };
}

/** Khoá so sánh: hai cảm xúc khác nhau phải ra hai nét mặt khác nhau. */
export const faceKey = (f: FaceSpec) => [f.eyes, f.eyeR, f.brows, f.mouth, f.tears, f.sweat, f.blush, f.vein].join("|");
