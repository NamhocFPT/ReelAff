import type { Metadata } from "next";
import type { ReactNode } from "react";

import { Sidebar } from "@/components/layout/Sidebar";
import { Topbar } from "@/components/layout/Topbar";

import "./globals.css";

export const metadata: Metadata = {
  title: "ReelAff — Quản lý Reels affiliate",
  description: "Lên ý tưởng, dựng, duyệt và đăng Reels review sản phẩm Shopee",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="vi">
      <body>
        <Sidebar />
        <div className="ml-[260px] min-h-screen">
          <Topbar />
          <main className="p-8">{children}</main>
        </div>
      </body>
    </html>
  );
}
