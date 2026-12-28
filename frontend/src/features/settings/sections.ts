/** Nhóm trong trang Cài đặt: tab, mục con (anchor) và từ khoá để tìm. */
export type SettingsTab = "account" | "brand" | "connections" | "publishing" | "video" | "data";

export interface SettingsSection {
  id: string; // anchor, vd "facebook"
  tab: SettingsTab;
  title: string;
  keywords: string;
}

export const TABS: { key: SettingsTab; label: string; hint: string }[] = [
  { key: "account", label: "Tài khoản", hint: "Tên hiển thị, mật khẩu" },
  { key: "brand", label: "Kênh & thương hiệu", hint: "Hồ sơ kênh, Brand DNA, linh vật" },
  { key: "connections", label: "Kết nối", hint: "Fanpage, Shopee, AI (Gemini / Claude)" },
  { key: "publishing", label: "Đăng bài", hint: "Số Reel/ngày, khoảng cách, luật" },
  { key: "video", label: "Video", hint: "Kho cảnh nền Pexels / Pixabay" },
  { key: "data", label: "Dữ liệu", hint: "Nơi lưu, bảo mật khoá" },
];

export const SECTIONS: SettingsSection[] = [
  { id: "profile", tab: "account", title: "Hồ sơ", keywords: "tên hiển thị email tài khoản" },
  { id: "password", tab: "account", title: "Đổi mật khẩu", keywords: "mật khẩu password bảo mật đăng xuất" },
  { id: "channel", tab: "brand", title: "Hồ sơ kênh", keywords: "fanpage giọng văn câu mở đầu câu kết khán giả chủ đề từ cấm giọng đọc độ dài" },
  { id: "brand-dna", tab: "brand", title: "Brand DNA", keywords: "brand dna giọng văn cá tính phân tích bài từ cấm emoji câu mở kêu gọi palette phiên bản" },
  { id: "brand-kit", tab: "brand", title: "Bộ nhận diện", keywords: "linh vật vẹt màu chính màu phụ logo" },
  { id: "facebook", tab: "connections", title: "Fanpage Facebook", keywords: "facebook page token graph api reels đăng" },
  { id: "shopee", tab: "connections", title: "Shopee Affiliate", keywords: "shopee app id secret link tiếp thị hoa hồng sub id" },
  { id: "ai-provider", tab: "connections", title: "AI viết nội dung", keywords: "ai nhà cung cấp gemini claude tự động ý tưởng kịch bản mặc định" },
  { id: "ai-cost", tab: "connections", title: "Chi phí AI", keywords: "chi phí ai ngân sách tiền token sổ budget giới hạn tháng" },
  { id: "claude-desktop", tab: "connections", title: "Claude Desktop (MCP)", keywords: "claude desktop mcp mã truy cập token tự động hoá điều khiển" },
  { id: "gemini", tab: "connections", title: "Gemini (Google AI Studio)", keywords: "gemini google ai studio khoá api miễn phí free" },
  { id: "anthropic", tab: "connections", title: "Claude (Anthropic)", keywords: "claude ai anthropic khoá api ý tưởng kịch bản" },
  { id: "youtube", tab: "connections", title: "YouTube (xu hướng)", keywords: "youtube xu hướng trend thịnh hành data api khoá google cloud" },
  { id: "queue", tab: "publishing", title: "Hàng đợi đăng", keywords: "số reel mỗi ngày khoảng cách giờ tạm dừng lịch" },
  { id: "rules", tab: "publishing", title: "Quy tắc cứng", keywords: "luật bình luận đầu tiên duyệt giới hạn" },
  { id: "pexels", tab: "video", title: "Pexels", keywords: "cảnh nền video ảnh miễn phí stock" },
  { id: "pixabay", tab: "video", title: "Pixabay", keywords: "cảnh nền video ảnh miễn phí stock" },
  { id: "storage", tab: "data", title: "Nơi lưu dữ liệu", keywords: "dữ liệu sao lưu mã hoá khoá máy cục bộ" },
];

/** Anchor cũ / bí danh -> mục mới (giữ các link cũ như /settings#kenh, #ai, #brand, #stock). */
const ALIAS: Record<string, string> = { kenh: "channel", ai: "ai-provider", brand: "brand-kit", stock: "pexels" };

export function resolveSection(hash: string | null | undefined): SettingsSection | undefined {
  const id = (hash ?? "").replace(/^#/, "");
  return SECTIONS.find((s) => s.id === (ALIAS[id] ?? id));
}

export function isTab(v: string | null | undefined): v is SettingsTab {
  return TABS.some((t) => t.key === v);
}

/** Link tới một mục cài đặt: /settings?tab=connections#facebook */
export function settingsHref(sectionId: string): string {
  const s = resolveSection(sectionId);
  return s ? `/settings?tab=${s.tab}#${s.id}` : "/settings";
}

const norm = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();

export function searchSections(q: string): SettingsSection[] {
  const words = norm(q).split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return SECTIONS.filter((s) => {
    const hay = norm(`${s.title} ${s.keywords} ${TABS.find((t) => t.key === s.tab)?.label}`);
    return words.every((w) => hay.includes(w));
  });
}
