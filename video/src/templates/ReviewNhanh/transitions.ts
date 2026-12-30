/** Nối cảnh: thời lượng hiệu ứng và cách cảnh trước rời khung. */
import type { Transition } from "./schema";

/** Khung hình của một hiệu ứng chuyển cảnh (30 fps -> 0,3 giây). */
export const TRANSITION_FRAMES = 9;
/** Hiệu ứng mà cảnh sau đè lên cảnh trước (cảnh trước còn nằm dưới thêm vài khung). */
export const OVERLAP: ReadonlySet<Transition> = new Set<Transition>(["slide", "zoom", "wipe"]);
/** Mờ qua đen: cảnh trước tối dần ở vài khung cuối, cảnh sau sáng dần lên. */
export function fadeOut(f: number, len: number, frames = Math.round(TRANSITION_FRAMES * 0.7)): number {
  const left = len - f;
  if (left >= frames) return 1;
  return Math.max(0, left / frames);
}
