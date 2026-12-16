import type { Metadata } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import type { ReactNode } from "react";

import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";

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
    <html lang="vi" className={beVietnam.variable}>
      <body>
        <Sidebar />
        <div className="ml-[100px] min-h-screen">
          <Topbar />
          <main className="px-8 pb-10">{children}</main>
        </div>
      </body>
    </html>
  );
}
