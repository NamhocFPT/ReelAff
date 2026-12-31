import type { MascotPose, SceneRole, SceneStatus, SceneTemplate } from "@/lib/types";

export const SCENE_STATUS: Record<SceneStatus, { label: string; tone: string; step?: number }> = {
  draft: { label: "Bản nháp", tone: "text-muted" },
  queued: { label: "Đang chờ", tone: "text-violet", step: 0 },
  generating_voice: { label: "Đang tạo giọng", tone: "text-amber", step: 1 },
  generating_subtitles: { label: "Đang tạo phụ đề", tone: "text-amber", step: 2 },
  rendering: { label: "Đang dựng ảnh", tone: "text-amber", step: 3 },
  done: { label: "Xong", tone: "text-green" },
  failed: { label: "Lỗi", tone: "text-danger" },
};

export const ROLE_LABEL: Record<SceneRole, string> = {
  hook: "Mở đầu",
  problem: "Vấn đề",
  product: "Sản phẩm",
  proof: "Kết quả",
  cta: "Kêu gọi",
};

export const BUSY: SceneStatus[] = ["queued", "generating_voice", "generating_subtitles", "rendering"];
export const isBusy = (s: SceneStatus) => BUSY.includes(s);

export const TEMPLATES: { id: SceneTemplate; label: string; hint: string }[] = [
  { id: "hook", label: "Mở đầu", hint: "Câu hỏi chữ to + vẹt ngạc nhiên" },
  { id: "van_de", label: "Vấn đề", hint: "Biểu tượng cảm xúc + vẹt suy nghĩ" },
  { id: "san_pham", label: "Sản phẩm", hint: "Ảnh sản phẩm phóng to, giá bán" },
  { id: "so_sanh", label: "So sánh", hint: "Hai cột Trước / Sau" },
  { id: "diem_noi_bat", label: "Điểm nổi bật", hint: "3 gạch đầu dòng hiện lần lượt" },
  { id: "cta", label: "Kêu gọi", hint: "Vẹt chỉ xuống: link ở bình luận đầu tiên" },
  { id: "talk", label: "Vẹt nói", hint: "Vẹt nói với người xem, chữ to" },
  { id: "dialogue", label: "Thoại", hint: "Hai nhân vật nói qua lại, bong bóng lời" },
  { id: "list_tips", label: "Mẹo đánh số", hint: "Số thứ tự to + nội dung mẹo" },
  { id: "fact_card", label: "Thẻ sự thật", hint: "Một con số / sự thật thật to" },
  { id: "qanda", label: "Hỏi – đáp", hint: "Thẻ câu hỏi + vẹt suy nghĩ" },
  { id: "story", label: "Kể chuyện", hint: "Nhân vật trong bối cảnh + dải tiêu đề" },
  { id: "cast", label: "Truyện (cả dàn nhân vật)", hint: "Mọi nhân vật trên sân khấu, chỉ người nói cử động miệng" },
  { id: "classic", label: "Cổ điển", hint: "Một hình ở giữa (kiểu cũ)" },
];
/** Mẫu cần sản phẩm: không dùng cho video nội dung tự do. */
export const PRODUCT_ONLY: SceneTemplate[] = ["san_pham", "cta"];
export const TEMPLATE_LABEL = Object.fromEntries(TEMPLATES.map((t) => [t.id, t.label])) as Record<SceneTemplate, string>;

export const POSE_LABEL: Record<MascotPose, string> = {
  idle: "Đứng yên",
  wave: "Vẫy cánh chào",
  point_left: "Chỉ sang trái",
  point_right: "Chỉ sang phải",
  point_down: "Chỉ xuống",
  wing_up: "Giơ cánh",
  surprised: "Ngạc nhiên",
  thinking: "Suy nghĩ",
  two_hands_up: "Giơ cả hai tay",
  thumbs_up: "Giơ ngón cái / đồng ý",
  hands_hips: "Chống nạnh tự tin",
  crossed_arms: "Khoanh tay",
  bow: "Cúi chào / cảm ơn",
  shrug: "Nhún vai thắc mắc",
  present: "Mở tay giới thiệu",
  lean_forward: "Nghiêng người nhấn mạnh",
  cheer: "Nhảy ăn mừng",
  walk: "Đang bước đi",
};
export const PARROT_POSES: MascotPose[] = ["idle", "wave", "point_left", "point_right", "point_down", "wing_up", "surprised", "thinking"];
export const STICKMAN_POSES: MascotPose[] = [
  "idle",
  "wave",
  "point_left",
  "point_right",
  "point_down",
  "wing_up",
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
  "surprised",
  "thinking",
];
export const DEFAULT_POSE: Record<SceneTemplate, MascotPose> = {
  classic: "idle",
  hook: "surprised",
  van_de: "thinking",
  san_pham: "point_left",
  so_sanh: "point_right",
  diem_noi_bat: "wing_up",
  cta: "point_down",
  talk: "wave",
  dialogue: "idle",
  list_tips: "wing_up",
  fact_card: "point_left",
  qanda: "thinking",
  story: "idle",
  cast: "idle",
};
/** Số ô gạch đầu dòng mỗi mẫu cần (0 = không dùng). */
export const BULLET_SLOTS: Partial<Record<SceneTemplate, { count: number; labels: string[] }>> = {
  so_sanh: { count: 2, labels: ["Trước", "Sau"] },
  diem_noi_bat: { count: 3, labels: ["Ý 1", "Ý 2", "Ý 3"] },
  list_tips: { count: 1, labels: ["Nội dung mẹo"] },
  fact_card: { count: 1, labels: ["Con số / sự thật"] },
};

export const SETTING_COLORS: Record<string, [string, string]> = {
  studio: ["#2BB673", "#111827"],
  living_room: ["#F3E3C9", "#D9645B"],
  kitchen: ["#EAF4F0", "#7A8B95"],
  office: ["#DDE6EE", "#56626E"],
  outdoor: ["#6EC6FF", "#5DA84D"],
  classroom: ["#2F5D50", "#C79A6B"],
  shop: ["#FFF6E5", "#A47148"],
};

export const isStickman = (species?: string | null) => species === "stickman";

export const hostDisplayName = (hostName?: string, hostSpecies?: string) =>
  hostName?.trim() || (isStickman(hostSpecies) ? "Người que" : "Vẹt");

const STICK_POSES: Partial<Record<MascotPose, string>> = {
  wave: "Vẫy tay chào",
  wing_up: "Giơ một tay",
  thinking: "Gãi đầu suy nghĩ",
};

export function posesFor(hostSpecies?: string): MascotPose[] {
  return isStickman(hostSpecies) ? STICKMAN_POSES : PARROT_POSES;
}

export function poseLabel(pose: MascotPose, hostSpecies?: string): string {
  return (isStickman(hostSpecies) ? STICK_POSES[pose] : undefined) ?? POSE_LABEL[pose];
}

export function templateInfo(
  id: SceneTemplate,
  hostName?: string,
  hostSpecies?: string,
): { label: string; hint: string } {
  const base = TEMPLATES.find((t) => t.id === id) ?? { id, label: TEMPLATE_LABEL[id], hint: "" };
  if (!hostSpecies || hostSpecies === "parrot") return { label: base.label, hint: base.hint };
  const who = isStickman(hostSpecies) ? "Người que" : hostDisplayName(hostName, hostSpecies);
  switch (id) {
    case "talk":
      return { label: `${who} nói`, hint: `${who} nói với người xem, chữ to` };
    case "hook":
      return { label: base.label, hint: `Câu hỏi chữ to + ${who.toLowerCase()} ngạc nhiên` };
    case "van_de":
      return { label: base.label, hint: `Biểu tượng cảm xúc + ${who.toLowerCase()} suy nghĩ` };
    case "cta":
      return { label: base.label, hint: `${who} chỉ xuống: link ở bình luận đầu tiên` };
    case "qanda":
      return { label: base.label, hint: `Thẻ câu hỏi + ${who.toLowerCase()} suy nghĩ` };
    default:
      return { label: base.label, hint: base.hint };
  }
}
