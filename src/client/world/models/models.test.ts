import { LANDMARK_IDS } from "@openfront/engine-api/epoch/Landmarks";
import { RESOURCE_IDS } from "@openfront/engine-api/epoch/Resources";
import { buildingDef } from "@openfront/engine-api/epoch/Structures";
import { WONDER_IDS } from "@openfront/engine-api/epoch/Wonders";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import type { BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import {
  STRUCTURE_TYPES,
  UNIT_MODEL_KINDS,
  bannerModel,
  landmarkModel,
  resourceModel,
  rockModel,
  structureModel,
  treeModel,
  unitModel,
  villageModel,
  wonderModel,
} from "./index";

const AGES = [0, 1, 2, 3, 4, 5, 6];
const SIZES = { position: 3, normal: 3, color: 3, tint: 1, glow: 1 };

interface Limits {
  triangles: number;
  radius: number;
  floor?: number;
}

function check(
  name: string,
  g: BufferGeometry,
  { triangles, radius, floor = 0.8 }: Limits,
) {
  const count = g.attributes.position.count;
  expect(g.index, name).toBeNull();
  for (const [key, size] of Object.entries(SIZES)) {
    const a = g.attributes[key];
    expect(a, `${name} ${key}`).toBeDefined();
    expect(a.itemSize).toBe(size);
    expect(a.count).toBe(count);
    expect(a.array.every(Number.isFinite), `${name} ${key} finite`).toBe(true);
  }
  for (const key of ["tint", "glow"])
    expect(
      g.attributes[key].array.every((v) => v >= 0 && v <= 1),
      `${name} ${key} range`,
    ).toBe(true);
  expect(count / 3, `${name} triangles`).toBeLessThanOrEqual(triangles);
  expect(count / 3, `${name} triangles`).toBeGreaterThan(8);
  const p = g.attributes.position.array;
  let far = 0;
  let low = 0;
  for (let i = 0; i < p.length; i += 3) {
    far = Math.max(far, Math.hypot(p[i], p[i + 2]));
    low = Math.min(low, p[i + 1]);
  }
  expect(far, `${name} radius`).toBeLessThanOrEqual(radius);
  expect(low, `${name} floor`).toBeGreaterThanOrEqual(-floor - 0.02);
}

/** Share of upward-facing area that takes the owner's color. */
function ownerShare(g: BufferGeometry): number {
  const p = g.attributes.position.array;
  const tint = g.attributes.tint.array;
  let all = 0;
  let owned = 0;
  for (let i = 0; i < p.length; i += 9) {
    const up =
      ((p[i + 5] - p[i + 2]) * (p[i + 6] - p[i]) -
        (p[i + 3] - p[i]) * (p[i + 8] - p[i + 2])) /
      2;
    if (up <= 0) continue;
    all += up;
    owned += up * tint[i / 3];
  }
  return owned / all;
}

describe("models", () => {
  for (const type of STRUCTURE_TYPES)
    it.each([false, true])(
      `${type} in every age and size, turned %s`,
      (turned) => {
        const from = buildingDef(type)!.from;
        for (const age of AGES)
          for (const tier of [0, 1, 2, 3]) {
            const g = structureModel(type, age, tier, turned);
            const name = `${type} ${age}.${tier}`;
            check(name, g, {
              triangles: type === UnitType.City ? 1800 : 1500,
              radius: 5.25,
            });
            expect(ownerShare(g), `${name} owner color`).toBeGreaterThan(0.03);
            expect(g).toBe(
              structureModel(type, Math.max(age, from), tier, turned),
            );
          }
      },
    );

  it("wonders", () => {
    for (const id of WONDER_IDS)
      check(id, wonderModel(id), { triangles: 4500, radius: 7.15 });
  });
  it("landmarks", () => {
    for (const id of LANDMARK_IDS)
      check(id, landmarkModel(id), { triangles: 3000, radius: 8 });
  });
  it("resources and villages", () => {
    for (const id of RESOURCE_IDS)
      check(id, resourceModel(id), { triangles: 750, radius: 3 });
    for (const v of [0, 1, 2] as const)
      check(`village ${v}`, villageModel(v), { triangles: 500, radius: 3 });
  });
  it("units", () => {
    for (const kind of UNIT_MODEL_KINDS)
      for (const age of AGES) {
        const figure = ["soldier", "heavy", "spy"].includes(kind);
        check(`${kind} ${age}`, unitModel(kind, age), {
          triangles: figure ? 120 : 550,
          radius: figure ? 1.4 : 2.45,
        });
      }
  });
  it("smoke comes from inside the model", () => {
    const smoking = [
      structureModel(UnitType.City, 4, 3),
      structureModel(UnitType.Port, 4, 3),
      ...[4, 5, 6].map((age) => structureModel(UnitType.Factory, age, 3, true)),
      unitModel("transport", 4),
      unitModel("train_engine", 4),
      landmarkModel("volcano"),
      landmarkModel("geysers"),
    ];
    for (const g of smoking) {
      const smoke = g.userData.smoke as [number, number, number][];
      expect(smoke.length, g.name).toBeGreaterThan(0);
      const box = g.boundingBox!.clone().expandByScalar(0.2);
      for (const [x, y, z] of smoke) {
        expect(x > box.min.x && x < box.max.x, g.name).toBe(true);
        expect(y > 0 && y < box.max.y, g.name).toBe(true);
        expect(z > box.min.z && z < box.max.z, g.name).toBe(true);
      }
    }
    expect(unitModel("soldier", 0).userData.smoke).toBeUndefined();
  });
  it("nature", () => {
    for (const kind of ["pine", "broadleaf", "palm", "dead"] as const)
      for (const v of [0, 1, 2, 3]) {
        const g = treeModel(kind, v);
        check(`${kind} ${v}`, g, { triangles: 70, radius: 1 });
        expect(g.boundingBox!.max.y).toBeLessThanOrEqual(1.5);
        expect(g.boundingBox!.max.y).toBeGreaterThanOrEqual(0.6);
      }
    for (const v of [0, 1, 2, 3])
      check(`rock ${v}`, rockModel(v), { triangles: 70, radius: 1 });
    check("banner", bannerModel(), { triangles: 100, radius: 1.6 });
  });
});
