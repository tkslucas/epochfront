import type { BufferGeometry } from "three";
import { Mesh } from "../../models/kit/Mesh";
import { P } from "../../models/kit/Paint";
import { flag } from "../../models/kit/Parts";

let raised: BufferGeometry | null = null;
/** The flag a new owner plants on what was taken, one high. */
export function standard(): BufferGeometry {
  if (raised !== null) return raised;
  const m = new Mesh(3);
  flag(m, 0, 0, 0, 1, { w: 0.62, d: 0.4, t: 0.028, pole: P.gold });
  return (raised = m.build());
}

let broken: BufferGeometry | null = null;
/** A lump of what falls down. */
export function rubble(): BufferGeometry {
  if (broken !== null) return broken;
  const m = new Mesh(9);
  m.blob(0, 0, 0, [0.5, 0.36, 0.42], P.stone, { rough: 0.3, facets: 0.2 });
  return (broken = m.build());
}
