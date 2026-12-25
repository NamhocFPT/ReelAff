/**
 * DESIGN TOKENS — nguồn duy nhất cho màu, khoảng cách, chữ, bo góc, đổ bóng.
 *
 * Phong cách 2026-12-25: bảng điều khiển kiểu "analytics" (thẻ bo 24px, đổ bóng nhẹ, xanh dương chủ đạo,
 * menu chia nhóm) — tự dựng lại, chỉ lấy cảm hứng bố cục, không chép mã / hình. Xem docs/DESIGN.md.
 *
 * Có 2 giao diện: tối (mặc định) và sáng. Giá trị thật nằm ở biến CSS trong src/app/globals.css
 * (`:root` = tối, `[data-theme="light"]` = sáng); `color` dưới đây trỏ tới các biến đó để biểu đồ
 * (recharts / SVG) tự đổi theo giao diện. `palette` giữ giá trị hex để tham chiếu và kiểm tra tương phản.
 */
const v = (name: string) => `var(--c-${name})`;

export const palette = {
  dark: {
    background: "#0E1525",
    surface: "#172036",
    surface2: "#212C45",
    border: "#26324D",
    primary: "#4DB5FF",
    text: "#E8EEF7",
    textMuted: "#96A3BA",
    onAccent: "#06121F",
    mint: "#2DD4BF",
    lilac: "#E79CF0",
    violet: "#9B8AFB",
    amber: "#F7B84B",
    green: "#4ADE80",
    danger: "#FF6B81",
  },
  light: {
    background: "#F4F7FB",
    surface: "#FFFFFF",
    surface2: "#EEF2F8",
    border: "#E3E9F1",
    primary: "#0F63B5", // chữ trắng ≥ 4.5:1; chữ màu trên nền nhạt /15 ≥ 4.5:1
    text: "#111C2D",
    textMuted: "#5E6E82",
    onAccent: "#FFFFFF",
    mint: "#08665C",
    lilac: "#9230A6",
    violet: "#5638D4",
    amber: "#7A4F00",
    green: "#06724D",
    danger: "#B92849",
  },
} as const;

export const tokens = {
  color: {
    background: v("background"),
    surface: v("surface"),
    surface2: v("surface-2"),
    border: v("border"),
    primary: v("primary"),
    text: v("text"),
    textMuted: v("muted"),
    onAccent: v("on-accent"),
    mint: v("mint"),
    lilac: v("lilac"),
    violet: v("violet"),
    amber: v("amber"),
    green: v("green"),
    danger: v("danger"),
    chart: [v("primary"), v("violet"), v("mint"), v("amber"), v("lilac"), v("green")],
  },
  font: {
    // Be Vietnam Pro (next/font, subset vietnamese) — đủ dấu tiếng Việt.
    family: "var(--font-be-vietnam), 'Poppins', 'Segoe UI', system-ui, sans-serif",
    size: { xs: "12px", sm: "14px", md: "16px", lg: "18px", xl: "24px", xxl: "30px" },
  },
  space: { 1: "4px", 2: "8px", 3: "12px", 4: "16px", 5: "20px", 6: "24px", 8: "32px" },
  radius: { sm: "12px", md: "16px", lg: "24px", pill: "999px" },
  shadow: { card: "var(--c-shadow-card)" },
  layout: { sidebarWidth: "264px", sidebarCollapsed: "88px", topbarHeight: "72px" },
} as const;

export type Tokens = typeof tokens;
