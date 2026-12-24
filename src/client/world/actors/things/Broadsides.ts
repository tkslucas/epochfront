import { hash, rand, smooth } from "../core/Env";
import { POWDER, SMOKE, SOOT, STEAM } from "../fx/Puffs";
import { Spark } from "../fx/Sparks";
import type { Kit } from "./Kit";

/** A ship as others shoot at it; all in tiles. */
export interface Hull {
  id: number;
  x: number;
  z: number;
  yaw: number;
  long: number;
  /** Half its width, and how high its deck is. */
  beam: number;
  deck: number;
}

interface Volley {
  shots: number;
  /** Seconds from one gun to the next. */
  gap: number;
  /** Height of the flight, as a share of its length. */
  arc: number;
  width: number;
  tail: number;
  glow: number;
  color: readonly [number, number, number];
  /** Of the flash at each gun, against the length of the ship; 0 for bows. */
  flash: number;
}
/** What ships shoot with, by age: fire arrows, cannons, turrets, beams. */
const VOLLEYS: readonly Volley[] = [
  { shots: 6, gap: 0.05, arc: 0.2, width: 0.13, tail: 0.13, glow: 0.35, color: [1, 0.36, 0.05], flash: 0 },
  { shots: 9, gap: 0.035, arc: 0.2, width: 0.13, tail: 0.13, glow: 0.35, color: [1, 0.36, 0.05], flash: 0 },
  { shots: 6, gap: 0.08, arc: 0.09, width: 0.24, tail: 0.13, glow: 0.45, color: [1, 0.5, 0.14], flash: 0.2 },
  { shots: 4, gap: 0.13, arc: 0.05, width: 0.2, tail: 0.18, glow: 0.6, color: [1, 0.6, 0.15], flash: 0.34 },
  { shots: 3, gap: 0.12, arc: 0.015, width: 0.26, tail: 0.3, glow: 0.7, color: [0.25, 0.7, 1], flash: 0.26 },
];
const CANNONS = 2;
const BEAMS = 4;

/** What one shell of the engine looks like: a whole side of the ship firing. */
export class Broadsides {
  constructor(private readonly kit: Kit) {}

  /** The first shot hits when `seconds` have passed, as the engine says. */
  fire(from: Hull, to: Hull, age: number, seconds: number): void {
    const { env, fx } = this.kit;
    const [mx, mz] = [(from.x + to.x) / 2, (from.z + to.z) / 2];
    const far = Math.hypot(to.x - from.x, to.z - from.z);
    if (!env.visible(mx, 2, mz, far / 2 + from.long)) return;
    const v = VOLLEYS[Math.min(age, VOLLEYS.length - 1)];
    const px = env.pixelsAt(mx, 0, mz);
    const n = px < 3 ? Math.ceil(v.shots / 2) : v.shots;
    const [ax, az] = [Math.sin(from.yaw), Math.cos(from.yaw)];
    // The side that faces the other ship.
    const side = (to.x - from.x) * az - (to.z - from.z) * ax > 0 ? 1 : -1;
    const [sx, sz] = [az * side, -ax * side];
    for (let i = 0; i < n; i++) {
      const delay = i * v.gap;
      const along = n === 1 ? 0 : (i / (n - 1) - 0.5) * 0.62 * from.long;
      const gx = from.x + ax * along + sx * from.beam;
      const gz = from.z + az * along + sz * from.beam;
      const gy = from.deck * (v.flash === 0 ? 1.3 : 0.75);
      const hit = i === 0 || hash(from.id * 31 + env.tick * 7 + i) < 0.4;
      const [tx, tz] = hit ? this.onDeck(to) : this.wide(to, from);
      fx.streaks.streak(gx, gy, gz, tx, hit ? to.deck : 0, tz, seconds, far * v.arc * rand(0.85, 1.15), v.width, v.tail, v.glow, ...v.color, 1.6, delay);
      this.muzzle(v, age, gx, gy, gz, sx, sz, from.long, delay, px);
      if (i === 0) continue;
      if (hit) this.strike(tx, to.deck, tz, to.long * 0.1, age, delay + seconds);
      else fx.splash(tx, tz, Math.min(2.2, Math.max(1.3, 12 / px)), delay + seconds);
    }
  }

  /** The shot that counts goes in. */
  hit(at: Hull, age: number): void {
    const { fx } = this.kit;
    const [x, z] = this.onDeck(at);
    this.strike(x, at.deck, z, at.long * 0.17, age, 0);
    fx.splash(x + rand(-1, 1) * at.beam, z + rand(-1, 1) * at.beam, 1.3);
  }

  /** Flames on a ship that won't last. */
  burn(at: Hull, health: number, dt: number): void {
    const { sparks } = this.kit.fx;
    const many = smooth(0.5, 0.1, health) * 26 * dt;
    if (Math.random() >= many) return;
    const [x, z] = this.onDeck(at);
    const tall = at.long * rand(0.07, 0.15);
    sparks.spark(Spark.Glow, x, at.deck + tall * 0.3, z, rand(-0.2, 0.4), tall * 1.3, rand(-0.2, 0.2), rand(0.35, 0.7), tall, 1.7, rand(0.42, 0.72), 0.1, 0, 0.2, 3);
  }

  private muzzle(v: Volley, age: number, x: number, y: number, z: number, sx: number, sz: number, long: number, delay: number, px: number): void {
    const { puffs, sparks } = this.kit.fx;
    const [r, g, b] = v.color;
    if (v.flash === 0) {
      sparks.spark(Spark.Glow, x, y, z, 0, 0, 0, 0.18, 0.5, r, g, b, 0, 0, 3, delay);
      return;
    }
    const size = long * v.flash;
    sparks.spark(Spark.Flash, x + sx * size * 0.2, y, z + sz * size * 0.2, 0, 0, 0, 0.26, size, r * 1.6, g * 1.6, b * 1.4, 0, 0, 7, delay);
    if (px < 3 || age >= BEAMS) return;
    // Black powder hides half the ship; later guns only cough.
    const powder = age === CANNONS;
    for (let k = 0; k < (powder ? 7 : 3); k++) {
      const speed = long * rand(0.15, powder ? 0.6 : 0.35);
      puffs.puff(x, y, z, sx * speed + rand(-0.4, 0.4), rand(0.15, 0.7), sz * speed + rand(-0.4, 0.4), powder ? rand(1.4, 2.6) : rand(0.6, 1.1), long * 0.02, long * rand(0.06, powder ? 0.12 : 0.08), k === 0 ? 0.7 : 0, powder ? POWDER : SMOKE, 2.6, delay);
    }
  }

  private strike(x: number, y: number, z: number, size: number, age: number, delay: number): void {
    const { puffs, sparks } = this.kit.fx;
    const beam = age >= BEAMS;
    sparks.spark(Spark.Flash, x, y, z, 0, 0, 0, 0.32, size * 2.2, beam ? 0.7 : 1.6, beam ? 1.2 : 0.9, beam ? 1.6 : 0.4, 0, 0, 9, delay);
    sparks.burst(Spark.Streak, x, y, z, 9, size * 5, 0.7, size * 0.09, 2, 1, 0.35, 9, delay);
    for (let k = 0; k < 4; k++) {
      const a = rand(0, 6.28);
      const fast = size * rand(0.4, 1.4);
      puffs.puff(x, y, z, Math.cos(a) * fast, size * rand(0.8, 1.9), Math.sin(a) * fast, rand(0.8, 1.6), size * 0.15, size * rand(0.26, 0.44), k === 0 ? 1.8 : 0.6, k % 2 === 0 ? SOOT : STEAM, 2, delay);
    }
  }

  private onDeck(h: Hull): [number, number] {
    const along = rand(-0.34, 0.34) * h.long;
    const across = rand(-0.5, 0.5) * h.beam;
    const [ax, az] = [Math.sin(h.yaw), Math.cos(h.yaw)];
    return [h.x + ax * along + az * across, h.z + az * along - ax * across];
  }

  /** Into the water, short of the ship or past it. */
  private wide(h: Hull, from: Hull): [number, number] {
    const far = Math.max(1, Math.hypot(h.x - from.x, h.z - from.z));
    const [dx, dz] = [(h.x - from.x) / far, (h.z - from.z) / far];
    const short = (Math.random() < 0.6 ? -1 : 1) * (h.long * 0.5 + rand(0.6, 2.4));
    const aside = rand(-0.55, 0.55) * h.long;
    return [h.x + dx * short - dz * aside, h.z + dz * short + dx * aside];
  }
}
