import { UnitType } from "@openfront/engine-api/game/GameTypes";
import type { BufferGeometry } from "three";
import { describe, expect, it, vi } from "vitest";
import { structureModel } from "../../models";
import { bake } from "../../models/kit/Bake";
import { HASTE, Versions, lodOf } from "./Lod";

const CLOSE = 20;
const FAR = 2;

describe("versions of models", () => {
  /** One that no other test has touched. */
  const fresh = (age: number) => structureModel(UnitType.City, age, 3);

  it("have fewer triangles from afar", () => {
    const model = fresh(0);
    const count = [CLOSE, 5, FAR].map((px) => lodOf(model, px).attributes.position.count);
    expect(count[0]).toBe(model.attributes.position.count);
    expect(count[1]).toBeLessThan(count[0] * 0.8);
    expect(count[2]).toBeLessThan(count[1] * 0.8);
  });

  it("are made once", () => {
    const model = fresh(1);
    const versions = new Versions();
    const close = versions.of(model, CLOSE);
    versions.begin();
    const far = versions.of(model, FAR);
    expect(far).not.toBe(close);
    expect(versions.of(model, CLOSE + 5)).toBe(close);
    expect(versions.of(model, FAR)).toBe(far);
  });

  it("stand in for each other while a frame has no time left", () => {
    const now = vi.spyOn(performance, "now");
    let clock = 0;
    now.mockImplementation(() => (clock += HASTE));
    const model = fresh(2);
    const versions = new Versions();
    versions.begin();
    const far = versions.of(model, FAR);
    versions.of(fresh(3), FAR);
    expect(versions.of(model, CLOSE)).toBe(far);
    versions.begin();
    expect(versions.of(model, CLOSE)).not.toBe(far);
    now.mockRestore();
  });

  /** Frames with nothing new in view. */
  const idle = (versions: Versions) => {
    for (let i = 0; i < 300; i++) versions.begin();
  };
  /** Whether all versions are there. */
  const ready = (versions: Versions, g: BufferGeometry) => {
    const now = vi.spyOn(performance, "now");
    for (const px of [CLOSE, 5, FAR]) versions.of(g, px);
    const { calls } = now.mock;
    now.mockRestore();
    return calls.length === 0;
  };

  it("are ready for other distances after some quiet frames", () => {
    const model = fresh(4);
    const versions = new Versions();
    const far = versions.of(model, FAR);
    idle(versions);
    expect(ready(versions, model)).toBe(true);
    // The next game goes on with them, though the model has let go of its corners.
    expect(model.attributes.position.array).toHaveLength(0);
    expect(new Versions().of(model, FAR)).toBe(far);
    expect(bake(model).index!.count).toBeGreaterThan(far.index!.count);
  });

  it("are made before anyone sees the model", () => {
    const versions = new Versions();
    const made: BufferGeometry[] = [];
    for (const age of [2, 3]) versions.plan(() => (made.push(structureModel(UnitType.Port, age, 2)), made[made.length - 1]));
    expect(made).toHaveLength(0);
    idle(versions);
    expect(made).toHaveLength(2);
    for (const g of made) expect(ready(versions, g)).toBe(true);
  });

  it("don't get mixed up when a frame needs what is still in work", () => {
    const g = fresh(6);
    const now = vi.spyOn(performance, "now");
    let clock = 0;
    now.mockImplementation(() => (clock += 10));
    const versions = new Versions();
    versions.expect(g);
    for (let i = 0; i < 4; i++) versions.begin();
    const close = versions.of(g, CLOSE);
    now.mockRestore();
    idle(versions);
    expect(versions.of(g, CLOSE)).toBe(close);
    expect(close).toBe(bake(g));
    expect(versions.of(g, FAR)).not.toBe(close);
  });
});
