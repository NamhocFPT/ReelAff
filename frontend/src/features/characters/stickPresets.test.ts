import { describe, expect, it } from "vitest";

import type { SeriesInput } from "@/lib/types";

import { withMember, withoutMember } from "./CharacterStudio";
import { freeName, presetInput, STICK_PRESETS } from "./stickPresets";

describe("mẫu người que", () => {
  it("mỗi mẫu là người que, khác nhau về tóc / phụ kiện / trang phục, giọng để chuỗi gán", () => {
    expect(STICK_PRESETS.length).toBeGreaterThanOrEqual(8);
    expect(STICK_PRESETS.every((p) => p.species === "stickman" && p.voice === "")).toBe(true);
    const looks = new Set(STICK_PRESETS.map((p) => `${p.hair}|${p.accessory}|${p.outfit}`));
    expect(looks.size).toBe(STICK_PRESETS.length);
  });
  it("tên không trùng nhân vật đã có; vai thành tính cách", () => {
    expect(freeName("Tèo", ["Mai"])).toBe("Tèo");
    expect(freeName("Tèo", ["tèo", "Tèo 2"])).toBe("Tèo 3");
    const c = presetInput(STICK_PRESETS[0], ["Tèo"]);
    expect(c.name).toBe("Tèo 2");
    expect(c.personality).toBe(STICK_PRESETS[0].role);
    expect(c).not.toHaveProperty("key");
  });
});

describe("nhân vật trong chuỗi theo chủ đề", () => {
  const f: SeriesInput = { name: "S", description: "", host_id: 1, guest_id: null, guest_rotation: [], setting: "studio", intro: "", outro: "", pillar: "", voices: { "1": "A" } };
  it("thêm: chưa có bạn diễn thì làm bạn diễn, có rồi thì luân phiên", () => {
    const a = withMember(f, 2);
    expect(a.guest_id).toBe(2);
    const b = withMember(a, 3);
    expect(b.guest_rotation).toEqual([2, 3]);
    expect(withMember(b, 3)).toBe(b);
  });
  it("bỏ: không bỏ người dẫn, quên giọng riêng, luân phiên còn 1 người thì thành bạn diễn", () => {
    const b = { ...withMember(withMember(f, 2), 3), voices: { "1": "A", "2": "B", "3": "C" } };
    expect(withoutMember(b, 1)).toBe(b);
    const c = withoutMember(b, 2);
    expect(c.guest_id).toBe(3);
    expect(c.guest_rotation).toEqual([]);
    expect(c.voices).toEqual({ "1": "A", "3": "C" });
  });
});
