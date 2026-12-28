import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import { ACCESSORIES, Character, EXPRESSIONS, OUTFITS, SPECIES, speciesOf } from "./Character";

const spec = { species: "cat" as const, color: "#F4A261", accent: "#2A9D8F", accessory: "glasses" as const, expression: "cheeky" as const };

describe("Character (thư viện nhân vật)", () => {
  it("cùng thông số + cùng thời điểm -> cùng một hình (nhất quán qua các tập)", () => {
    const a = renderToStaticMarkup(<Character spec={spec} t={1.25} pose="wave" size={300} />);
    const b = renderToStaticMarkup(<Character spec={{ ...spec }} t={1.25} pose="wave" size={300} />);
    expect(a).toBe(b);
    expect(a).toContain('data-species="cat"');
    expect(a).toContain('data-part="glasses"');
  });

  it("mọi loài, phụ kiện, biểu cảm đều vẽ được", () => {
    for (const species of SPECIES)
      for (const accessory of ACCESSORIES)
        for (const expression of EXPRESSIONS) {
          const html = renderToStaticMarkup(<Character spec={{ species, color: "#FAD85D", accent: "#2BB673", accessory, expression }} t={0.5} size={120} />);
          expect(html).toContain(`data-species="${species}"`);
          if (accessory !== "none") expect(html).toContain(`data-part="${accessory}"`);
        }
  });

  it("đổi màu -> đổi hình; loài lạ -> vẹt mặc định", () => {
    const a = renderToStaticMarkup(<Character spec={spec} t={0} size={200} />);
    const b = renderToStaticMarkup(<Character spec={{ ...spec, color: "#000000" }} t={0} size={200} />);
    expect(a).not.toBe(b);
    expect(speciesOf({ species: "dragon" as never, color: "#fff000", accent: "#000000" })).toBe("parrot");
  });

  it("loài mới + trang phục vẽ được, cùng thông số -> cùng hình", () => {
    for (const species of ["rabbit", "fox", "chicken", "penguin", "dino", "dolphin"] as const) {
      const html = renderToStaticMarkup(<Character spec={{ species, color: "#F4A261", accent: "#2A9D8F" }} t={0.7} pose="wave" size={150} />);
      expect(html).toContain(`data-species="${species}"`);
    }
    for (const species of ["parrot", "cat", "robot"] as const)
      for (const outfit of OUTFITS) {
        const spec2 = { species, color: "#FAD85D", accent: "#2BB673", outfit, outfitColor: "#3A86FF" };
        const a = renderToStaticMarkup(<Character spec={spec2} t={1} size={120} />);
        if (outfit !== "none") expect(a).toContain(`data-part="outfit-${outfit}"`);
        else expect(a).not.toContain('data-part="outfit-');
        expect(renderToStaticMarkup(<Character spec={{ ...spec2 }} t={1} size={120} />)).toBe(a);
      }
  });
});
