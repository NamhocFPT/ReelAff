/** Chuyển động của nhân vật theo kiểu hoạt cảnh (thuần hàm, dễ test). Toạ độ khung 1080x1920. */
import type { Motion } from "./catalog";

export interface MotionFrame {
  dx: number;
  dy: number;
  rot: number;
  scale: number;
}

export function motionAt(motion: Motion, t: number, duration: number): MotionFrame {
  const p = duration > 0 ? Math.min(1, t / duration) : 0;
  switch (motion) {
    case "lie":
      return { dx: 0, dy: Math.sin(t * 1.6) * 4, rot: -80, scale: 1 + Math.sin(t * 1.6) * 0.012 };
    case "run":
      return { dx: -90 + p * 180, dy: -Math.abs(Math.sin(t * 9)) * 34, rot: 8, scale: 1 };
    case "walk":
      return { dx: -120 + p * 240, dy: -Math.abs(Math.sin(t * 5)) * 14, rot: Math.sin(t * 5) * 3, scale: 1 };
    case "lift":
      return { dx: 0, dy: Math.sin(t * 3.2) * 10, rot: 0, scale: 1 };
    case "nibble":
    case "sip":
      return { dx: 0, dy: Math.sin(t * 6) * 5, rot: Math.sin(t * 3) * 2, scale: 1 };
    case "sway":
      return { dx: Math.sin(t * 2.5) * 16, dy: 0, rot: Math.sin(t * 2.5) * 6, scale: 1 };
    case "jump":
      return { dx: 0, dy: -Math.abs(Math.sin(t * 4)) * 90, rot: 0, scale: 1 };
    case "slump":
      return { dx: 0, dy: 18 + Math.sin(t * 1.2) * 3, rot: 6, scale: 0.97 };
    case "bounce":
      return { dx: 0, dy: -Math.abs(Math.sin(t * 5)) * 30, rot: 0, scale: 1 };
    case "bob":
      return { dx: 0, dy: Math.sin(t * 3) * 12, rot: 0, scale: 1 };
    case "type":
      return { dx: Math.sin(t * 22) * 1.5, dy: 0, rot: 0, scale: 1 };
    case "shake":
      return { dx: 0, dy: -Math.abs(Math.sin(t * 7)) * 18, rot: Math.sin(t * 14) * 6, scale: 1 };
    default:
      return { dx: 0, dy: 0, rot: 0, scale: 1 + Math.sin(t * 2) * 0.015 };
  }
}

/** Máy quay: phóng to / thu nhỏ / lia chậm trong suốt cảnh. */
export function cameraAt(camera: string, t: number, duration: number): { scale: number; x: number } {
  const p = duration > 0 ? Math.min(1, t / duration) : 0;
  switch (camera) {
    case "zoom_in":
      return { scale: 1 + 0.08 * p, x: 0 };
    case "zoom_out":
      return { scale: 1.08 - 0.08 * p, x: 0 };
    case "pan_left":
      return { scale: 1.06, x: 30 - 60 * p };
    case "pan_right":
      return { scale: 1.06, x: -30 + 60 * p };
    default:
      return { scale: 1, x: 0 };
  }
}
