/**
 * DESIGN TOKENS — nguồn duy nhất cho màu, khoảng cách, chữ, bo góc, đổ bóng.
 *
 * Theo Figma "Sales Dashboard (Community)" (giao diện tối, khung 1600×1200).
 * - `// FIGMA` : giá trị chính xác lấy từ khung "Typo" của file Figma.
 * - `// ƯỚC LƯỢNG`: đọc từ ảnh chụp thiết kế, chưa phải token chính thức — kiểm lại khi có Dev Mode.
 * Phải khớp với khối @theme trong src/app/globals.css. Xem docs/DESIGN.md.
 */
export const tokens = {
  color: {
    background: "#161717", // FIGMA Chinese Black: nền trang + sidebar
    surface: "#242424", // FIGMA Raisin Black: nền card
    surface2: "#2B2C2C", // FIGMA Charleston Green: ô nhập, bề mặt phụ, viền
    primary: "#FAD85D", // FIGMA Naples Yellow: nút chính, vùng chọn lịch
    text: "#FFFFFF", // FIGMA White
    textMuted: "#8A8A8A", // ƯỚC LƯỢNG: chữ phụ
    onAccent: "#161717", // chữ trên nền màu sáng (nút vàng, thẻ KPI)
    mint: "#1CE8C4", // ƯỚC LƯỢNG: thẻ KPI, đường biểu đồ nét đứt
    lilac: "#F3A6F7", // ƯỚC LƯỢNG: thẻ KPI
    violet: "#7B6CF6", // ƯỚC LƯỢNG: đường biểu đồ chính, trạng thái "Paid"
    amber: "#F7B84B", // ƯỚC LƯỢNG: trạng thái "Shipped"
    green: "#4ADE80", // ƯỚC LƯỢNG: trạng thái "Delivered"
    danger: "#FF6B81", // ƯỚC LƯỢNG: lỗi / từ chối
    chart: ["#7B6CF6", "#1CE8C4", "#FAD85D", "#F3A6F7", "#4ADE80", "#F7B84B"], // ƯỚC LƯỢNG
  },
  font: {
    // Figma dùng Poppins; Poppins thiếu glyph tiếng Việt (ệ, ữ, ở...) nên dùng Be Vietnam Pro
    // (cùng phong cách hình học, đủ dấu tiếng Việt) — xem docs/DESIGN.md.
    family: "var(--font-be-vietnam), 'Poppins', 'Segoe UI', system-ui, sans-serif",
    size: { xs: "12px", sm: "14px", md: "16px", lg: "20px", xl: "24px", xxl: "32px" }, // ƯỚC LƯỢNG
  },
  space: { 1: "4px", 2: "8px", 3: "12px", 4: "16px", 5: "20px", 6: "24px", 8: "32px" },
  radius: { sm: "12px", md: "16px", lg: "24px", pill: "999px" }, // ƯỚC LƯỢNG: card ~24px
  layout: { sidebarWidth: "100px", topbarHeight: "96px", rightPanelWidth: "340px" }, // ƯỚC LƯỢNG
} as const;

export type Tokens = typeof tokens;
