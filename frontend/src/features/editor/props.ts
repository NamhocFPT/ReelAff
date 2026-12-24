import type { ReviewNhanhProps, SceneInput } from "@video/templates/ReviewNhanh/schema";

import type { Sticker } from "@/lib/types";

/** Phần người dùng đang sửa của một cảnh, hiện ngay trên khung xem trước trước khi lưu. */
export interface SceneDraft {
  caption?: string;
  narration?: string;
  duration?: number;
  stickers?: Sticker[];
}

const abs = (origin: string, v: string | null | undefined) => (v && v.startsWith("/api/") ? origin + v : v);

/** Remotion coi đường dẫn tương đối là file tĩnh: đổi /api/... thành URL đầy đủ (cookie vẫn đi kèm). */
export function withOrigin(props: ReviewNhanhProps, origin: string): ReviewNhanhProps {
  return {
    ...props,
    productImage: abs(origin, props.productImage) ?? "",
    music: abs(origin, props.music),
    scenes: props.scenes?.map((s) => ({
      ...s,
      image: abs(origin, s.image),
      audio: abs(origin, s.audio),
      background: s.background ? { ...s.background, src: abs(origin, s.background.src) ?? "" } : s.background,
    })),
  };
}

/** Ghép bản nháp đang sửa vào props của cảnh tương ứng (theo thứ tự cảnh). */
export function applyDrafts(props: ReviewNhanhProps, ids: number[], drafts: Record<number, SceneDraft>): ReviewNhanhProps {
  if (!props.scenes) return props;
  return {
    ...props,
    scenes: props.scenes.map((s, i): SceneInput => {
      const d = drafts[ids[i]];
      if (!d) return s;
      return {
        ...s,
        caption: d.caption ?? s.caption,
        narration: d.narration?.trim() ? d.narration : s.narration,
        duration: d.duration != null ? Math.max(d.duration, s.audio ? s.duration : 0.5) : s.duration,
        stickers: d.stickers ?? s.stickers,
      };
    }),
  };
}
