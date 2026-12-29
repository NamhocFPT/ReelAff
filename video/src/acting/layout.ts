/** Chỗ dành cho chữ quanh nhân vật diễn: chữ không đè người dẫn, dấu "?" / Zzz / nốt nhạc
 * không chạm chữ — ở mọi cỡ chữ và vị trí chữ (trên / giữa / dưới). */
import { FLOOR } from "./stages";

/** Khoảng trống tối thiểu giữa chữ và nhân vật / dấu hiệu (đơn vị khung 1080 ngang). */
export const TEXT_GAP = 28;
/** Cỡ nhân vật lớn nhất (đầu cao nhất) — xem ActingScene. */
const FIGURE = 560;
/** Ước lượng bề rộng trung bình một ký tự (tính cả dấu tiếng Việt) theo cỡ chữ, nghiêng về rộng. */
const CHAR_EM = 0.58;
const LINE = 1.2;

export interface Frame {
  width: number;
  height: number;
}

/** Ánh xạ toạ độ SVG của sân khấu (rộng 1080) sang pixel khung hình, giống ActingScene. */
export function stageView({ width, height }: Frame) {
  const vbH = Math.min(1920, (1080 * height) / width);
  const vbY = Math.max(0, Math.min(1920 - vbH, FLOOR + 160 - vbH));
  const scale = width / 1080;
  return { vbY, vbH, scale, toPx: (y: number) => (y - vbY) * scale, toSvg: (px: number) => px / scale + vbY };
}

/** Đỉnh đầu nhân vật (px khung hình) và chân (px). */
export function figureBox(f: Frame) {
  const v = stageView(f);
  return { top: v.toPx(FLOOR + 20 - FIGURE * 1.2), feet: v.toPx(FLOOR + 20) };
}

/** Dấu hiệu quanh đầu (?, Zzz, nốt nhạc...) chỉ được vẽ dưới mức này (toạ độ SVG). */
export function marksCeilingSvg(f: Frame): number {
  return stageView(f).toSvg(figureBox(f).top) - TEXT_GAP;
}

/** Số dòng ước tính của một đoạn chữ ở cỡ `fontSize` trong bề rộng `boxWidth`. */
export function estimateLines(text: string, fontSize: number, boxWidth: number, wordGap = 0): number {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length) return 0;
  let lines = 1;
  let used = 0;
  for (const w of words) {
    const need = w.length * fontSize * CHAR_EM * 1.06 + wordGap; // từ đang đọc phóng to 1.12
    if (used > 0 && used + need > boxWidth) {
      lines += 1;
      used = need;
    } else used += need;
  }
  return lines;
}

export type TextPos = "top" | "middle" | "bottom";

/** Vị trí và cỡ chữ phụ đề cho cảnh có nhân vật diễn: chữ nằm trọn trong vùng trống phía
 * trên đầu (top) hoặc dưới chân (bottom); quá dài thì thu nhỏ chữ, không bao giờ đè lên. */
export function fitSubtitle(text: string, pos: TextPos, fontSize: number, f: Frame, pad: number, wordGap: number) {
  const fig = figureBox(f);
  const gap = TEXT_GAP * (f.width / 1080);
  const boxWidth = f.width - 2 * pad;
  if (f.height / f.width < 1.5) {
    // Khung vuông / ngang: nhân vật chiếm gần hết chiều cao, không còn khoảng trống trên đầu.
    // Chữ nằm ở dải giấy dưới cùng (tối đa 2 dòng, có nền) — xa đầu nên không chạm dấu "?" / Zzz.
    let size = fontSize;
    while (size > fontSize * 0.45 && estimateLines(text, size, boxWidth, wordGap) > 2) size *= 0.94;
    const lines = Math.min(2, estimateLines(text, size, boxWidth, wordGap));
    const bottom = f.height * 0.96;
    return { place: "band" as const, top: bottom - lines * size * LINE, size, lines, bottom, limit: bottom };
  }
  const place = pos === "bottom" ? "bottom" : "top";
  const top = place === "top" ? f.height * 0.2 : fig.feet + gap;
  const limit = place === "top" ? fig.top - gap : f.height * 0.89;
  const room = Math.max(0, limit - top);
  let size = fontSize;
  const min = fontSize * 0.45;
  while (size > min && estimateLines(text, size, boxWidth, wordGap) * size * LINE > room) size *= 0.94;
  const lines = estimateLines(text, size, boxWidth, wordGap);
  return { place: place as "top" | "bottom" | "band", top, size, lines, bottom: top + lines * size * LINE, limit };
}
