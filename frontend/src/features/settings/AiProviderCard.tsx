"use client";

import { useState } from "react";

import { Card } from "@/components/ui/Card";
import { Skeleton } from "@/components/ui/Feedback";
import { LoadError } from "@/components/ui/PageState";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import type { AiChoice } from "@/lib/types";
import { useApi } from "@/lib/useApi";

const CHOICES: { id: AiChoice; label: string; hint: string }[] = [
  { id: "auto", label: "Tự động", hint: "Có khoá Gemini thì dùng Gemini (miễn phí), không thì Claude." },
  { id: "gemini", label: "Gemini", hint: "Google AI Studio. Gói miễn phí có giới hạn lượt gọi." },
  { id: "claude", label: "Claude", hint: "Anthropic. Tính phí theo token, viết tiếng Việt tốt." },
];

/** Chọn nhà cung cấp AI mặc định cho ý tưởng, kịch bản, chia cảnh và "Tự động tạo video". */
export function AiProviderCard({ version = "" }: { version?: string }) {
  const toast = useToast();
  const { data, error, reload } = useApi(api.aiSettings, [version]);
  const [busy, setBusy] = useState(false);

  async function pick(provider: AiChoice) {
    setBusy(true);
    try {
      await api.saveAiSettings(provider);
      await reload();
      toast({ kind: "success", title: "Đã đổi nhà cung cấp AI" });
    } catch (e) {
      toast({ kind: "error", title: (e as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="AI viết nội dung" subtitle="Dùng cho lên ý tưởng, viết kịch bản, chia cảnh và tự động tạo video.">
      {error && !data ? (
        <LoadError error={error} onRetry={reload} />
      ) : !data ? (
        <Skeleton className="h-28" />
      ) : (
        <div className="space-y-4">
          <div role="radiogroup" aria-label="Nhà cung cấp AI mặc định" className="grid gap-2 sm:grid-cols-3">
            {CHOICES.map((c) => {
              const on = data.provider === c.id;
              const missing = (c.id === "gemini" && !data.connected.gemini) || (c.id === "claude" && !data.connected.claude);
              return (
                <button
                  key={c.id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={busy}
                  onClick={() => !on && void pick(c.id)}
                  className={`rounded-2xl p-3 text-left text-sm ring-1 transition ${on ? "bg-primary/15 ring-primary" : "bg-surface-2 ring-transparent hover:ring-surface-2"}`}
                >
                  <span className="font-semibold">{c.label}</span>
                  {missing && <span className="ml-1 text-xs text-amber">(chưa có khoá)</span>}
                  <span className="mt-1 block text-xs text-muted">{c.hint}</span>
                </button>
              );
            })}
          </div>
          <p className="text-sm">
            Đang dùng: <b className={data.active ? "text-green" : "text-amber"}>{data.active_label}</b>
          </p>
          <p role="note" className="rounded-2xl bg-amber/10 px-4 py-3 text-xs leading-relaxed text-text">
            Gói miễn phí của Gemini: nội dung bạn gửi có thể được Google xem xét và dùng để cải thiện sản phẩm. Đừng đưa thông tin cá nhân vào
            ý tưởng, chủ đề hay mô tả sản phẩm. Người dùng Gemini API phải từ 18 tuổi. Dù dùng AI nào, luật nội dung vẫn áp dụng: không bịa
            thông số / trải nghiệm, link chỉ ở bình luận đầu tiên, có dòng công khai tiếp thị.
          </p>
        </div>
      )}
    </Card>
  );
}
