import type { ReactNode } from "react";

import { BrandMark } from "@/components/ui/BrandMark";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="animate-fade-up w-full max-w-md rounded-[28px] bg-surface p-8 shadow-2xl shadow-black/30">
        <div className="mb-8 flex items-center gap-3">
          <BrandMark size={48} />
          <div>
            <p className="text-lg font-bold tracking-tight">ReelAff</p>
            <p className="text-xs text-muted">Reels review sản phẩm Shopee</p>
          </div>
        </div>
        {children}
      </div>
    </main>
  );
}
