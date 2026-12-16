import type { DashboardData, Idea, Product, SubIdRow, Video } from "./types";

// Dữ liệu mẫu — chỉ dùng khi chưa nối backend (NEXT_PUBLIC_USE_SAMPLE_DATA=1).

export const sampleProducts: Product[] = [
  { id: 1, name: "Máy hút bụi cầm tay mini", price: 289000, commissionRate: 0.08, imageUrl: "", subId: "reel_001", sold30d: 1240 },
  { id: 2, name: "Bình giữ nhiệt 500ml", price: 159000, commissionRate: 0.1, imageUrl: "", subId: "reel_002", sold30d: 3410 },
  { id: 3, name: "Đèn ngủ cảm biến", price: 99000, commissionRate: 0.12, imageUrl: "", subId: "reel_003", sold30d: 860 },
  { id: 4, name: "Kệ để đồ nhà tắm dán tường", price: 129000, commissionRate: 0.09, imageUrl: "", subId: "reel_004", sold30d: 2050 },
];

export const sampleIdeas: Idea[] = [
  { id: 1, productId: 1, productName: "Máy hút bụi cầm tay mini", hook: "Bàn phím của bạn bẩn hơn bồn cầu?", angle: "giải quyết nỗi đau", createdAt: "2026-12-15" },
  { id: 2, productId: 2, productName: "Bình giữ nhiệt 500ml", hook: "Đá vẫn còn sau 24 giờ!", angle: "thử thách", createdAt: "2026-12-15" },
  { id: 3, productId: 3, productName: "Đèn ngủ cảm biến", hook: "Hết vấp chân lúc 2 giờ sáng", angle: "mẹo dùng", createdAt: "2026-12-16" },
];

export const sampleVideos: Video[] = [
  { id: 1, productName: "Máy hút bụi cầm tay mini", title: "Bàn phím bẩn hơn bồn cầu?", voice: "Thùy Dung", durationSec: 28, status: "published", publishedAt: "2026-12-14 19:30", views: 15400 },
  { id: 2, productName: "Bình giữ nhiệt 500ml", title: "Đá còn sau 24h", voice: "Hải Đăng", durationSec: 25, status: "scheduled", scheduledAt: "2026-12-16 20:00" },
  { id: 3, productName: "Đèn ngủ cảm biến", title: "Hết vấp chân lúc 2h sáng", voice: "Thùy Dung", durationSec: 31, status: "pending_review" },
  { id: 4, productName: "Kệ để đồ nhà tắm", title: "Nhà tắm gọn trong 5 phút", voice: "Hải Đăng", durationSec: 27, status: "pending_review" },
  { id: 5, productName: "Bình giữ nhiệt 500ml", title: "3 mẹo giữ nhiệt", voice: "Thùy Dung", durationSec: 30, status: "rendering" },
];

export const sampleSubIds: SubIdRow[] = [
  { subId: "reel_001", videoTitle: "Bàn phím bẩn hơn bồn cầu?", clicks: 820, orders: 41, commission: 948000 },
  { subId: "reel_002", videoTitle: "Đá còn sau 24h", clicks: 610, orders: 37, commission: 588000 },
  { subId: "reel_004", videoTitle: "Nhà tắm gọn trong 5 phút", clicks: 300, orders: 12, commission: 140000 },
];

export const sampleDashboard: DashboardData = {
  kpis: [
    { label: "Hoa hồng tháng này", value: "1.676.000 ₫", delta: "+12% so với tháng trước", tone: "pink" },
    { label: "Đơn hàng", value: "90", delta: "+8% so với tháng trước", tone: "orange" },
    { label: "Lượt click link", value: "1.730", delta: "+5% so với tháng trước", tone: "green" },
    { label: "Reels đã đăng", value: "24", delta: "Tối đa 2/ngày", tone: "purple" },
  ],
  daily: [
    { day: "T2", clicks: 210, orders: 9, commission: 180000 },
    { day: "T3", clicks: 260, orders: 13, commission: 240000 },
    { day: "T4", clicks: 190, orders: 8, commission: 150000 },
    { day: "T5", clicks: 320, orders: 17, commission: 330000 },
    { day: "T6", clicks: 280, orders: 14, commission: 270000 },
    { day: "T7", clicks: 260, orders: 15, commission: 290000 },
    { day: "CN", clicks: 210, orders: 14, commission: 216000 },
  ],
  topSubIds: sampleSubIds,
  pendingReview: 2,
};
