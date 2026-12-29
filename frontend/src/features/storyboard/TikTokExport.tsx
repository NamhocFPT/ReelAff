"use client";

import { Check, Copy, Download, Loader2, Music2, X } from "lucide-react";
import { useState } from "react";

import { Notice } from "@/components/ui/Feedback";
import { api, ApiError } from "@/lib/api";
import type { TikTokPack } from "@/lib/types";

/** Gói "Xuất cho TikTok": tải video + caption + hashtag + nhắc gắn nhãn AI. Không tự đăng TikTok. */
export function TikTokExport({ videoId }: { videoId: number }) {
  const [pack, setPack] = useState<TikTokPack | null>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function openPack() {
    setOpen(true);
    setBusy(true);
    setError(null);
    try {
      setPack(await api.tiktokPack(videoId));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  async function copyText(text: string) {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      setError("Không chép được, hãy bôi đen rồi chép tay.");
    }
  }

  async function copy() {
    if (!pack) return;
    try {
      await navigator.clipboard.writeText(pack.caption);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("Không chép được, hãy bôi đen caption rồi chép tay.");
    }
  }

  return (
    <>
      <button type="button" onClick={() => void openPack()} className="inline-flex items-center gap-2 whitespace-nowrap rounded-full bg-surface-2 px-4 py-2 text-sm hover:brightness-125">
        <Music2 size={16} aria-hidden /> Xuất cho TikTok
      </button>
      {open && (
        <div role="dialog" aria-modal="true" aria-label="Xuất cho TikTok" className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-3" onKeyDown={(e) => e.key === "Escape" && setOpen(false)}>
          <div className="flex max-h-full w-full max-w-lg flex-col overflow-hidden rounded-3xl border border-border bg-surface">
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <p className="text-sm font-semibold">Xuất cho TikTok</p>
              <button type="button" aria-label="Đóng" onClick={() => setOpen(false)} className="rounded-full p-1.5 text-muted hover:text-text">
                <X size={18} aria-hidden />
              </button>
            </div>
            <div className="space-y-4 overflow-y-auto p-4">
              {busy && (
                <p className="inline-flex items-center gap-2 text-sm text-muted">
                  <Loader2 size={15} className="animate-spin" aria-hidden /> Đang chuẩn bị gói…
                </p>
              )}
              {error && <Notice kind="error">{error}</Notice>}
              {pack && (
                <>
                  <a href={pack.download_url} download={pack.file_name} className="flex w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 text-sm font-semibold text-on-accent">
                    <Download size={16} aria-hidden /> Tải video 9:16
                  </a>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-medium text-muted">Caption (đã bỏ link, hashtag ở cuối)</p>
                      <button type="button" onClick={() => void copy()} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-surface-2 px-3 py-1 text-xs hover:text-primary">
                        {copied ? <Check size={13} aria-hidden /> : <Copy size={13} aria-hidden />} {copied ? "Đã chép" : "Chép caption"}
                      </button>
                    </div>
                    <textarea aria-label="Caption TikTok" readOnly value={pack.caption} rows={6} className="w-full resize-y rounded-2xl bg-surface-2 px-3 py-2 text-sm outline-none" />
                  </div>
                  {pack.cover_url && (
                    <div className="grid grid-cols-[96px_minmax(0,1fr)] items-start gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={pack.cover_url} alt="Ảnh bìa 9:16" className="aspect-[9/16] w-24 rounded-xl border border-border object-cover" />
                      <div className="min-w-0 space-y-2 text-sm">
                        <p className="text-xs font-medium text-muted">Ảnh bìa (khung hình thật + tiêu đề ngắn)</p>
                        <a href={pack.cover_url} download className="inline-flex items-center gap-1 rounded-full bg-surface-2 px-3 py-1 text-xs hover:text-primary">
                          <Download size={13} aria-hidden /> Tải ảnh bìa
                        </a>
                        {pack.post_title && (
                          <p>
                            <span className="block text-xs text-muted">Tiêu đề</span>
                            {pack.post_title}
                          </p>
                        )}
                      </div>
                    </div>
                  )}
                  {pack.pinned_comment && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-medium text-muted">Bình luận ghim</p>
                        <button type="button" onClick={() => void copyText(pack.pinned_comment ?? "")} className="inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-surface-2 px-3 py-1 text-xs hover:text-primary">
                          <Copy size={13} aria-hidden /> Chép
                        </button>
                      </div>
                      <p className="rounded-2xl bg-surface-2 px-3 py-2 text-sm">{pack.pinned_comment}</p>
                    </div>
                  )}
                  <div>
                    <p className="mb-2 text-xs font-medium text-muted">Trước khi đăng</p>
                    <ol className="list-decimal space-y-1.5 pl-5 text-sm">
                      {pack.checklist.map((c) => (
                        <li key={c}>{c}</li>
                      ))}
                    </ol>
                  </div>
                  <p className="text-xs text-muted">{pack.note}</p>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
