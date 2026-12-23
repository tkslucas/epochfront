import type { BufferGeometry } from "three";
import type { Source } from "../../models/kit/Mesh";
import { rand } from "../core/Env";
import { SMOKE, STEAM } from "../fx/Puffs";
import { Spark } from "../fx/Sparks";
import { type Kit, shapeOf } from "./Kit";

/** Pixels a tile from which it is worth it. */
const CLOSE = 9;
/** How often each sends something up, a second. */
const RATE: Record<Source["what"], number> = { hearth: 2.1, fire: 2.6, forge: 0.9, mist: 1.4, steam: 1.1, incense: 1.2 };
const HAZE = { r: 0.8, g: 0.84, b: 0.86 };
/** No more of its places than this are at it together, for so many seconds. */
const MOST = 3;
const SHIFT = 9;

/** What rises from a model seen up close: smoke of hearths, embers, sparks of work, mist and steam. */
export function breathe(kit: Kit, g: BufferGeometry, x: number, y: number, z: number, yaw: number, size: number, px: number): void {
  const { env, fx } = kit;
  if (px < CLOSE || !env.lively || !env.context.quality.high) return;
  const { sources } = shapeOf(g);
  if (sources.length === 0) return;
  // A few places take turns, so that a town costs no more than a farm and each makes a column.
  const many = Math.min(MOST, sources.length);
  const turn = Math.floor(env.time / SHIFT + x) * many + Math.floor(Math.random() * many);
  const { what, at } = sources[turn % sources.length];
  if (Math.random() > env.dt * RATE[what] * many) return;
  const c = Math.cos(yaw);
  const n = Math.sin(yaw);
  const sx = x + (at[0] * c + at[2] * n) * size;
  const sy = y + at[1] * size;
  const sz = z + (at[2] * c - at[0] * n) * size;
  switch (what) {
    case "hearth":
      fx.puffs.puff(sx, sy, sz, 0.16, rand(0.55, 0.7), 0.06, rand(2, 2.7), 0.04 * size, rand(0.11, 0.17) * size, 0, SMOKE, 0.25);
      break;
    case "fire":
      if (Math.random() < 0.3) fx.puffs.puff(sx, sy + 0.1, sz, 0.12, rand(0.6, 0.9), 0.05, rand(1.6, 2.4), 0.04 * size, rand(0.12, 0.2) * size, 0.15, SMOKE, 0.3);
      else fx.sparks.spark(Spark.Ember, sx + rand(-0.1, 0.1), sy, sz + rand(-0.1, 0.1), rand(0, 0.35), rand(0.6, 1.3), rand(-0.1, 0.2), rand(0.9, 1.7), 0.05, 1.6, 0.6, 0.14, 0, 0.3, 1.2);
      break;
    case "forge":
      for (let i = 0, a = rand(0, 6.28); i < 6; i++) fx.sparks.spark(Spark.Streak, sx, sy, sz, Math.cos(a + i * 0.4) * rand(0.6, 1.6), rand(0.8, 2.2), Math.sin(a + i * 0.4) * rand(0.6, 1.6), rand(0.25, 0.55), 0.035, 1.8, 1.1, 0.4, 6, 0.5, 1);
      break;
    case "mist":
      fx.puffs.puff(sx + rand(-0.5, 0.5) * size, sy, sz + rand(-0.2, 0.4) * size, rand(-0.25, 0.35), rand(0.25, 0.6), rand(0, 0.3), rand(1.4, 2.4), 0.08 * size, rand(0.2, 0.36) * size, 0, HAZE, 0.6);
      break;
    case "steam":
      fx.puffs.puff(sx, sy, sz, rand(0, 0.3), rand(0.5, 1), rand(-0.1, 0.2), rand(1.6, 2.6), 0.07 * size, rand(0.22, 0.4) * size, 0, STEAM, 0.5);
      break;
    case "incense":
      fx.puffs.puff(sx, sy, sz, rand(0.02, 0.14), rand(0.45, 0.6), rand(-0.04, 0.08), rand(2.4, 3.4), 0.03, rand(0.09, 0.14) * size, 0, HAZE, 0.2);
  }
}
