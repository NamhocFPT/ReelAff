import type { NextConfig } from "next";

// Frontend gọi /api/* cùng origin; Next chuyển tiếp sang backend FastAPI.
// Nhờ vậy cookie phiên đăng nhập (httpOnly) gắn với localhost:3000, không cần CORS.
// Dùng 127.0.0.1 (không dùng localhost): Node có thể phân giải localhost thành ::1 trong khi uvicorn chỉ nghe IPv4.
const BACKEND_URL = process.env.BACKEND_URL ?? "http://127.0.0.1:8000";

const nextConfig: NextConfig = {
  reactStrictMode: true,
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
