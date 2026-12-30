import { describe, expect, it } from "vitest";

import { rigFor } from "./rigFor";

describe("ai diễn cảnh", () => {
  type R = { name: string; hair: string; show: boolean };
  const host: R = { name: "Tèo", hair: "spiky", show: true };
  const friend: R = { name: "Mai", hair: "long", show: true };
  it("lời bạn diễn do bạn diễn diễn, giữ đúng tóc / hình", () => {
    expect(rigFor("friend", host, friend)).toMatchObject({ name: "Mai", hair: "long", show: true });
  });
  it("lời người dẫn, hoặc bạn diễn đang ẩn: người dẫn diễn", () => {
    expect(rigFor("mascot", host, friend).name).toBe("Tèo");
    expect(rigFor(null, host, friend).name).toBe("Tèo");
    expect(rigFor("friend", host, { ...friend, show: false }).name).toBe("Tèo");
  });
  it("ẩn nhân vật ở cả video thì bạn diễn cũng ẩn", () => {
    expect(rigFor("friend", { ...host, show: false }, friend).show).toBe(false);
  });
});
