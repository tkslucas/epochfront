import { UnitType } from "@openfront/engine-api/game/GameTypes";
import { describe, expect, it } from "vitest";
import { structureModel } from "..";
import { bake, SPAN } from "./Bake";
import { Mesh } from "./Mesh";
import { P } from "./Paint";

/** Openness of the corners at a place that face a way. */
function openness(
  g: ReturnType<typeof bake>,
  at: (x: number, y: number, z: number) => boolean,
  up: boolean,
): number[] {
  const { aSpot, aFace } = g.attributes;
  const out: number[] = [];
  for (let i = 0; i < aSpot.count; i++)
    if (
      at(aSpot.getX(i) * SPAN, aSpot.getY(i) * SPAN, aSpot.getZ(i) * SPAN) &&
      aFace.getY(i) > 0.9 === up
    )
      out.push((Math.round(aSpot.getW(i) * 32767) % 128) / 127);
  return out;
}

describe("baked models", () => {
  const m = new Mesh(1);
  m.box(0, -0.3, 0, 8, 0.4, 8, P.paving);
  m.box(0, 0.1, 0, 2, 2, 2, P.brick);
  m.box(3, 0.1, 3, 0.2, 0.1, 0.2, P.lamp);
  m.box(-3, 0.1, -3, 0.4, 0.4, 0.4, P.gold);
  m.box(-3, 0.1, 3, 0.4, 0.4, 0.4, P.glass);
  const raw = m.build();
  const g = bake(raw);

  it("keep their shape and share their corners", () => {
    const { aSpot } = g.attributes;
    expect(g.index!.count / 3).toBeGreaterThanOrEqual(
      raw.attributes.position.count / 3,
    );
    expect(aSpot.count).toBeLessThan(g.index!.count * 0.75);
    expect(Math.max(...g.index!.array)).toBeLessThan(aSpot.count);
    let high = 0;
    for (let i = 0; i < aSpot.count; i++)
      high = Math.max(high, aSpot.getY(i) * SPAN);
    expect(high).toBeCloseTo(2.1, 2);
    expect(bake(raw)).toBe(g);
  });

  it("darken where things meet", () => {
    const reach = (x: number, z: number) => Math.max(Math.abs(x), Math.abs(z));
    const near = openness(
      g,
      (x, y, z) =>
        Math.abs(y - 0.1) < 0.01 && reach(x, z) < 1.6 && reach(x, z) > 0.95,
      true,
    );
    const far = openness(
      g,
      (x, y, z) => Math.abs(y - 0.1) < 0.01 && Math.hypot(x, z) > 5.4,
      true,
    );
    expect(near.length).toBeGreaterThan(0);
    expect(Math.min(...near)).toBeLessThan(0.75);
    expect(Math.min(...far)).toBeGreaterThan(0.9);
    const foot = openness(
      g,
      (x, y) => Math.abs(y - 0.1) < 0.01 && Math.abs(Math.abs(x) - 1) < 0.01,
      false,
    );
    const brow = openness(
      g,
      (x, y) => Math.abs(y - 2.1) < 0.01 && Math.abs(Math.abs(x) - 1) < 0.01,
      false,
    );
    expect(Math.max(...foot)).toBeLessThan(Math.min(...brow));
  });

  it("tell what glows from what mirrors, and glass from metal", () => {
    const at = (x: number, z: number) => {
      const { aSpot, aFace } = g.attributes;
      for (let i = 0; i < aSpot.count; i++)
        if (
          Math.hypot(aSpot.getX(i) * SPAN - x, aSpot.getZ(i) * SPAN - z) <
            0.4 &&
          aSpot.getY(i) * SPAN > 0.15
        )
          return aFace.getW(i);
      return 0;
    };
    expect(at(3, 3)).toBeGreaterThan(0.5);
    expect(at(-3, -3)).toBeLessThan(-0.3);
    expect(at(-3, -3)).toBeGreaterThan(-0.5);
    expect(at(-3, 3)).toBeLessThan(-0.6);
  });

  it("stay small and quick to draw", () => {
    for (const age of [0, 3, 7]) {
      const city = structureModel(UnitType.City, age, 3);
      const b = bake(city);
      const before = city.attributes.position.count;
      expect(b.index!.count).toBeLessThan(before * 1.6);
      expect(b.attributes.aSpot.count).toBeLessThan(before);
      expect(
        b.attributes.aSpot.array.byteLength +
          b.attributes.aFace.array.byteLength +
          b.attributes.aHue.array.byteLength,
      ).toBeLessThan(before * 44 * 0.4);
    }
  });
});
