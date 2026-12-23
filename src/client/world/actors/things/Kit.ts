import type { BufferGeometry } from "three";
import type { Source } from "../../models/kit/Mesh";
import type { Env } from "../core/Env";
import type { Models } from "../core/Models";
import type { Fx } from "../fx/Fx";
import type { Shadows } from "../fx/Shadows";
import type { Wakes } from "../fx/Wakes";
import type { Badges } from "../overlay/Badges";
import type { Labels } from "../overlay/Labels";
import type { Bars } from "../overlay/Bars";

/** The drawing tools every kind of thing shares. */
export interface Kit {
  env: Env;
  models: Models;
  shadows: Shadows;
  wakes: Wakes;
  fx: Fx;
  badges: Badges;
  labels: Labels;
  bars: Bars;
}

export interface Shape3 {
  radius: number;
  height: number;
  /** Tops of its chimneys, in its own frame. */
  smoke: readonly (readonly [number, number, number])[];
  /** Hearths, fires and falling water that send something up. */
  sources: readonly Source[];
}

const shapes = new WeakMap<BufferGeometry, Shape3>();

export function shapeOf(g: BufferGeometry): Shape3 {
  let s = shapes.get(g);
  if (s === undefined) {
    if (g.boundingBox === null) g.computeBoundingBox();
    const b = g.boundingBox!;
    s = {
      radius: Math.max(0.5, (b.max.x - b.min.x + b.max.z - b.min.z) / 4),
      height: Math.max(0.3, b.max.y),
      smoke: (g.userData.smoke as Shape3["smoke"] | undefined) ?? [],
      sources: (g.userData.sources as Shape3["sources"] | undefined) ?? [],
    };
    shapes.set(g, s);
  }
  return s;
}
