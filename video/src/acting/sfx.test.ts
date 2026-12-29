import { describe, expect, it } from "vitest";
import { duckGain, musicFade } from "./sfx";

describe("nhạc nền", () => {
  it("nhỏ lại khi có lời, lên lại khi im", () => {
    const spans: [number, number][] = [[1, 3]];
    expect(duckGain(spans, 2)).toBe(0.4);
    expect(duckGain(spans, 5)).toBe(1);
    expect(duckGain(spans, 3.15)).toBeGreaterThan(0.4);
  });
  it("vào dần đầu video và hết dần ở cuối", () => {
    expect(musicFade(0, 20)).toBe(0);
    expect(musicFade(0.3, 20)).toBeCloseTo(0.5);
    expect(musicFade(10, 20)).toBe(1);
    expect(musicFade(19.25, 20)).toBeCloseTo(0.5);
    expect(musicFade(20, 20)).toBe(0);
  });
});
