import { Bell, Search } from "lucide-react";

export function Topbar() {
  return (
    <header className="flex h-[88px] items-center justify-between gap-6 border-b border-border bg-surface px-8">
      <label className="flex w-full max-w-md items-center gap-2 rounded-xl bg-background px-4 py-3 text-sm text-muted">
        <Search size={18} />
        <input
          className="w-full bg-transparent outline-none placeholder:text-muted"
          placeholder="Tìm sản phẩm, video, Sub ID..."
        />
      </label>
      <div className="flex items-center gap-5">
        <button aria-label="Thông báo" className="rounded-lg bg-tint-orange p-2 text-warning">
          <Bell size={20} />
        </button>
        <div className="flex items-center gap-3">
          <div className="size-10 rounded-lg bg-primary-soft" />
          <div className="text-sm">
            <p className="font-medium">Fanpage của tôi</p>
            <p className="text-xs text-muted">Quản trị</p>
          </div>
        </div>
      </div>
    </header>
  );
}
