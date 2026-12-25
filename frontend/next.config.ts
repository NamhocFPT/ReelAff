import path from "node:path";

import type { NextConfig } from "next";

// Frontend gọi /api/* cùng origin; Next chuyển tiếp sang backend FastAPI.
// Nhờ vậy cookie phiên đăng nhập (httpOnly) gắn với localhost:3000, không cần CORS.
// Dùng 127.0.0.1 (không dùng localhost): Node có thể phân giải localhost thành ::1 trong khi uvicorn chỉ nghe IPv4.
const BACKEND_URL = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";

// Mẫu cảnh + linh vật dùng chung với ../video (Remotion). Các thư viện chạy trong trình duyệt
// phải là MỘT bản duy nhất (của frontend), nếu không Remotion Player / React sẽ lỗi context.
const ROOT = path.resolve(__dirname, "..");
const shared = {
  react: "./node_modules/react",
  "react-dom": "./node_modules/react-dom",
  remotion: "./node_modules/remotion",
  zod: "./node_modules/zod",
};

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Tắt bong bóng "N" của Next khi chạy dev: nó đè lên nút/nội dung góc phải dưới.
  devIndicators: false,
  // Tải video mẫu lên (tới 200 MB) có thể lâu hơn 30 giây mặc định của proxy /api → nới ra 10 phút.
  // Các việc AI dài khác đã chạy nền (/api/tasks) nên không phụ thuộc giới hạn này.
  experimental: { proxyTimeout: 600_000 },
  outputFileTracingRoot: ROOT,
  turbopack: { root: ROOT, resolveAlias: shared },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` }];
  },
  images: {
    // Ảnh sản phẩm Shopee (CDN chính thức)
    remotePatterns: [
      { protocol: "https", hostname: "**.susercontent.com" },
      { protocol: "https", hostname: "cf.shopee.vn" },
    ],
  },
};

export default nextConfig;
