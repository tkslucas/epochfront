import { describe, expect, it } from "vitest";
import { footprintOf } from "../models/kit/Footprint";
import { Mesh } from "../models/kit/Mesh";
import { P } from "../models/kit/Paint";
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

describe("field", () => {
  it("fills in a shore under a building that reaches over the sea, and takes it back", () => {
    const field = land((x) => x > 60);
    const depth = field.coast.slice();
    field.level(tile(57, 40), 8, true);
    expect(field.filled(tile(64, 40))).toBe(true);
    expect(field.isLand(tile(64, 40))).toBe(false);
    expect(field.filled(tile(57, 40))).toBe(false);
    expect(field.coast[tile(64, 70)]).toBe(depth[tile(64, 70)]);
    field.release(tile(57, 40));
    expect(field.coast).toEqual(depth);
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

  it("presses the ground of a model where it stands, and lifts it again", () => {
    const soil = world();
    const m = new Mesh(1);
    m.box(0, 0, 0, 8, 0.1, 8, P.paving);
    m.box(0, 0, 0, 2, 3, 2, P.brick);
    const foot = footprintOf(m.build());
    const at = (x: number, y: number, k: number) => (soil.texture.image.data as Uint8Array)[tile(x, y) * 4 + k];
    soil.imprint(7, 60, 45, 0, 2, foot, false);
    soil.update();
    // Paving shows between the walls and the rim, but nothing past it, where there is no model.
    expect(at(65, 45, 2)).toBeGreaterThan(150);
    expect(at(69, 45, 2)).toBe(0);
    expect(at(60, 45, 3)).toBeGreaterThan(200);
    expect(at(66, 45, 3)).toBe(0);
    soil.lift(7);
    soil.imprint(-1, 60, 45, 0, 2, foot, true);
    soil.update();
    expect([at(65, 45, 0), at(65, 45, 2)]).toEqual([0, 0]);
    expect(at(60, 45, 3)).toBeGreaterThan(200);
  });

  it("shows the most trodden earth as bare, not as grass", () => {
    const soil = world();
    const [none, all] = [0, 1].map((v) => new Float32Array(32 * 32).fill(v));
    soil.imprint(7, 60, 45, 0, 2, { side: 32, laid: none, worn: all, shade: none }, false);
    soil.update();
    expect((soil.texture.image.data as Uint8Array)[tile(60, 45) * 4]).toBe(255);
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
        if (data[tile(x, y) * 4 + 1] === 0) continue;
        fields++;
        // The shader asks at the middle of a plot, for all of it.
        expect(data[tile(plot.x | 0, plot.z | 0) * 4 + 1]).toBe(255);
      }
    }
    expect(fields).toBeGreaterThan(40);
  });
});
