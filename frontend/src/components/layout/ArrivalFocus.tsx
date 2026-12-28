"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { useEffect } from "react";

/**
 * Mở trang từ thông báo tác vụ (`?from=task`): chờ mục kết quả (`[data-arrival-target]`) hiện ra,
 * (ưu tiên `="primary"`, vd nội dung vừa xoay mới) cuộn tới và tô sáng nó — người dùng không phải tự tìm trong danh sách.
 */
export function ArrivalFocus() {
  const params = useSearchParams();
  const path = usePathname();
  const fromTask = params.get("from") === "task";
  useEffect(() => {
    if (!fromTask) return;
    let done = false;
    let fallback = false; // chờ một chút cho mục "primary" (kết quả vừa nạp) trước khi chọn mục thường
    const hit = () => {
      if (done) return true;
      const el =
        document.querySelector<HTMLElement>('[data-arrival-target="primary"]') ??
        (fallback ? document.querySelector<HTMLElement>("[data-arrival-target]") : null);
      if (!el) return false;
      done = true;
      el.scrollIntoView({ behavior: "smooth", block: "start" });
      el.classList.remove("arrival-flash");
      void el.offsetWidth;
      el.classList.add("arrival-flash");
      return true;
    };
    if (hit()) return;
    const obs = new MutationObserver(() => hit() && obs.disconnect());
    obs.observe(document.body, { childList: true, subtree: true });
    const soft = setTimeout(() => {
      fallback = true;
      if (hit()) obs.disconnect();
    }, 1500);
    const stop = setTimeout(() => obs.disconnect(), 8000);
    return () => {
      obs.disconnect();
      clearTimeout(soft);
      clearTimeout(stop);
    };
  }, [fromTask, path, params]);
  return null;
}
