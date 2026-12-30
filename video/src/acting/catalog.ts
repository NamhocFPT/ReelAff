/** Danh mục hoạt cảnh (dữ liệu trong catalog.json — backend đọc cùng file để AI / luật chọn). */
import data from "./catalog.json";

export type ActionId = (typeof data.actions)[number]["id"];
export type Motion = "lie" | "run" | "walk" | "lift" | "nibble" | "sip" | "sway" | "breathe" | "jump" | "slump" | "bounce" | "bob" | "type" | "shake";
export type Particles = "none" | "sun_rays" | "zzz" | "sweat" | "sparkles" | "steam" | "question" | "confetti" | "rain" | "notes" | "bubbles" | "coins";

export interface ActionSpec {
  id: string;
  label: string;
  emoji: string;
  pose: string;
  motion: Motion;
  stage: string;
  props: string[];
  /** Trang phục đi kèm hành động (vd. "crown" cho nhà vua) */
  costume?: string;
  particles: Particles;
  emotion: string;
  product?: boolean;
  /** Hợp chuyện nghiêm túc (chiến tranh, lịch sử, sự kiện quốc gia) */
  serious?: boolean;
}

export const ACTIONS = data.actions as ActionSpec[];
export const ACTION_IDS = ACTIONS.map((a) => a.id) as [string, ...string[]];
export const STAGES = data.stages.map((s) => s.id) as [string, ...string[]];
export const STAGE_LABEL: Record<string, string> = Object.fromEntries(data.stages.map((s) => [s.id, s.label]));
export const PROPS = data.props as [string, ...string[]];
export const EMOTIONS = data.emotions as [string, ...string[]];
export const CAMERAS = data.cameras as [string, ...string[]];

export const actionSpec = (id: string): ActionSpec => ACTIONS.find((a) => a.id === id) ?? ACTIONS.find((a) => a.id === "think")!;
