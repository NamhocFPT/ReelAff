import type { SceneRole, SceneStatus } from "@/lib/types";

export const SCENE_STATUS: Record<SceneStatus, { label: string; tone: string; step?: number }> = {
  draft: { label: "Bản nháp", tone: "text-muted" },
  queued: { label: "Đang chờ", tone: "text-violet", step: 0 },
  generating_voice: { label: "Đang tạo giọng", tone: "text-amber", step: 1 },
  generating_subtitles: { label: "Đang tạo phụ đề", tone: "text-amber", step: 2 },
  rendering: { label: "Đang dựng ảnh", tone: "text-amber", step: 3 },
  done: { label: "Xong", tone: "text-green" },
  failed: { label: "Lỗi", tone: "text-danger" },
};

export const ROLE_LABEL: Record<SceneRole, string> = {
  hook: "Mở đầu",
  problem: "Vấn đề",
  product: "Sản phẩm",
  proof: "Kết quả",
  cta: "Kêu gọi",
};

export const BUSY: SceneStatus[] = ["queued", "generating_voice", "generating_subtitles", "rendering"];
export const isBusy = (s: SceneStatus) => BUSY.includes(s);
