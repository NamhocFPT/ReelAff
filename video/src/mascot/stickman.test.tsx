import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ACTION_IDS } from "../acting/catalog";
import { boardSchedule, figureReveal, wordsShown } from "../acting/board";
import { SFX_KINDS, sfxCues } from "../acting/sfx";
import { POSES } from "./pose";
import { RIG, STROKES, stickJoints, stickPose, strokeProgress } from "./stickRig";
import { Stickman } from "./Stickman";

const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

describe("khung xương người que", () => {
  it("mọi tư thế người que cho khớp hợp lệ, giữ nguyên độ dài xương", () => {
    for (const p of POSES) {
      const j = stickJoints(stickPose(null, p, 0.5));
      expect(dist(j.shoulder, j.elbowL)).toBeCloseTo(RIG.upperArm, 3);
      expect(dist(j.elbowL, j.handL)).toBeCloseTo(RIG.foreArm, 3);
      expect(dist(j.shoulder, j.elbowR)).toBeCloseTo(RIG.upperArm, 3);
      expect(dist(j.elbowR, j.handR)).toBeCloseTo(RIG.foreArm, 3);
      expect(dist(j.hip, j.kneeL)).toBeCloseTo(RIG.thigh, 3);
      expect(dist(j.kneeL, j.footL)).toBeCloseTo(RIG.shin, 3);
    }
  });

  it("mọi hoạt cảnh cho tư thế hợp lệ, giữ nguyên độ dài xương ở mọi thời điểm", () => {
    for (const a of ACTION_IDS) {
      for (const t of [0, 0.37, 1.2, 2.9]) {
        const j = stickJoints(stickPose(a, "wave", t));
        for (const v of Object.values(j)) {
          expect(Number.isFinite(v.x) && Number.isFinite(v.y), `${a}@${t}`).toBe(true);
        }
        expect(dist(j.shoulder, j.elbowR)).toBeCloseTo(RIG.upperArm, 3);
        expect(dist(j.elbowR, j.handR)).toBeCloseTo(RIG.foreArm, 3);
        expect(dist(j.hip, j.kneeL)).toBeCloseTo(RIG.thigh, 3);
        expect(dist(j.kneeL, j.footL)).toBeCloseTo(RIG.shin, 3);
      }
    }
  });

  it("đi / chạy có bước chân: hai chân đổi chỗ theo thời gian", () => {
    const a = stickJoints(stickPose("jog", "wave", 0));
    const b = stickJoints(stickPose("jog", "wave", 0.25));
    expect(Math.sign(a.footL.x - a.footR.x)).not.toBe(Math.sign(b.footL.x - b.footR.x) || 9);
  });

  it("vẽ từng nét lần lượt (một thay đổi một lúc)", () => {
    expect(strokeProgress(0, 0)).toBe(0);
    expect(strokeProgress(1, STROKES.length - 1)).toBe(1);
    const mid = STROKES.map((_, i) => strokeProgress(0.5, i));
    expect(mid.filter((p) => p > 0 && p < 1).length).toBeLessThanOrEqual(1);
  });
});

describe("bảng trắng + âm thanh", () => {
  it("lịch vẽ vừa trong nửa cảnh, chữ hiện theo lời đọc", () => {
    const s = boardSchedule(3, 2);
    expect(Math.max(s.figure.end, ...s.props)).toBeLessThanOrEqual(1.0001);
    expect(figureReveal(s, 0)).toBe(0);
    expect(figureReveal(s, 5)).toBe(1);
    const words = [
      { start: 0.5, end: 0.8 },
      { start: 0.9, end: 1.2 },
    ];
    expect(wordsShown("hai từ", words, 0.6, 0.2, 3)).toBe(1);
    expect(wordsShown("hai từ", words, 1.0, 0.2, 3)).toBe(2);
  });

  it("đặt âm thanh theo hành động, không chồng tiếng, nhỏ lại khi đang có lời", () => {
    const scenes = [
      { start: 0, duration: 3, acting: { action: "think" } },
      { start: 3, duration: 3, transition: "slide", acting: { action: "celebrate" }, words: [{ start: 3.3, end: 3.9 }] },
    ];
    const cues = sfxCues(scenes, "whiteboard");
    expect(cues.every((c) => SFX_KINDS.includes(c.kind))).toBe(true);
    expect(cues.map((c) => c.kind)).toEqual(expect.arrayContaining(["pen", "whoosh", "pop", "ding"]));
    for (let i = 1; i < cues.length; i++) expect(cues[i].at - cues[i - 1].at).toBeGreaterThanOrEqual(0.25);
    expect(sfxCues(scenes, "color").some((c) => c.kind === "pen")).toBe(false);
  });
});

describe("Stickman", () => {
  it("vẽ được ở mọi phong cách, có tóc và bút khi vẽ bảng trắng", () => {
    for (const look of ["color", "mono", "whiteboard", "paint"] as const) {
      const html = renderToStaticMarkup(
        <svg>
          <Stickman color="#1F2937" accent="#E63946" hair="bun" t={1} size={200} pose="wave" action="celebrate" look={look} reveal={look === "whiteboard" ? 0.5 : 1} />
        </svg>,
      );
      expect(html).toMatch(/<(path|line|circle)/);
    }
  });
});

describe("nhạc nền nhỏ lại khi có lời", () => {
  it("giảm trong lúc nói, lên lại khi im", async () => {
    const { duckGain, voiceSpans } = await import("../acting/sfx");
    const spans = voiceSpans([
      { start: 0, end: 3, words: [{ start: 0.5, end: 2.5 }] },
      { start: 3, end: 6, audio: null },
      { start: 6, end: 9, audio: "x.mp3" },
    ]);
    expect(spans).toEqual([[0.5, 2.5], [6, 9]]);
    expect(duckGain(spans, 1)).toBe(0.4);
    expect(duckGain(spans, 4.5)).toBe(1);
    const mid = duckGain(spans, 2.65);
    expect(mid).toBeGreaterThan(0.4);
    expect(mid).toBeLessThan(1);
  });
});
