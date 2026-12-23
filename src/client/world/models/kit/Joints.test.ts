import { LANDMARK_IDS } from "@openfront/engine-api/epoch/Landmarks";
import { RESOURCE_IDS } from "@openfront/engine-api/epoch/Resources";
import { buildingDef } from "@openfront/engine-api/epoch/Structures";
import { WONDER_IDS } from "@openfront/engine-api/epoch/Wonders";
import type { UnitType } from "@openfront/engine-api/game/GameTypes";
import { describe, expect, it } from "vitest";
import {
  STRUCTURE_TYPES,
  landmarkModel,
  resourceModel,
  structureModel,
  villageModel,
  wonderModel,
} from "..";
import { type Parts, bake } from "./Bake";
import type { Joint } from "./Joints";
import { Mesh } from "./Mesh";
import { loose, spin } from "./Motion";
import { P } from "./Paint";

const stagesOf = (type: UnitType): number[] => [
  ...Array((buildingDef(type)?.turns?.length ?? 0) + 1).keys(),
];

describe("what moves", () => {
  it("comes after what stands still, and what is small last", () => {
    const m = new Mesh(1);
    const box = (x: number) => () => m.box(x, 0, 0, 1, 1, 1, P.brick);
    m.move(loose(spin([0, 0, 0], [0, 1, 0], 1)), box(-3));
    m.move(spin([0, 0, 0], [0, 1, 0], 1), box(0));
    box(3)();
    const g = bake(m.build());
    const { still, hung } = g.userData.parts as Parts;
    const index = g.index!.array;
    const joints = [
      [0, still],
      [still, hung],
      [hung, index.length],
    ].map(([from, to]) => [
      ...new Set(
        [...index.slice(from, to)].map((i) => g.attributes.aJoint.getX(i)),
      ),
    ]);
    expect(joints.map((j) => j.length)).toEqual([1, 1, 1]);
    expect(joints[0]).toEqual([0]);
    expect(joints[2][0]).toBeLessThan(joints[1][0]);
  });

  it("has room for every model", () => {
    const all = [
      ...STRUCTURE_TYPES.flatMap((type) =>
        [0, 1, 2, 3, 4].flatMap((age) =>
          [0, 1, 2, 3].flatMap((tier) =>
            stagesOf(type).map((stage) => structureModel(type, age, tier, stage)),
          ),
        ),
      ),
      ...WONDER_IDS.map(wonderModel),
      ...LANDMARK_IDS.map(landmarkModel),
      ...RESOURCE_IDS.map(resourceModel),
      ...([0, 1, 2] as const).map(villageModel),
    ];
    for (const g of new Set(all)) {
      const joints = g.userData.joints as readonly Joint[] | undefined;
      if (joints === undefined || joints.length === 0) continue;
      expect(bake(g).attributes.aJoint, g.name).toBeDefined();
    }
  }, 60_000);

  it("is there in every wonder", () => {
    for (const id of WONDER_IDS)
      expect(
        (wonderModel(id).userData.joints as readonly Joint[]).length,
        id,
      ).toBeGreaterThan(3);
  });
});
