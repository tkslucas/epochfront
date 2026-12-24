import { TECHS } from "@openfront/engine-api/epoch/Techs";
import { describe, expect, it } from "vitest";
import { landFor } from "./unknownLand";
import { VIGNETTES } from "./vignettes";

describe("the chart of what is still unknown", () => {
  it("has a drawing for every technology it can lie over", () => {
    const missing = TECHS.filter((t) => t.age >= 2 && !(t.id in VIGNETTES));
    expect(missing).toEqual([]);
  });

  it("puts land under what stands and sea under what floats", () => {
    const places = [
      { x: 200, y: 160, afloat: false },
      { x: 500, y: 160, afloat: true },
      { x: 500, y: 300, afloat: false },
    ];
    const land = landFor({ places, width: 700, height: 420 });
    const solid = (x: number, y: number) =>
      land.rgba[(Math.floor(y / 2) * land.width + Math.floor(x / 2)) * 4 + 3] >
      0;
    for (const { x, y, afloat } of places) {
      for (const dx of [-25, 0, 25]) expect(solid(x + dx, y)).toBe(!afloat);
    }
  });
});
