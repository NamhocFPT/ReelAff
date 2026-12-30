import type { SceneInput } from "@video/templates/ReviewNhanh/schema";

import type { MascotPose, SceneTemplate } from "@/lib/types";

/** Ảnh sản phẩm mẫu (vẽ bằng SVG, không dùng ảnh thật) cho phần xem trước. */
export const SAMPLE_IMAGE =
  "data:image/svg+xml;utf8," +
  encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="800" viewBox="0 0 800 800">
      <rect width="800" height="800" fill="#F4F1EA"/>
      <rect x="320" y="170" width="160" height="70" rx="16" fill="#5B5B66"/>
      <rect x="290" y="230" width="220" height="420" rx="40" fill="#2A9D8F"/>
      <rect x="320" y="300" width="40" height="280" rx="20" fill="#ffffff" opacity="0.35"/>
    </svg>`,
  );

export const SAMPLES: Record<SceneTemplate, { caption: string; narration: string; bullets?: string[]; icon?: string }> = {
  hook: { caption: "Đá còn sau 24 giờ?", narration: "Đá vẫn còn sau hai mươi bốn giờ?" },
  van_de: { caption: "Nước nóng hết", narration: "Mang nước đi làm, tới nơi đã nóng hết.", icon: "😩" },
  san_pham: { caption: "Hai lớp thép", narration: "Bình này hai lớp thép, giữ lạnh rất lâu." },
  so_sanh: {
    caption: "Trước và sau",
    narration: "Trước thì nước nóng, giờ vẫn còn đá.",
    bullets: ["Nước nóng sau 2 giờ", "Vẫn còn đá buổi tối"],
  },
  diem_noi_bat: {
    caption: "Vì sao mình thích",
    narration: "Gọn nhẹ, nắp khoá chặt, dễ rửa.",
    bullets: ["Gọn nhẹ", "Nắp khoá chặt", "Dễ rửa"],
  },
  cta: { caption: "Link ở bình luận đầu tiên 👇", narration: "Link mình để ở bình luận đầu tiên nhé!" },
  classic: { caption: "Bình giữ nhiệt 500ml", narration: "Một bình nhỏ gọn cho cả ngày." },
  talk: { caption: "Vẹt biết hết nè!", narration: "Vẹt biết hết nè! Hôm nay Vẹt kể bạn nghe." },
  dialogue: { caption: "Vẹt ơi, sao vậy?", narration: "Vẹt ơi, sao lá cây màu xanh vậy?" },
  list_tips: { caption: "Đặt báo thức", narration: "Mẹo một: đặt báo thức.", bullets: ["Đặt báo thức sau 20 phút"] },
  fact_card: { caption: "là đủ để tỉnh táo", narration: "Hai mươi phút là đủ.", bullets: ["20 phút"] },
  qanda: { caption: "Ngủ lâu có sao không?", narration: "Ngủ trưa lâu có sao không?" },
  story: { caption: "Hôm qua Vẹt ngủ quên", narration: "Hôm qua Vẹt ngủ quên cả buổi chiều." },
  cast: { caption: "Ai mở cánh cửa này?", narration: "Ai đã mở cánh cửa này trước chúng ta?" },
};

export function sampleScene(
  template: SceneTemplate,
  over: { caption?: string; bullets?: string[]; pose?: MascotPose | null } = {},
): SceneInput {
  const s = SAMPLES[template];
  return {
    template,
    caption: over.caption ?? s.caption,
    narration: s.narration,
    bullets: over.bullets ?? s.bullets ?? null,
    icon: s.icon ?? null,
    asset: s.icon ? "icon" : "product",
    pose: over.pose ?? null,
    duration: 4,
  };
}
