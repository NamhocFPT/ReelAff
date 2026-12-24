import Link from "next/link";
import { Sparkles } from "lucide-react";

import type { ContentSource } from "@/lib/types";

/** Cho biết nội dung do AI (Gemini / Claude) viết hay là mẫu có sẵn; lỗi/thiếu khoá thì chỉ đường vào Cài đặt. */
export function AiSourceBanner({ source, error }: { source: ContentSource; error?: string | null }) {
  if (source === "gemini" || source === "claude") {
    const name = source === "gemini" ? "Gemini" : "Claude";
    return (
      <p className="inline-flex items-center gap-1.5 text-xs text-muted">
        <Sparkles size={14} className="text-primary" /> Do {name} viết theo hồ sơ kênh. Nhớ kiểm tra lại trước khi dùng.
      </p>
    );
  }
  return (
    <div role="status" className="rounded-2xl border border-amber/40 bg-amber/10 px-4 py-3 text-sm">
      <p className="font-semibold">Mẫu có sẵn (chưa dùng AI)</p>
      <p className="mt-1 text-muted">
        {error ? <span className="text-text">{error} </span> : null}
        <Link href="/settings?tab=connections#gemini" className="text-primary hover:underline">
          Cài đặt khoá Gemini
        </Link>{" "}
        hoặc{" "}
        <Link href="/settings?tab=connections#anthropic" className="text-primary hover:underline">
          Thêm khoá Claude trong Cài đặt
        </Link>{" "}
        để AI tự viết nội dung chi tiết từ tiêu đề.
      </p>
    </div>
  );
}
