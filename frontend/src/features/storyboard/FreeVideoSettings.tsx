"use client";

import { VoiceField } from "@/features/voices/VoicePicker";
import { Link2, Sparkles, Unlink } from "lucide-react";

import { api } from "@/lib/api";
import type { Look, Storyboard } from "@/lib/types";
import { useApi } from "@/lib/useApi";

import { HostAvatar } from "./HostAvatar";
import { hostDisplayName, SETTING_COLORS } from "./labels";

const LOOKS: { id: Look; label: string }[] = [
  { id: "color", label: "Màu (mặc định)" },
  { id: "mono", label: "Tối giản trắng đen" },
  { id: "whiteboard", label: "Bảng trắng vẽ tay" },
  { id: "paint", label: "Màu vẽ tay" },
];

const field = "w-full rounded-xl bg-surface px-3 py-2 text-sm outline-none disabled:opacity-60";

/**
 * Cài đặt riêng của video: bối cảnh vẽ sẵn, bạn diễn, gắn / bỏ sản phẩm.
 * Không có sản phẩm -> không có dòng công khai tiếp thị, không mời xem link ở bình luận.
 */
export function FreeVideoSettings({
  data,
  locked,
  run,
}: {
  data: Storyboard;
  locked: boolean;
  run: (fn: () => Promise<Storyboard>, success?: string) => Promise<void>;
}) {
  const { video, voices, settings, hosts } = data;
  const products = useApi(() => (video.affiliate ? Promise.resolve([]) : api.products()), [video.affiliate]);
  const activeChars = hosts ?? [];
  const hostText = hostDisplayName(video.host_name, video.host_species);
  return (
    <section aria-label="Bối cảnh và nhân vật" className="space-y-3 rounded-2xl bg-surface-2 p-4">
      <p className="text-sm">
        {video.affiliate ? (
          <span className="text-mint">Video tiếp thị: có dòng công khai và lời mời xem link ở bình luận đầu tiên.</span>
        ) : (
          <span className="text-lilac">
            Nội dung tự do · không gắn sản phẩm, nên video <strong>không</strong> có dòng công khai tiếp thị và không mời xem link.
          </span>
        )}
      </p>
      {video.style_reason && (
        <p className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs text-primary">
          <Sparkles size={13} className="shrink-0" aria-hidden /> <span className="min-w-0">{video.style_reason}. Đổi phong cách bên dưới nếu muốn.</span>
        </p>
      )}
      {video.style_mismatch && (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber/40 bg-amber/10 p-3 text-sm">
          <span className="min-w-0 flex-1">{video.style_mismatch}. Các cảnh chưa khớp phong cách đã chọn.</span>
          <button
            type="button"
            disabled={locked}
            onClick={() => void run(() => api.applyStyle(video.id), "Đã áp người dẫn và hoạt cảnh cho mọi cảnh (đã lưu phiên bản trước)")}
            className="inline-flex h-9 items-center whitespace-nowrap rounded-full bg-primary px-4 text-sm font-semibold text-on-accent disabled:opacity-50"
          >
            Áp dụng người dẫn này cho mọi cảnh
          </button>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-3">
        <div className="space-y-1">
          <span className="text-xs text-muted">Người dẫn video</span>
          <div className="flex items-center gap-2.5">
            <HostAvatar
              hostRig={video.host_rig}
              hostSpecies={video.host_species}
              look={video.look}
              size={36}
              frameClass="size-10 rounded-xl"
            />
            {activeChars.length > 0 ? (
              <select
                aria-label="Người dẫn"
                className={field}
                disabled={locked}
                value={video.host_id ? String(video.host_id) : ""}
                onChange={(e) =>
                  e.target.value &&
                  void run(() => api.updateVideo(video.id, { host_id: Number(e.target.value) }), "Đã đổi người dẫn")
                }
              >
                {!video.host_id && <option value="">{hostText}</option>}
                {activeChars.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name} ({c.species_label})
                  </option>
                ))}
              </select>
            ) : (
              <div className="flex h-10 flex-1 items-center rounded-xl bg-surface px-3 text-sm font-medium">
                {hostText}
                {video.host_species === "stickman" ? " · Người que" : ""}
              </div>
            )}
          </div>
        </div>
        <label className="block space-y-1">
          <span className="text-xs text-muted">Bối cảnh (khi cảnh không có cảnh nền)</span>
          <select
            aria-label="Bối cảnh"
            className={field}
            disabled={locked}
            value={video.setting}
            onChange={(e) => void run(() => api.updateVideo(video.id, { setting: e.target.value as typeof video.setting }), "Đã đổi bối cảnh")}
          >
            {settings.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>
          <span aria-hidden className="flex h-2 overflow-hidden rounded-full">
            {(SETTING_COLORS[video.setting] ?? []).map((c) => (
              <span key={c} className="flex-1" style={{ background: c }} />
            ))}
          </span>
        </label>
        <label className="block space-y-1">
          <span className="text-xs text-muted">Phong cách hình</span>
          <select
            aria-label="Phong cách hình"
            className={field}
            disabled={locked}
            value={video.look ?? "color"}
            onChange={(e) => void run(() => api.updateVideo(video.id, { look: e.target.value as Look }), "Đã đổi phong cách hình")}
          >
            {LOOKS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 self-end pb-2 text-sm">
          <input type="checkbox" checked={!!video.sfx} disabled={locked} onChange={(e) => void run(() => api.updateVideo(video.id, { sfx: e.target.checked }), e.target.checked ? "Đã bật hiệu ứng âm thanh" : "Đã tắt hiệu ứng âm thanh")} />
          Hiệu ứng âm thanh (whoosh, pop, ding, bút vẽ)
        </label>
        <label className="block space-y-1">
          <span className="text-xs text-muted">Tốc độ đọc</span>
          <select
            aria-label="Tốc độ đọc"
            className={field}
            disabled={locked}
            value={String(video.speech_rate ?? 1)}
            onChange={(e) => void run(() => api.updateVideo(video.id, { speech_rate: Number(e.target.value) }), "Đã đổi tốc độ đọc (sẽ đọc lại ở lần tạo cảnh tới)")}
          >
            <option value="0.95">0.95x · Chậm nhẹ</option>
            <option value="1">1.0x · Chuẩn mặc định</option>
            <option value="1.15">1.15x · Nhanh nhẹ</option>
            <option value="1.2">1.2x · Nhịp Reels</option>
            <option value="1.25">1.25x · Nhanh gọn</option>
            <option value="1.35">1.35x · Rất nhanh</option>
          </select>
        </label>
        {!video.affiliate && (
          <label className="flex items-center gap-2 self-end pb-2 text-sm">
            <input
              type="checkbox"
              checked={video.use_friend}
              disabled={locked}
              onChange={(e) => void run(() => api.updateVideo(video.id, { use_friend: e.target.checked }))}
            />
            Có bạn diễn “{video.friend_name}”
          </label>
        )}
        {!video.affiliate && video.use_friend && (
          <label className="block space-y-1">
            <span className="text-xs text-muted">Giọng của {video.friend_name}</span>
            <VoiceField
              ariaLabel="Giọng bạn diễn"
              emptyLabel="Giống giọng người dẫn"
              voices={voices}
              className={field}
              disabled={locked}
              videoId={video.id}
              value={video.friend_voice ?? ""}
              onChange={(v) => void run(() => api.updateVideo(video.id, { friend_voice: v }), "Đã đổi giọng bạn diễn")}
            />
          </label>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        {video.affiliate ? (
          <button
            type="button"
            disabled={locked}
            className="inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-full bg-surface px-3 py-1.5 text-muted hover:text-text disabled:opacity-60"
            onClick={() => void run(() => api.updateVideo(video.id, { detach_product: true }), "Đã bỏ sản phẩm: thành video nội dung tự do")}
          >
            <Unlink size={14} className="shrink-0" /> <span className="truncate">Bỏ sản phẩm ({video.product_name})</span>
          </button>
        ) : (
          (products.data?.length ?? 0) > 0 && (
            <label className="flex min-w-0 max-w-full items-center gap-2">
              <Link2 size={14} className="text-muted" aria-hidden />
              <select
                aria-label="Gắn sản phẩm"
                className="w-full min-w-0 max-w-xs truncate rounded-xl bg-surface px-3 py-1.5 text-sm outline-none"
                disabled={locked}
                value=""
                onChange={(e) =>
                  e.target.value &&
                  void run(
                    () => api.updateVideo(video.id, { product_id: Number(e.target.value) }),
                    "Đã gắn sản phẩm: video có lại dòng công khai và lời mời xem link",
                  )
                }
              >
                <option value="">Gắn sản phẩm (tuỳ chọn)…</option>
                {products.data?.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )
        )}
      </div>
    </section>
  );
}
