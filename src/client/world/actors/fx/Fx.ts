import type { Group } from "three";
import { type Env, rand, smooth } from "../core/Env";
import { Disc, Rings } from "../overlay/Rings";
import { Pillars } from "./Pillars";
import { DUST, Puffs, SMOKE, SOOT, STEAM } from "./Puffs";
import { Spark, Sparks } from "./Sparks";
import { Streaks } from "./Streaks";

const TAU = Math.PI * 2;
interface Rgb {
  r: number;
  g: number;
  b: number;
}
export const GOLD = { r: 1, g: 0.68, b: 0.22 };
const PARTY: readonly Rgb[] = [GOLD, { r: 1, g: 0.25, b: 0.18 }, { r: 0.35, g: 0.75, b: 1 }, { r: 0.5, g: 1, b: 0.45 }, { r: 0.95, g: 0.45, b: 0.95 }];

/** Everything that bursts, burns or glitters, built from a few pools. */
export class Fx {
  readonly puffs: Puffs;
  readonly sparks: Sparks;
  readonly streaks: Streaks;
  readonly pillars: Pillars;
  readonly rings: Rings;
  private readonly many: number;

  constructor(readonly env: Env, group: Group) {
    this.puffs = new Puffs(env, group);
    this.sparks = new Sparks(env, group);
    this.streaks = new Streaks(env, group);
    this.pillars = new Pillars(env, group);
    this.rings = new Rings(env, group);
    this.many = env.context.quality.high ? 1 : 0.5;
  }

  frame(): void {
    this.puffs.frame();
    this.sparks.frame();
    this.streaks.frame();
    this.pillars.frame();
  }

  /** 1 when close enough for small detail to be seen, 0 when it's wasted. */
  detail(x: number, z: number, radius = 4): number {
    const y = this.env.heightAt(x, z);
    if (!this.env.visible(x, y, z, radius)) return 0;
    return smooth(2.5, 9, this.env.pixelsAt(x, y, z));
  }

  dust(x: number, z: number, radius: number, count: number, size = radius * 0.22, delay = 0): void {
    const y = this.env.heightAt(x, z);
    for (let i = 0; i < count * this.many; i++) {
      const a = rand(0, TAU);
      const d = radius * rand(0.5, 1);
      const v = radius * rand(0.25, 0.7);
      this.puffs.puff(x + Math.cos(a) * d, y + size * 0.3, z + Math.sin(a) * d, Math.cos(a) * v, rand(0.2, 0.9) * size, Math.sin(a) * v, rand(1.1, 2), size * 0.4, size, 0, DUST, 1.6, delay);
    }
  }

  glint(x: number, y: number, z: number, count: number, spread: number, c: Rgb = GOLD, delay = 0): void {
    for (let i = 0; i < count; i++)
      this.sparks.spark(Spark.Glint, x + rand(-spread, spread), y + rand(0, spread), z + rand(-spread, spread), 0, rand(0.1, 0.5), 0, rand(0.5, 0.9), rand(0.45, 0.9), c.r * 1.6, c.g * 1.6, c.b * 1.6, 0, 0.5, 5, delay + rand(0, 0.5));
  }

  /** A shell, a bomb, a house going up. `y` off the ground. */
  blast(x: number, z: number, size: number, lift = 0, delay = 0): void {
    const y = this.env.heightAt(x, z) + lift;
    const n = Math.round(7 * this.many + 2);
    this.sparks.spark(Spark.Flash, x, y + size * 0.3, z, 0, 0, 0, 0.35, size * 1.7, 1.6, 0.95, 0.45, 0, 0, 6, delay);
    for (let i = 0; i < n; i++) {
      const a = rand(0, TAU);
      const v = size * rand(0.5, 1.8);
      this.puffs.puff(x, y, z, Math.cos(a) * v, size * rand(0.8, 2.2), Math.sin(a) * v, rand(0.9, 1.7), size * 0.18, size * rand(0.3, 0.48), rand(1.1, 2.2), SMOKE, 2.2, delay);
    }
    this.sparks.burst(Spark.Streak, x, y + 0.1, z, 9 * this.many, size * 5, 0.7, size * 0.09, 2, 1, 0.3, 9, delay);
    if (lift < 0.5) this.rings.wave(x, z, size * 0.3, size * 2, size * 0.4, 0.5, 1, 0.8, 0.55, 0.5, 0.6, delay);
  }

  /** A missile or plane hit in the air. */
  midair(x: number, y: number, z: number, size: number): void {
    this.sparks.spark(Spark.Flash, x, y, z, 0, 0, 0, 0.6, size * 2.4, 1.3, 1.1, 0.8, 0, 0, 14);
    for (let i = 0; i < 16 * this.many; i++) {
      const a = rand(0, TAU);
      const u = rand(-0.8, 1);
      const v = size * rand(1, 2.6);
      this.puffs.puff(x, y, z, Math.cos(a) * v, u * v, Math.sin(a) * v, rand(1.2, 2.4), size * 0.15, size * rand(0.25, 0.45), rand(0.5, 1.2), SOOT, 2.4);
    }
    this.sparks.burst(Spark.Streak, x, y, z, 26 * this.many, size * 5, 1.5, size * 0.09, 1.8, 0.9, 0.3, 6);
  }

  /** A stick of bombs along the bomber's way. */
  airstrike(x: number, z: number, yaw: number, radius: number): void {
    const dx = Math.sin(yaw);
    const dz = Math.cos(yaw);
    for (let i = 0; i < 9; i++) {
      const k = (i / 8 - 0.5) * 1.7 * radius;
      const s = rand(-0.38, 0.38) * radius;
      const px = x + dx * k + dz * s;
      const pz = z + dz * k - dx * s;
      const delay = 0.08 + i * 0.085;
      this.blast(px, pz, rand(2.1, 3), 0, delay);
      this.smokeColumn(px, pz, 0.7, 4, delay + 0.4);
    }
    this.dust(x, z, radius * 0.9, 34, 1.25, 0.35);
    this.rings.mark(Disc.Scorch, x, z, radius * 1.05, radius * 1.1, 16, 0.03, 0.025, 0.02, 0.7);
    this.env.shake(0.25, x, z);
  }

  smokeColumn(x: number, z: number, size: number, seconds: number, delay = 0, c: Rgb = SOOT): void {
    const y = this.env.heightAt(x, z);
    const n = Math.round(seconds * 2.2 * this.many);
    for (let i = 0; i < n; i++) {
      const t = delay + (i / n) * seconds;
      const fade = 1 - (i / n) * 0.5;
      this.puffs.puff(x + rand(-0.3, 0.3) * size, y + 0.2, z + rand(-0.3, 0.3) * size, rand(-0.2, 0.2), rand(1.3, 2.1), rand(-0.2, 0.2), rand(2.2, 3.4), size * 0.3 * fade, size * rand(0.8, 1.2) * fade, i < n * 0.6 ? 0.55 : 0, c, 0.5, t);
    }
  }

  collapse(x: number, z: number, radius: number): void {
    this.dust(x, z, radius * 0.8, 16);
    for (let i = 0; i < 3; i++) this.blast(x + rand(-0.4, 0.4) * radius, z + rand(-0.4, 0.4) * radius, rand(0.9, 1.4), 0.4, i * 0.16);
    this.smokeColumn(x, z, radius * 0.24, 7, 0.4);
    this.rings.mark(Disc.Scorch, x, z, radius, radius, 14, 0.03, 0.025, 0.02, 0.6);
  }

  /** From warheads (18 tiles) to the hydrogen bomb (100). */
  nuke(x: number, z: number, radius: number): void {
    const { puffs, sparks, rings, env } = this;
    const y = env.heightAt(x, z);
    const small = radius < 24;
    const k = this.many * (small ? 0.4 : 1);
    const R = radius;
    const rise = R * (small ? 0.75 : R > 60 ? 0.78 : 1.15);
    const pace = 0.5 * Math.sqrt(30 / R) ** 0.6;
    const life = small ? 7 : R > 60 ? 26 : 17;
    const cap = Math.min(0.42, 14 / Math.sqrt(R) / 6);

    sparks.spark(Spark.Flash, x, y + R * 0.12, z, 0, 0, 0, 0.9, R * 2.6, 1, 0.93, 0.78, 0, 0, 30);
    sparks.spark(Spark.Flash, x, y + R * 0.2, z, 0, R * 0.2, 0, 4, R * 1.3, 1, 0.42, 0.1, 0, 0.6, 20);
    rings.mark(Disc.Light, x, z, R * 1.6, R * 2.3, 1.6, 0.8, 0.55, 0.28, 1);
    rings.mark(Disc.Light, x, z, R * 0.9, R * 1.1, 8, 0.55, 0.14, 0.02, 0.9);
    rings.wave(x, z, R * 0.1, R * 2, R * 0.16, 1.9, 1, 0.96, 0.88, 0.8, 0.1, 0.1);
    rings.wave(x, z, R * 0.05, R * 1.15, R * 0.3, 2.8, 1, 0.45, 0.14, 0.7, 0.4, 0.15);
    rings.mark(Disc.Scorch, x, z, R * 1.05, R * 1.1, small ? 14 : 34, 0.05, 0.038, 0.028, 0.5);

    // The skirt of dust the shock tears off the ground.
    const skirt = (R > 60 ? 130 : 80) * k;
    for (let i = 0; i < skirt; i++) {
      const a = (i / skirt) * TAU + rand(-0.1, 0.1);
      const v = R * rand(0.75, 1.1);
      puffs.puff(x + Math.cos(a) * R * 0.1, y + R * 0.02, z + Math.sin(a) * R * 0.1, Math.cos(a) * v, R * rand(0.01, 0.07), Math.sin(a) * v, rand(3, 5.5), R * 0.03, R * rand(0.055, 0.1), 0.35, DUST, rand(1, 1.3), 0.08);
    }
    const ash = { r: 0.2, g: 0.165, b: 0.14 };
    const pale = { r: 0.42, g: 0.36, b: 0.31 };
    for (let i = 0; i < 110 * k; i++)
      puffs.cap(x, y, z, rand(0, TAU), rand(0, TAU), rise * rand(0.96, 1.05), R * cap * rand(0.8, 1.05), R * 0.17, pace, life * rand(0.85, 1), R * rand(0.085, 0.16), rand(1.4, 3), Math.random() < 0.55 ? ash : pale);
    // The dome that closes the ring from above.
    for (let i = 0; i < 26 * k; i++)
      puffs.cap(x, y, z, rand(0, TAU), rand(1, 2.2), rise * rand(1.04, 1.12), R * cap * rand(0.05, 0.5), R * 0.1, pace, life * rand(0.8, 1), R * rand(0.13, 0.18), rand(1.4, 2.2), pale);
    for (let i = 0; i < 64 * k; i++) {
      const h = Math.sqrt(Math.random());
      puffs.stem(x, y, z, rand(0, TAU), h, rise * 0.98, R * rand(0.03, 0.09), pace, life * rand(0.8, 0.98), R * rand(0.06, 0.11), rand(1.2, 2.6), Math.random() < 0.7 ? ash : pale);
    }
    for (let i = 0; i < 26 * k; i++) {
      const a = rand(0, TAU);
      puffs.puff(x + Math.cos(a) * R * 0.12, y, z + Math.sin(a) * R * 0.12, Math.cos(a) * R * 0.16, R * rand(0.01, 0.05), Math.sin(a) * R * 0.16, life * rand(0.6, 0.85), R * 0.06, R * rand(0.08, 0.13), 1.3, pale, 0.8);
    }
    sparks.burst(Spark.Ember, x, y + R * 0.1, z, 70 * k, R * 0.9, 5, R * 0.012, 1.6, 0.6, 0.15, R * 0.12);
    // What still burns when the light has gone.
    for (let i = 0; i < (small ? 3 : 16) * this.many; i++) {
      const a = rand(0, TAU);
      const d = R * Math.sqrt(Math.random()) * 0.85;
      this.smokeColumn(x + Math.cos(a) * d, z + Math.sin(a) * d, Math.min(2.2, R * 0.05), small ? 4 : 9, rand(1.2, 4));
      this.embers(x + Math.cos(a) * d, z + Math.sin(a) * d, 5, 6, rand(1, 5));
    }
    env.shake(small ? 0.3 : R > 60 ? 1 : 0.75, x, z);
  }

  embers(x: number, z: number, count: number, spread: number, delay = 0): void {
    for (let i = 0; i < count * this.many; i++) {
      const ex = x + rand(-spread, spread) * 0.5;
      const ez = z + rand(-spread, spread) * 0.5;
      this.sparks.spark(Spark.Ember, ex, this.env.heightAt(ex, ez) + 0.2, ez, rand(-0.2, 0.5), rand(0.2, 0.9), rand(-0.2, 0.3), rand(2, 4.5), 0.16, 1.5, 0.5, 0.1, 0, 0.3, 1.6, delay + rand(0, 2));
    }
  }

  /** Rockets that burst into falling lights. */
  fireworks(x: number, y: number, z: number, count: number, spread: number, height: number, own: Rgb): void {
    for (let i = 0; i < count; i++) {
      const delay = 0.3 + i * rand(0.28, 0.5);
      const ex = x + rand(-spread, spread);
      const ez = z + rand(-spread, spread);
      const ey = y + height * rand(0.75, 1.2);
      const c = i % 3 === 0 ? own : PARTY[Math.floor(Math.random() * PARTY.length)];
      const r = c.r * 1.5 + 0.15;
      const g = c.g * 1.5 + 0.15;
      const b = c.b * 1.5 + 0.15;
      this.streaks.streak(x + rand(-1, 1), y, z + rand(-1, 1), ex, ey, ez, 0.7, 0, 0.09, 0.4, 1, 1, 0.8, 0.5, 1.2, delay);
      this.sparks.spark(Spark.Flash, ex, ey, ez, 0, 0, 0, 0.5, height * 0.3, r, g, b, 0, 0, 10, delay + 0.7);
      this.sparks.burst(Spark.Streak, ex, ey, ez, 34 * this.many, height * 1.1, 1.5, height * 0.018, r, g, b, height * 0.25, delay + 0.7);
      this.sparks.burst(Spark.Glint, ex, ey, ez, 8, height * 0.6, 1.4, height * 0.035, 1.6, 1.4, 1, height * 0.12, delay + 0.9);
    }
  }

  splash(x: number, z: number, size: number): void {
    for (let i = 0; i < 6 * this.many + 1; i++) {
      const a = rand(0, TAU);
      this.puffs.puff(x, 0, z, Math.cos(a) * size, size * rand(1.5, 3.4), Math.sin(a) * size, rand(0.5, 0.9), size * 0.12, size * 0.26, 0, STEAM, 2.6);
    }
    this.rings.wave(x, z, size * 0.2, size * 1.9, size * 0.35, 1, 0.9, 0.97, 0.95, 0.6, 0);
  }

  dispose(): void {
    this.puffs.dispose();
    this.sparks.dispose();
    this.streaks.dispose();
    this.pillars.dispose();
    this.rings.dispose();
  }
}
