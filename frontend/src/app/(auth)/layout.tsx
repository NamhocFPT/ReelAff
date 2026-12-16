import type { ReactNode } from "react";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="animate-fade-up w-full max-w-md rounded-[28px] bg-surface p-8 shadow-2xl shadow-black/30">
        <div className="mb-8 flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-2xl bg-primary text-lg font-bold text-on-accent">
            R
          </div>
          <div>
            <p className="font-semibold">ReelAff</p>
            <p className="text-xs text-muted">Reels review sản phẩm Shopee</p>
          </div>
        </div>
        {children}
      </div>
    </main>
  );
}
