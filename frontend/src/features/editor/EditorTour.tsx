"use client";

import { X } from "lucide-react";
import { useCallback, useEffect, useState, useSyncExternalStore } from "react";

export const TOUR_KEY = "reelaff.editor.tour.v1";

export const TOUR_STEPS: { target: string; title: string; body: string }[] = [
  {
    target: "player",
    title: "Xem trước",
    body: "Video hiện ngay ở đây khi bạn sửa. Phím Space để phát / dừng, ←/→ để chọn cảnh.",
  },
  {
    target: "inspector",
    title: "Chỉnh cảnh đang chọn",
    body: "Sửa chữ trên màn hình, lời đọc, tư thế, thời lượng, ảnh nền, chuyển cảnh và kiểu phụ đề của cảnh.",
  },
  {
    target: "ai",
    title: "Nhờ AI sửa",
    body: "Gõ như nói chuyện: “làm câu mở mạnh hơn”, “rút gọn còn 30 giây”. Luôn xem trước rồi mới Áp dụng.",
  },
  {
    target: "timeline",
    title: "Dòng thời gian",
    body: "Bấm để chọn cảnh, kéo để đổi thứ tự, phóng to để chỉnh chính xác. Nhạc nền chỉnh ở đây.",
  },
  {
    target: "advanced",
    title: "Nâng cao",
    body: "Công cụ ít dùng được gom ở đây: kiểu chữ chi tiết, sửa phụ đề từng chữ, cắt một đoạn giữa cảnh.",
  },
  {
    target: "rebuild",
    title: "Lưu & dựng lại",
    body: "Sửa xong bấm nút này: chỉ cảnh đã đổi được tạo lại. Video quay về Chờ duyệt, không tự đăng. Ctrl+Z để hoàn tác.",
  },
];

const subscribe = (cb: () => void) => {
  window.addEventListener("reelaff-tour", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("reelaff-tour", cb);
    window.removeEventListener("storage", cb);
  };
};

/** Đã xem / bỏ qua hướng dẫn trên máy này chưa (máy chủ coi như đã xem để không nháy). */
export function useTourSeen(): boolean {
  return useSyncExternalStore(subscribe, () => !!localStorage.getItem(TOUR_KEY), () => true);
}

/** Hướng dẫn nhanh lần đầu mở trình chỉnh sửa: không chặn thao tác, bỏ qua được, mở lại bằng nút “?”. */
export function EditorTour({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [step, setStep] = useState(0);
  const [rect, setRect] = useState<DOMRect | null>(null);
  const cur = TOUR_STEPS[step];

  const measure = useCallback(() => {
    const el = document.querySelector<HTMLElement>(
      `[data-tour="${cur.target}"]`,
    );
    setRect(el ? el.getBoundingClientRect() : null);
  }, [cur.target]);

  useEffect(() => {
    if (!open) return;
    const el = document.querySelector<HTMLElement>(
      `[data-tour="${cur.target}"]`,
    );
    el?.scrollIntoView?.({ block: "center", behavior: "smooth" });
    const t = window.setTimeout(measure, 350);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [open, cur.target, measure]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  function finish() {
    localStorage.setItem(TOUR_KEY, "done");
    window.dispatchEvent(new Event("reelaff-tour"));
    setStep(0);
    onClose();
  }

  if (!open) return null;
  const last = step === TOUR_STEPS.length - 1;
  return (
    <>
      {rect && (
        <div
          aria-hidden
          className="pointer-events-none fixed z-40 rounded-3xl ring-4 ring-primary/70 transition-all"
          style={{
            top: rect.top - 6,
            left: rect.left - 6,
            width: rect.width + 12,
            height: rect.height + 12,
          }}
        />
      )}
      <div
        role="dialog"
        aria-label="Hướng dẫn nhanh trình chỉnh sửa"
        className="fixed inset-x-3 bottom-3 z-50 rounded-3xl border border-border bg-surface p-4 shadow-xl sm:inset-x-auto sm:right-6 sm:bottom-6 sm:w-[360px]"
      >
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs text-muted">
            Bước {step + 1}/{TOUR_STEPS.length}
          </p>
          <button
            type="button"
            aria-label="Đóng hướng dẫn"
            onClick={finish}
            className="rounded-full p-1 text-muted hover:text-text"
          >
            <X size={16} aria-hidden />
          </button>
        </div>
        <h3 className="mt-1 text-base font-semibold">{cur.title}</h3>
        <p className="mt-1 text-sm text-muted">{cur.body}</p>
        <div className="mt-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={finish}
            className="whitespace-nowrap text-sm text-muted underline"
          >
            Bỏ qua
          </button>
          <div className="flex gap-2">
            {step > 0 && (
              <button
                type="button"
                onClick={() => setStep(step - 1)}
                className="whitespace-nowrap rounded-full bg-surface-2 px-4 py-2 text-sm"
              >
                Quay lại
              </button>
            )}
            <button
              type="button"
              onClick={() => (last ? finish() : setStep(step + 1))}
              className="whitespace-nowrap rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-accent"
            >
              {last ? "Xong" : "Tiếp"}
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
