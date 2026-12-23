import { WEAPONS } from "@openfront/engine-api/epoch/Structures";
import type { Fire } from "@openfront/engine-api/epoch/State";
import type { EpochView } from "../../../view/EpochView";
import { rand, smooth } from "../core/Env";
import { SMOKE, SOOT } from "../fx/Puffs";
import { Spark } from "../fx/Sparks";
import { Disc } from "../overlay/Rings";
import { PLANES } from "./Flight";
import type { Kit } from "./Kit";

/** Seconds the fire takes to run from one end to the other, and to die down. */
const RUN = 0.8;
const DIES = 1.6;

/** Lines of fire nobody can cross until they are out. */
export class Fires {
  private fires: readonly Fire[] = [];
  private readonly scorched = new Set<string>();

  constructor(private readonly kit: Kit) {}

  update(epoch: EpochView): void {
    this.fires = epoch.fires;
    if (this.fires.length === 0) this.scorched.clear();
  }

  frame(): void {
    const { env } = this.kit;
    const now = env.ticksNow();
    for (const f of this.fires) {
      const left = (f.until - now) / 10;
      const age = WEAPONS[PLANES].burns / 10 - left;
      if (left > 0) this.burn(f, Math.max(0, age), left);
    }
  }

  private burn(f: Fire, age: number, left: number): void {
    const { env, fx } = this.kit;
    const { width } = env.context;
    const ax = (f.a % width) + 0.5;
    const az = Math.floor(f.a / width) + 0.5;
    const dx = (f.b % width) + 0.5 - ax;
    const dz = Math.floor(f.b / width) + 0.5 - az;
    const long = Math.hypot(dx, dz);
    const mx = ax + dx / 2;
    const mz = az + dz / 2;
    if (!env.visible(mx, 2, mz, long / 2 + f.radius) || env.seenAt(mx, mz) < 0.1) return;
    const px = env.pixelsAt(mx, 0, mz);
    const strength = smooth(0, DIES, left);
    const n = Math.max(1, Math.round(long / (f.radius * 1.1)));
    const key = `${f.a}/${f.b}/${f.until}`;
    const fresh = !this.scorched.has(key);
    this.scorched.add(key);
    for (let i = 0; i <= n; i++) {
      const k = i / n;
      if (fresh) fx.rings.mark(Disc.Scorch, ax + dx * k, az + dz * k, f.radius, f.radius * 1.05, left + 14, 0.04, 0.025, 0.015, 0.75, k * RUN);
      const lit = smooth(k * RUN, k * RUN + 0.3, age) * strength;
      if (lit <= 0) continue;
      const flicker = 0.75 + 0.25 * Math.sin(env.time * 11 + i * 2.3) * Math.sin(env.time * 7.3 + i);
      fx.rings.disc(Disc.Light, ax + dx * k, az + dz * k, f.radius * 1.5, 1, 0.36, 0.06, 0.6 * lit * flicker);
    }
    const reached = Math.min(1, age / RUN);
    const area = (long * f.radius * 2) / 60;
    // Fewer and larger flames when they are only a few pixels tall.
    const size = Math.min(2.6, Math.max(1, 7 / px));
    const many = (area * 34 * strength * env.dt) / size;
    for (let i = 0; i < many || Math.random() < many - i; i++) {
      const k = rand(0, reached);
      const side = (rand(-1, 1) + rand(-1, 1)) * 0.5 * f.radius;
      const x = ax + dx * k + (dz / Math.max(1, long)) * side;
      const z = az + dz * k - (dx / Math.max(1, long)) * side;
      const y = Math.max(0, env.heightAt(x, z));
      const tall = size * rand(1.5, 3.2) * (1 - Math.abs(side) / (f.radius * 1.6));
      fx.sparks.spark(Spark.Glow, x, y + tall * 0.25, z, rand(-0.2, 0.5), tall * rand(0.9, 1.5), rand(-0.2, 0.2), rand(0.35, 0.75), tall, 1.7, rand(0.42, 0.75), 0.1, 0, 0.2, 3);
      if (i === 0 && Math.random() < 0.5) fx.puffs.puff(x, y + tall + 1, z, rand(0.4, 1.4), rand(2.4, 4), rand(-0.2, 0.2), rand(1.6, 2.6), 0.4 * size, rand(0.9, 1.7) * size, 0.5, Math.random() < 0.6 ? SOOT : SMOKE, 0.5);
      if (i % 5 === 0) fx.embers(x, z, 1, 1);
      if (i > 40) break;
    }
  }
}
