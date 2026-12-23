import type { BufferGeometry } from "three";
import { describe, expect, it } from "vitest";
import { TREES, Tree, treeShapes } from "./Trees";

const size = (g: BufferGeometry) => {
  g.computeBoundingBox();
  return g.boundingBox!;
};

describe("trees", () => {
  const shapes = treeShapes();

  it("come in every kind, near and far", () => {
    expect(shapes).toHaveLength(TREES);
    for (const { near, far } of shapes) {
      expect(near.index!.count / 3).toBeLessThanOrEqual(100);
      expect(far.index!.count / 3).toBeLessThanOrEqual(40);
      for (const g of [near, far]) {
        const count = g.getAttribute("position").count;
        for (const [name, width] of [["position", 3], ["normal", 3], ["paint", 2]] as const) {
          const a = g.getAttribute(name);
          expect(a.itemSize).toBe(width);
          expect(a.count).toBe(count);
          expect(a.array.every(Number.isFinite)).toBe(true);
        }
        expect(Math.max(...g.index!.array)).toBeLessThan(count);
        expect(g.getAttribute("paint").array.every((v) => v >= 0 && v <= 1)).toBe(true);
      }
    }
  });

  it("look alike from near and far, or they would jump as the camera moves", () => {
    for (const [kind, { near, far }] of shapes.entries()) {
      const a = size(near);
      const b = size(far);
      expect(Math.abs(a.max.y - b.max.y), `${kind} height`).toBeLessThan(0.2);
      expect(Math.abs(a.max.x - a.min.x - (b.max.x - b.min.x)), `${kind} width`).toBeLessThan(0.4);
    }
  });

  it("have faces that look outward", () => {
    for (const [kind, { near }] of shapes.entries()) {
      if (kind === Tree.Palm) continue;
      const p = near.getAttribute("position");
      const n = near.getAttribute("normal");
      const index = near.index!.array;
      let wrong = 0;
      for (let i = 0; i < index.length; i += 3) {
        const [a, b, c] = [index[i], index[i + 1], index[i + 2]];
        const u = [p.getX(b) - p.getX(a), p.getY(b) - p.getY(a), p.getZ(b) - p.getZ(a)];
        const v = [p.getX(c) - p.getX(a), p.getY(c) - p.getY(a), p.getZ(c) - p.getZ(a)];
        const face = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
        const out = [0, 1, 2].map((k) => [a, b, c].reduce((s, q) => s + n.getComponent(q, k), 0));
        if (face[0] * out[0] + face[1] * out[1] + face[2] * out[2] <= 0) wrong++;
      }
      expect(wrong, `${kind}`).toBe(0);
    }
  });
});
