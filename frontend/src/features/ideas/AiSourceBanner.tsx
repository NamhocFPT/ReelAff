import Link from "next/link";
import { Sparkles } from "lucide-react";

import type { ContentSource } from "@/lib/types";

/** Cho biết nội dung do Claude viết hay là mẫu có sẵn; chưa có khoá thì chỉ đường vào Cài đặt. */
export function AiSourceBanner({ source, error }: { source: ContentSource; error?: string | null }) {
  if (source === "claude")
    return (
      <p className="inline-flex items-center gap-1.5 text-xs text-muted">
        <Sparkles size={14} className="text-primary" /> Do Claude viết theo hồ sơ kênh. Nhớ kiểm tra lại trước khi dùng.
      </p>
    );
  return (
    <div role="status" className="rounded-2xl border border-amber/40 bg-amber/10 px-4 py-3 text-sm">
      <p className="font-semibold">Mẫu có sẵn (chưa dùng AI)</p>
      <p className="text-muted">
        {error ? `${error} ` : ""}
        Điền từ thông tin sản phẩm và hồ sơ kênh.{" "}
        <Link href="/settings?tab=connections#anthropic" className="text-primary hover:underline">
          Thêm khoá Claude trong Cài đặt
        </Link>{" "}
        để Vẹt tự viết ý tưởng sáng tạo hơn.
      </p>
    </div>
  );
}
