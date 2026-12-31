/**
 * Lịch "một cây bút" cho kiểu bảng trắng / trắng đen: mỗi lúc chỉ một thay đổi dễ thấy.
 * Vẽ người que trước, rồi lần lượt từng đạo cụ, rồi chữ hiện theo đúng lúc giọng đọc tới từ đó.
 */
export const FIGURE_START = 0.12;
export const FIGURE_DRAW = 1.0;
export const PROP_GAP = 0.38;

export interface BoardSchedule {
  figure: { start: number; end: number };
  props: number[]; // lúc mỗi đạo cụ hiện ra (giây, tính từ đầu cảnh)
  textFrom: number; // chữ không hiện trước lúc này
}

export function boardSchedule(nProps: number, duration: number, continuous = false): BoardSchedule {
  if (continuous) {
    const gap = Math.min(0.2, (duration * 0.35) / Math.max(1, nProps));
    const props = Array.from({ length: nProps }, (_, i) => 0.04 + i * gap);
    return { figure: { start: 0, end: 0 }, props, textFrom: 0 };
  }
  // Cảnh ngắn: rút gọn để mọi thứ kịp hiện trước nửa cảnh
  const k = Math.min(1, (duration * 0.5) / (FIGURE_START + FIGURE_DRAW + nProps * PROP_GAP || 1));
  const fEnd = (FIGURE_START + FIGURE_DRAW) * k;
  const props = Array.from({ length: nProps }, (_, i) => fEnd + (i + 0.3) * PROP_GAP * k);
  return { figure: { start: FIGURE_START * k, end: fEnd }, props, textFrom: fEnd };
}

/** Tiến độ vẽ người que lúc `t` (0..1). */
export function figureReveal(s: BoardSchedule, t: number): number {
  if (s.figure.end <= s.figure.start) return 1;
  return Math.max(0, Math.min(1, (t - s.figure.start) / Math.max(0.01, s.figure.end - s.figure.start)));
}

/** Số từ của câu chữ đã hiện lúc `t`: theo mốc giọng đọc; không có mốc thì chia đều trong cảnh. */
export function wordsShown(text: string, words: { start: number; end: number }[] | null | undefined, t: number, from: number, duration: number): number {
  const n = text.split(/\s+/).filter(Boolean).length;
  if (t < from) return 0;
  if (words?.length) {
    const spoken = words.filter((w) => w.start <= t).length;
    return Math.min(n, Math.max(1, Math.round((spoken / words.length) * n)));
  }
  const span = Math.max(0.5, duration * 0.6 - from);
  return Math.min(n, Math.max(1, Math.ceil(((t - from) / span) * n)));
}
