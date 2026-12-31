/** Tư thế linh vật vẹt và cách tính cử động (thuần hàm, dễ test). */

export const POSES = [
  "idle",
  "wave",
  "point_left",
  "point_right",
  "point_down",
  "wing_up",
  "surprised",
  "thinking",
  "two_hands_up",
  "thumbs_up",
  "hands_hips",
  "crossed_arms",
  "bow",
  "shrug",
  "present",
  "lean_forward",
  "cheer",
  "walk",
] as const;
export type Pose = (typeof POSES)[number];

export interface TimedWord {
  text: string;
  start: number;
  end: number;
}

/** Góc xoay cánh (độ) quanh vai: âm = nâng lên phía ngoài. */
export function wingAngles(pose: Pose, t: number): { left: number; right: number } {
  const wobble = Math.sin(t * 6) * 6;
  switch (pose) {
    case "wave":
      return { left: 10, right: -120 + Math.sin(t * 10) * 25 };
    case "point_left":
      return { left: -85 + wobble * 0.3, right: 10 };
    case "point_right":
      return { left: 10, right: -85 + wobble * 0.3 };
    case "point_down":
      return { left: 10, right: 35 + wobble * 0.4 };
    case "wing_up":
      return { left: 10, right: -160 };
    case "surprised":
      return { left: -40, right: -40 };
    case "thinking":
      return { left: 10, right: -135 };
    default:
      return { left: 8 + wobble * 0.3, right: 8 - wobble * 0.3 };
  }
}

/** Nhắm mắt ngắn mỗi ~3 giây (0 = mở, 1 = nhắm). */
export function blink(t: number, offset = 0): number {
  const phase = (t + offset) % 3.2;
  if (phase < 3.05) return 0;
  return Math.sin(((phase - 3.05) / 0.15) * Math.PI);
}

/** Độ mở mỏ 0..1: mở-đóng nhanh khi đang có từ được đọc, đóng khi im lặng. */
export function mouthOpen(words: TimedWord[] | undefined, t: number, pose: Pose): number {
  if (pose === "surprised") return 0.75;
  if (!words?.length) return 0;
  const w = words.find((x) => t >= x.start && t < x.end);
  if (!w) return 0;
  const p = (t - w.start) / Math.max(0.08, w.end - w.start);
  return 0.25 + 0.75 * Math.abs(Math.sin(p * Math.PI * Math.max(1, Math.round(w.text.length / 3))));
}

/** Nhún lên xuống khi đứng yên; nhảy nhẹ khi ngạc nhiên. */
export function bob(t: number, pose: Pose): number {
  if (pose === "surprised") return -Math.abs(Math.sin(t * 5)) * 14;
  return Math.sin(t * 2.4) * 6;
}

/** Trộn màu hex với trắng (0..1) để làm bụng / bóng. */
export function lighten(hex: string, amount: number): string {
  const n = parseInt(hex.replace("#", ""), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(c + (255 - c) * amount));
  return `#${ch.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}

export function darken(hex: string, amount: number): string {
  const n = parseInt(hex.replace("#", ""), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => Math.round(c * (1 - amount)));
  return `#${ch.map((c) => c.toString(16).padStart(2, "0")).join("")}`;
}
