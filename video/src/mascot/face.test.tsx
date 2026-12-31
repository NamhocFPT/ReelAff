import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { EMOTIONS } from "../acting/catalog";
import { emotionFor, FACE_EMOTIONS, faceKey, faceOf } from "./face";
import { Stickman } from "./Stickman";

const draw = (emotion: string | null, extra: Record<string, unknown> = {}) =>
  renderToStaticMarkup(<Stickman color="#1F2937" accent="#6B4423" t={0.3} size={200} emotion={emotion} {...extra} />);

describe("12 cảm xúc người que", () => {
  it("danh mục cảm xúc của hoạt cảnh = đúng 12 cảm xúc vẽ được", () => {
    expect([...EMOTIONS].sort()).toEqual([...FACE_EMOTIONS].sort());
    expect(FACE_EMOTIONS).toHaveLength(12);
  });

  it("mỗi cảm xúc một nét mặt riêng (không hai cảm xúc trùng mặt)", () => {
    const keys = FACE_EMOTIONS.map((e) => faceKey(faceOf(e)));
    expect(new Set(keys).size).toBe(FACE_EMOTIONS.length);
    const svgs = FACE_EMOTIONS.map((e) => draw(e).replace(/data-emotion="[^"]*"/, ""));
    expect(new Set(svgs).size).toBe(FACE_EMOTIONS.length);
  });

  it("vẽ đúng chi tiết theo cảm xúc: nước mắt, mồ hôi, má đỏ, gân giận", () => {
    expect(draw("crying")).toContain('data-part="tears"');
    expect(draw("crying")).toContain('data-part="eye-shut"');
    expect(draw("sad")).toContain('data-part="tears"');
    expect(draw("scared")).toContain('data-part="sweat"');
    expect(draw("scared")).toContain('data-part="eye-wide"');
    expect(draw("embarrassed")).toContain('data-part="blush"');
    expect(draw("angry")).toContain('data-part="vein"');
    expect(draw("angry")).toContain('data-part="eyelid"');
    expect(draw("happy")).not.toContain('data-part="tears"');
  });

  it("nét chi tiết: mắt to có chấm sáng", () => {
    const html = draw("happy");
    expect(html).toContain('data-part="eye-shine"');
    expect(faceOf("happy").eyeR).toBeGreaterThanOrEqual(5);
    expect(faceOf("surprised").eyeR).toBeGreaterThan(faceOf("happy").eyeR);
  });

  it("không có cảm xúc của cảnh thì theo tính cách nhân vật; cảm xúc lạ thì bỏ qua", () => {
    expect(emotionFor(null, "cheeky")).toBe("confident");
    expect(emotionFor(null, "calm")).toBe("neutral");
    expect(emotionFor("angry", "happy")).toBe("angry");
    expect(emotionFor("lạ", "excited")).toBe("excited");
    expect(draw(null, { expression: "calm" })).toContain('data-emotion="neutral"');
    expect(draw(null, { action: "sad" })).toContain('data-emotion="sad"');
  });
});
