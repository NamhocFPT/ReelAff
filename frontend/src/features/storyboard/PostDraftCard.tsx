"use client";

import { Copy } from "lucide-react";
import { useEffect, useState } from "react";

import { Card } from "@/components/ui/Card";
import { useToast } from "@/components/ui/Toast";
import { api } from "@/lib/api";
import type { PostDraft } from "@/lib/types";

/** Nháp bài đăng theo giọng kênh: caption (không link) và bình luận đầu tiên (có link + công khai). */
export function PostDraftCard({ videoId, version }: { videoId: number; version?: string }) {
  const toast = useToast();
  const [draft, setDraft] = useState<PostDraft | null>(null);

  useEffect(() => {
    let alive = true;
    api.postDraft(videoId).then(
      (d) => alive && setDraft(d),
      () => undefined,
    );
    return () => {
      alive = false;
    };
  }, [videoId, version]);

  if (!draft) return null;

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      toast({ kind: "success", title: `Đã chép ${what}` });
    } catch {
      toast({ kind: "error", title: "Không chép được", body: "Hãy bôi đen và chép thủ công." });
    }
  }

  const box = "whitespace-pre-wrap rounded-2xl bg-surface-2 p-4 text-sm";
  return (
    <Card title="Nháp bài đăng" subtitle={`Theo giọng “${draft.page_name}”. Đăng chỉ sau khi video được duyệt.`}>
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm font-medium">
            <span>Caption (không có link)</span>
            <button type="button" onClick={() => void copy(draft.caption, "caption")} className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
              <Copy size={13} /> Chép
            </button>
          </div>
          <p className={box} data-testid="post-caption">
            {draft.caption}
          </p>
        </div>
        {draft.affiliate === false ? (
          <p className="self-start rounded-2xl bg-surface-2 p-4 text-sm text-muted" data-testid="post-no-link">
            Video nội dung tự do: không có link tiếp thị nên không cần bình luận chứa link và không cần dòng công khai. Gắn sản phẩm ở phần
            “Bối cảnh và nhân vật” nếu muốn biến thành video tiếp thị.
          </p>
        ) : (
        <div className="space-y-2">
          <div className="flex items-center justify-between text-sm font-medium">
            <span>Bình luận đầu tiên (link tiếp thị)</span>
            <button type="button" onClick={() => void copy(draft.first_comment, "bình luận đầu tiên")} className="inline-flex items-center gap-1 text-xs text-primary hover:underline">
              <Copy size={13} /> Chép
            </button>
          </div>
          <p className={box} data-testid="post-comment">
            {draft.first_comment}
          </p>
          {!draft.has_link && (
            <p className="text-xs text-amber">Chưa có link tiếp thị: tạo link ở trang Sản phẩm (cần Shopee Open API) hoặc dán link của bạn vào chỗ trống.</p>
          )}
        </div>
        )}
      </div>
    </Card>
  );
}
