"use client";

import { Keyboard, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

export const SHORTCUTS: { keys: string; label: string; href?: string }[] = [
  { keys: "N", label: "Tạo video", href: "/create" },
  { keys: "B", label: "Tạo hàng loạt", href: "/create?source=product&mode=auto&count=batch&step=2" },
  { keys: "H", label: "Về Tổng quan", href: "/" },
  { keys: "V", label: "Kho video", href: "/videos" },
  { keys: "Q", label: "Hàng đợi đăng", href: "/queue" },
  { keys: "/", label: "Tìm sản phẩm Shopee" },
  { keys: "?", label: "Xem bảng phím tắt" },
];
const EDITOR = ["Space: phát / dừng", "← / →: chọn cảnh", "Ctrl+D: nhân bản cảnh", "Delete: xoá cảnh"];

const typing = (el: EventTarget | null) => el instanceof HTMLElement && (["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName) || el.isContentEditable);

/** Phím tắt toàn ứng dụng + bảng hướng dẫn (bấm ?). Không bắt phím khi đang gõ chữ. */
export function Shortcuts() {
  const router = useRouter();
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
      if (e.key === "Escape") return setOpen(false);
      if (e.key === "?") {
        e.preventDefault();
        return setOpen((o) => !o);
      }
      if (e.key === "/") {
        const search = document.querySelector<HTMLInputElement>('input[aria-label="Tìm sản phẩm Shopee"]');
        if (search) {
          e.preventDefault();
          search.focus();
        }
        return;
      }
      if (document.querySelector('[role="dialog"],[role="alertdialog"]')) return;
      const hit = SHORTCUTS.find((s) => s.href && s.keys.toLowerCase() === e.key.toLowerCase());
      if (hit?.href) {
        e.preventDefault();
        router.push(hit.href);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router]);

  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <button type="button" aria-label="Đóng bảng phím tắt" className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
      <div role="dialog" aria-modal="true" aria-label="Phím tắt" className="relative w-full max-w-md space-y-4 rounded-3xl bg-surface p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Keyboard size={18} /> Phím tắt
          </h2>
          <button type="button" aria-label="Đóng" onClick={() => setOpen(false)} className="rounded-full p-1 hover:bg-surface-2">
            <X size={18} />
          </button>
        </div>
        <ul className="space-y-2 text-sm">
          {SHORTCUTS.map((s) => (
            <li key={s.keys} className="flex items-center justify-between">
              <span>{s.label}</span>
              <kbd className="rounded-lg bg-surface-2 px-2 py-0.5 font-mono text-xs">{s.keys}</kbd>
            </li>
          ))}
        </ul>
        <div>
          <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted">Trong trình chỉnh sửa video</p>
          <p className="text-sm text-muted">{EDITOR.join(" · ")}</p>
        </div>
      </div>
    </div>
  );
}
