import { describe, expect, it } from "vitest";

import { sceneSchema } from "../templates/ReviewNhanh/schema";
import { boardSchedule, figureReveal } from "./board";
import { ACTION_IDS, ACTIONS, actionSpec, PROPS, STAGES } from "./catalog";
import { cameraAt, motionAt } from "./motion";

describe("danh mục hoạt cảnh", () => {
  it("đủ hành động, bối cảnh, đạo cụ và tham chiếu hợp lệ", () => {
    expect(ACTION_IDS.length).toBeGreaterThanOrEqual(25);
    expect(STAGES.length).toBeGreaterThanOrEqual(15);
    for (const a of ACTIONS) {
      expect(STAGES).toContain(a.stage);
      for (const p of a.props) expect(PROPS).toContain(p);
    }
    expect(actionSpec("sunbathe").motion).toBe("lie");
    expect(actionSpec("khong-co").id).toBe("think");
  });

  it("schema cảnh nhận hoạt cảnh và loại giá trị lạ", () => {
    const base = { caption: "Phơi nắng", narration: "Vẹt phơi nắng", duration: 3 };
    expect(sceneSchema.parse({ ...base, acting: { action: "sunbathe", setting: "beach", camera: "zoom_in" } }).acting?.action).toBe("sunbathe");
    expect(() => sceneSchema.parse({ ...base, acting: { action: "bay_len_troi" } })).toThrow();
    expect(sceneSchema.parse(base).acting).toBeUndefined();
  });
});

describe("chuyển động", () => {
  it("nằm thì xoay ngang, chạy thì tiến về phía trước và nảy", () => {
    expect(motionAt("lie", 1, 4).rot).toBe(-80);
    const a = motionAt("run", 0, 4);
    const b = motionAt("run", 3, 4);
    expect(b.dx).toBeGreaterThan(a.dx);
    expect(motionAt("run", 0.17, 4).dy).toBeLessThan(0);
  });

  it("máy quay phóng to dần", () => {
    expect(cameraAt("zoom_in", 0, 4).scale).toBe(1);
    expect(cameraAt("zoom_in", 4, 4).scale).toBeCloseTo(1.08);
    expect(cameraAt("static", 2, 4)).toEqual({ scale: 1, x: 0 });
  });

  it("chế độ nối tiếp không xoá nhân vật về 0 ở mỗi cảnh", () => {
    const sched = boardSchedule(2, 2.0, true);
    expect(figureReveal(sched, 0)).toBe(1);
    expect(sched.textFrom).toBe(0);
  });
});
