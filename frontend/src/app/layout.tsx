import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import type { ReactNode } from "react";

import { THEME_INIT } from "@/components/layout/theme-constants";

import "./globals.css";

// Figma dùng Poppins; Be Vietnam Pro cùng phong cách và đủ dấu tiếng Việt (xem docs/DESIGN.md).
const beVietnam = Be_Vietnam_Pro({
  subsets: ["latin", "vietnamese"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-be-vietnam",
  display: "swap",
});

export const metadata: Metadata = {
  title: "ReelAff — Quản lý Reels affiliate",
  description: "Lên ý tưởng, dựng, duyệt và đăng Reels review sản phẩm Shopee",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    // suppressHydrationWarning: tiện ích trình duyệt (vd. con trỏ của trình duyệt nhúng, dịch trang, quản lý mật khẩu)
    // có thể chèn thuộc tính vào <html>/<body> trước khi React chạy → cảnh báo hydration giả.
    // Chỉ bỏ qua khác biệt thuộc tính của đúng 2 thẻ này, không ảnh hưởng các thành phần con.
    <html lang="vi" className={beVietnam.variable} suppressHydrationWarning>
      <head>
        {/* Đặt giao diện sáng/tối trước khi vẽ để không nháy màu */}
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT }} />
      </head>
      <body suppressHydrationWarning>{children}</body>
    </html>
  );
}
