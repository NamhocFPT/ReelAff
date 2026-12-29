/**
 * Đặt âm thanh hiệu ứng theo câu chuyện, không phải mỗi lần chuyển cảnh: tiếng vút khi chuyển
 * cảnh có hiệu ứng, tiếng "bóp" khi bật nhảy / mở quà, tiếng "ting" khi ăn mừng / tiết kiệm được,
 * tiếng bút khi vẽ bảng trắng, tiếng "tách" khi đạo cụ hiện ra. Rơi vào lúc đang đọc -> nhỏ lại.
 */
import { boardSchedule, FIGURE_DRAW } from "./board";
import { actionSpec } from "./catalog";

export const SFX_KINDS = ["whoosh", "pop", "ding", "pen", "tap"] as const;
export type SfxKind = (typeof SFX_KINDS)[number];

export interface SfxCue {
  kind: SfxKind;
  at: number; // giây, tính từ đầu video
  volume: number;
}

interface CueScene {
  start: number;
  duration: number;
  transition?: string | null;
  acting?: { action: string; props?: string[] | null } | null;
  words?: { start: number; end: number }[] | null;
}

const BASE: Record<SfxKind, number> = { whoosh: 0.22, pop: 0.3, ding: 0.26, pen: 0.2, tap: 0.22 };
const POP = new Set(["surprised", "celebrate", "unbox", "hold_product"]);
const DING = new Set(["celebrate", "save_money"]);

export function sfxCues(scenes: CueScene[], look: string): SfxCue[] {
  const raw: { kind: SfxKind; at: number; scene: CueScene }[] = [];
  const board = look === "whiteboard" || look === "mono";
  scenes.forEach((s, i) => {
    if (i > 0 && s.transition && s.transition !== "cut") raw.push({ kind: "whoosh", at: s.start, scene: s });
    if (!s.acting) return;
    const spec = actionSpec(s.acting.action);
    if (board) {
      const props = s.acting.props?.length ? s.acting.props : spec.props;
      const sch = boardSchedule(props.length, s.duration);
      if (look === "whiteboard" && sch.figure.end - sch.figure.start > FIGURE_DRAW * 0.4) raw.push({ kind: "pen", at: s.start + sch.figure.start, scene: s });
      sch.props.forEach((p) => raw.push({ kind: "tap", at: s.start + p, scene: s }));
    }
    if (POP.has(spec.id)) raw.push({ kind: "pop", at: s.start + Math.min(0.45, s.duration / 3), scene: s });
    if (DING.has(spec.id)) raw.push({ kind: "ding", at: s.start + Math.min(0.8, s.duration / 2), scene: s });
  });
  raw.sort((a, b) => a.at - b.at);
  const out: SfxCue[] = [];
  for (const c of raw) {
    const prev = out[out.length - 1];
    if (prev && c.at - prev.at < 0.25) continue; // không chồng tiếng
    const local = c.at - c.scene.start;
    const speaking = (c.scene.words ?? []).some((w) => local >= w.start && local < w.end);
    out.push({ kind: c.kind, at: Math.round(c.at * 100) / 100, volume: Math.round(BASE[c.kind] * (speaking ? 0.6 : 1) * 100) / 100 });
  }
  return out;
}

export type DuckScene = { start: number; end: number; audio?: string | null; words?: { start: number; end: number }[] | null };

/** Khoảng có giọng đọc (giây tuyệt đối): theo phụ đề từng chữ nếu có, không thì cả cảnh có file giọng. */
export function voiceSpans(scenes: DuckScene[]): [number, number][] {
  const out: [number, number][] = [];
  for (const s of scenes) {
    if (s.words?.length) out.push([s.start + s.words[0].start, s.start + s.words[s.words.length - 1].end]);
    else if (s.audio) out.push([s.start, s.end]);
  }
  return out;
}

/** Nhạc nền vào dần đầu video (0.6 giây) và nhỏ dần hết ở cuối (1.5 giây). */
export function musicFade(t: number, total: number, fadeIn = 0.6, fadeOut = 1.5): number {
  if (total <= 0) return 0;
  const a = Math.min(1, Math.max(0, t / fadeIn));
  const b = Math.min(1, Math.max(0, (total - t) / fadeOut));
  return Math.min(a, b);
}

/** Hệ số âm lượng nhạc nền: nhỏ lại (0.4) khi có lời, lên dần trong 0.3 giây quanh chỗ nói. */
export function duckGain(spans: [number, number][], t: number, low = 0.4, ramp = 0.3): number {
  let g = 1;
  for (const [a, b] of spans) {
    if (t >= a && t <= b) return low;
    const d = t < a ? a - t : t - b;
    if (d < ramp) g = Math.min(g, low + (1 - low) * (d / ramp));
  }
  return g;
}
