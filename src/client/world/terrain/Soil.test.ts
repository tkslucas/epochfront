import { describe, expect, it } from "vitest";
import { Climate } from "./Climate";
import { Field } from "./Field";
import { plotAt, Soil } from "./Soil";
import { trail } from "./Trail";

const W = 120;
const H = 90;
const PLAIN = 0x80 | 2;

/** Plains, with water wherever `wet` says so. */
function land(wet: (x: number, y: number) => boolean = () => false): Field {
  return new Field(W, H, Uint8Array.from({ length: W * H }, (_, i) => (wet(i % W, Math.floor(i / W)) ? 4 : PLAIN)));
}
const tile = (x: number, y: number) => y * W + x;
const untrodden = () => 0;

describe("trail", () => {
  it("goes around a lake without a wet foot", () => {
    const field = land((x, y) => x > 50 && x < 60 && y > 32);
    const way = trail(field, untrodden, [40, 40], [70, 40])!;
    expect(way).not.toBeNull();
    expect([way[0], way[1]]).toEqual([70.5, 40.5]);
    expect([way[way.length - 2], way[way.length - 1]]).toEqual([40.5, 40.5]);
    for (let i = 0; i < way.length; i += 2) expect(field.isLand(tile(way[i] | 0, way[i + 1] | 0)), `${way[i]} ${way[i + 1]}`).toBe(true);
  });

  it("finds none across a sea", () => {
    expect(trail(land((x) => x > 50 && x < 60), untrodden, [40, 40], [70, 40])).toBeNull();
  });
});

describe("soil", () => {
  const world = () => {
    const field = land();
    return new Soil(field, new Climate(W, H, 3));
  };

  it("joins the buildings of one people by a way that trees keep off", () => {
    const soil = world();
    soil.settle(tile(30, 40), 3, 1, 7);
    soil.settle(tile(60, 40), 3, 1, 0);
    soil.settle(tile(30, 75), 3, 2, 0);
    expect(soil.update().length).toBeGreaterThan(0);
    // Somewhere on each column between them, and on none of the rows toward a stranger.
    for (let x = 34; x < 57; x++) expect(Array.from({ length: 40 }, (_, k) => soil.open(tile(x, 20 + k))).some(Boolean), `column ${x}`).toBe(true);
    expect(Array.from({ length: W }, (_, x) => soil.open(tile(x, 62))).some(Boolean)).toBe(false);
  });

  it("joins what was there before the city, and what changed hands", () => {
    const soil = world();
    const joined = () => Array.from({ length: 40 }, (_, k) => soil.open(tile(45, 20 + k))).some(Boolean);
    soil.settle(tile(30, 40), 3, 1, 0);
    soil.update();
    soil.settle(tile(60, 40), 3, 2, 1);
    soil.update();
    expect(joined()).toBe(false);
    soil.settle(tile(30, 40), 3, 2, 0);
    soil.update();
    expect(joined()).toBe(true);
  });

  it("leaves no trace of a place that is gone", () => {
    const soil = world();
    soil.settle(tile(30, 40), 3, 1, 7);
    soil.settle(tile(60, 40), 3, 1, 0);
    soil.update();
    soil.leave(tile(30, 40));
    soil.leave(tile(60, 40));
    soil.update();
    expect((soil.texture.image.data as Uint8Array).every((v) => v === 0)).toBe(true);
    expect(soil.update()).toHaveLength(0);
  });

  it("plows whole plots around a city", () => {
    const soil = world();
    soil.settle(tile(60, 45), 3, 1, 9);
    soil.update();
    const data = soil.texture.image.data as Uint8Array;
    let fields = 0;
    for (let y = 30; y < 60; y++) {
      for (let x = 45; x < 75; x++) {
        const plot = plotAt(x + 0.5, y + 0.5);
        const middle = plotAt(plot.x, plot.z);
        expect([middle.col, middle.row]).toEqual([plot.col, plot.row]);
        if (data[tile(x, y) * 2 + 1] === 0) continue;
        fields++;
        // The shader asks at the middle of a plot, for all of it.
        expect(data[tile(plot.x | 0, plot.z | 0) * 2 + 1]).toBe(255);
      }
    }
    expect(fields).toBeGreaterThan(40);
  });
});
