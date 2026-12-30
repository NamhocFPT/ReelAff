import { describe, expect, it } from "vitest";

import { ACTIONS, PROPS, STAGES } from "../../acting/catalog";
import { PROP_IDS } from "../../acting/props";
import { actingSchema } from "./schema";
import { fadeOut, OVERLAP, TRANSITION_FRAMES } from "./transitions";

describe("nối cảnh", () => {
  it("mờ qua đen: cảnh trước chỉ tối dần ở vài khung cuối", () => {
    expect(fadeOut(0, 90)).toBe(1);
    expect(fadeOut(80, 90)).toBe(1);
    expect(fadeOut(89, 90)).toBeLessThan(0.3);
    expect(fadeOut(90, 90)).toBe(0);
  });
  it("lướt / zoom / quét đè lên cảnh trước; cắt thẳng và mờ thì không", () => {
    expect([...OVERLAP].sort()).toEqual(["slide", "wipe", "zoom"]);
    expect(TRANSITION_FRAMES).toBeLessThanOrEqual(10);
  });
});

describe("hình theo nội dung", () => {
  it("bối cảnh, đạo cụ, trang phục mới có trong danh mục và có hình vẽ", () => {
    expect(STAGES).toEqual(expect.arrayContaining(["palace", "courtroom"]));
    for (const p of ["throne", "gavel", "scales", "toilet", "can", "scroll"]) {
      expect(PROPS).toContain(p);
      expect(PROP_IDS).toContain(p);
    }
    expect(ACTIONS.find((a) => a.id === "rule")?.costume).toBe("crown");
  });
  it("hoạt cảnh nhận trang phục và danh sách đạo cụ rỗng (cố ý không đạo cụ)", () => {
    expect(actingSchema.parse({ action: "rule", costume: "crown", props: [] })).toMatchObject({ costume: "crown", props: [] });
    expect(() => actingSchema.parse({ action: "rule", costume: "cape" })).toThrow();
  });
});
