import type { CharacterInput } from "@/lib/types";

/** Mẫu người que gốc của app: bấm một lần là có nhân vật (tóc, phụ kiện, trang phục, màu khác nhau
 *  để dễ phân biệt khi đứng chung khung). Giọng để trống: gán theo từng chuỗi. */
export type StickPreset = CharacterInput & { key: string; role: string };

const base = { species: "stickman" as const, personality: "", catchphrase: "", voice: "", expression: "happy" as const };

export const STICK_PRESETS: StickPreset[] = [
  { ...base, key: "teo", role: "Cậu bé tò mò", name: "Tèo", hair: "spiky", accessory: "none", outfit: "tshirt", color: "#1F2937", accent: "#6B4423", outfit_color: "#F97316", expression: "cheeky" },
  { ...base, key: "mai", role: "Cô bạn nhanh nhẹn", name: "Mai", hair: "long", accessory: "bow", outfit: "none", color: "#1F2937", accent: "#9A3412", outfit_color: "#EC4899" },
  { ...base, key: "bin", role: "Bạn thân hay đùa", name: "Bin", hair: "short", accessory: "cap", outfit: "hoodie", color: "#1F2937", accent: "#4B3621", outfit_color: "#22C55E", expression: "excited" },
  { ...base, key: "na", role: "Cô bé ham học", name: "Na", hair: "curly", accessory: "glasses", outfit: "none", color: "#1F2937", accent: "#1F2937", outfit_color: "#8B5CF6", expression: "calm" },
  { ...base, key: "ong", role: "Ông kể chuyện xưa", name: "Ông Ba", hair: "none", accessory: "hat", outfit: "none", color: "#374151", accent: "#A16207", outfit_color: "#A16207", expression: "calm" },
  { ...base, key: "ba", role: "Bà hiền hậu", name: "Bà Tư", hair: "bun", accessory: "scarf", outfit: "none", color: "#374151", accent: "#D1D5DB", outfit_color: "#B45309", expression: "calm" },
  { ...base, key: "thay", role: "Thầy giáo", name: "Thầy Minh", hair: "short", accessory: "glasses", outfit: "suit", color: "#111827", accent: "#374151", outfit_color: "#1E3A8A", expression: "calm" },
  { ...base, key: "dau", role: "Đầu bếp", name: "Chú Sáu", hair: "short", accessory: "none", outfit: "apron", color: "#1F2937", accent: "#4B3621", outfit_color: "#F87171" },
  { ...base, key: "the_thao", role: "Người tập thể thao", name: "Hùng", hair: "spiky", accessory: "headphones", outfit: "sport", color: "#111827", accent: "#0EA5E9", outfit_color: "#0EA5E9", expression: "excited" },
  { ...base, key: "lan", role: "Cô làm văn phòng", name: "Chị Lan", hair: "bun", accessory: "glasses", outfit: "suit", color: "#1F2937", accent: "#57534E", outfit_color: "#334155" },
];

/** Tên chưa trùng trong Xưởng: "Tèo", rồi "Tèo 2", "Tèo 3"… */
export function freeName(name: string, taken: string[]): string {
  const used = new Set(taken.map((x) => x.trim().toLowerCase()));
  if (!used.has(name.toLowerCase())) return name;
  for (let i = 2; ; i++) if (!used.has(`${name} ${i}`.toLowerCase())) return `${name} ${i}`;
}

export function presetInput(p: StickPreset, taken: string[]): CharacterInput {
  const c: Partial<StickPreset> = { ...p };
  delete c.key;
  delete c.role;
  return { ...(c as CharacterInput), name: freeName(p.name, taken), personality: p.role };
}
