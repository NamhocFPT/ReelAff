/**
 * DESIGN TOKENS — nguồn duy nhất cho màu, khoảng cách, chữ, bo góc, đổ bóng.
 *
 * Giá trị hiện tại là bản dựng "sales dashboard" sạch, CHƯA đối chiếu được với file Figma
 * "Sales Dashboard (Community)" (cần quyền đọc Figma). Khi có quyền, cập nhật các giá trị
 * đánh dấu `// FIGMA` theo danh sách trong docs/DESIGN.md, rồi đồng bộ sang
 * src/app/globals.css (khối @theme) — 2 nơi phải khớp nhau.
 */
export const tokens = {
  color: {
    primary: "#5D5FEF", // FIGMA: màu nhấn chính (nút, menu đang chọn)
    primarySoft: "#EEF0FF", // FIGMA
    background: "#FAFBFC", // FIGMA: nền trang
    surface: "#FFFFFF", // FIGMA: nền card
    border: "#EDF2F6", // FIGMA
    text: "#151D48", // FIGMA: chữ chính
    textMuted: "#737791", // FIGMA: chữ phụ
    success: "#00B69B", // FIGMA
    warning: "#FF947A", // FIGMA
    danger: "#FA5A7D", // FIGMA
    info: "#3CD856", // FIGMA
    chart: ["#5D5FEF", "#00B69B", "#FF947A", "#FA5A7D", "#3CD856", "#0095FF"], // FIGMA
  },
  kpiTint: {
    pink: "#FFE2E5", // FIGMA
    orange: "#FFF4DE", // FIGMA
    green: "#DCFCE7", // FIGMA
    purple: "#F3E8FF", // FIGMA
  },
  font: {
    family: "'Poppins', 'Inter', 'Segoe UI', system-ui, sans-serif", // FIGMA
    size: { xs: "12px", sm: "14px", md: "16px", lg: "20px", xl: "24px", xxl: "32px" }, // FIGMA
  },
  space: { 1: "4px", 2: "8px", 3: "12px", 4: "16px", 5: "20px", 6: "24px", 8: "32px" }, // FIGMA
  radius: { sm: "8px", md: "12px", lg: "20px" }, // FIGMA
  shadow: { card: "0 4px 20px rgba(238, 238, 238, 0.5)" }, // FIGMA
  layout: { sidebarWidth: "260px", topbarHeight: "88px" }, // FIGMA
} as const;

export type Tokens = typeof tokens;
