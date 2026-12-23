import { describe, expect, it } from "vitest";

import { blink, bob, darken, lighten, mouthOpen, POSES, wingAngles } from "./pose";

describe("linh vật vẹt", () => {
  it("mọi tư thế đều có góc cánh hợp lệ", () => {
    for (const p of POSES) {
      const w = wingAngles(p, 1.3);
      expect(Number.isFinite(w.left) && Number.isFinite(w.right)).toBe(true);
    }
    expect(wingAngles("wing_up", 0).right).toBeLessThan(-120);
    expect(wingAngles("point_down", 0).right).toBeGreaterThan(0);
  });

  it("mỏ chỉ mở khi đang đọc một từ", () => {
    const words = [{ text: "xin", start: 0.2, end: 0.5 }, { text: "chào", start: 0.6, end: 1 }];
    expect(mouthOpen(words, 0.1, "idle")).toBe(0);
    expect(mouthOpen(words, 0.55, "idle")).toBe(0);
    expect(mouthOpen(words, 0.3, "idle")).toBeGreaterThan(0);
    expect(mouthOpen(undefined, 0.3, "idle")).toBe(0);
    expect(mouthOpen(undefined, 0.3, "surprised")).toBeGreaterThan(0.5);
  });

  it("chớp mắt ngắn rồi mở lại", () => {
    expect(blink(1)).toBe(0);
    expect(blink(3.12)).toBeGreaterThan(0.5);
    expect(blink(3.3)).toBe(0);
  });

  it("nhún trong biên độ nhỏ, đổi màu đúng", () => {
    for (let t = 0; t < 3; t += 0.1) expect(Math.abs(bob(t, "idle"))).toBeLessThanOrEqual(6);
    expect(lighten("#000000", 0.5)).toBe("#808080");
    expect(darken("#ffffff", 0.5)).toBe("#808080");
  });
});
