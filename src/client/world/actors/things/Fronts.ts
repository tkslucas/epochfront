import { type BufferGeometry, type Group, Scene, type ShaderMaterial } from "three";
import { OWNER_MASK } from "../../../render/gl/utils/TileCodec";
import { unitModel } from "../../models";
import { bake } from "../../models/kit/Bake";
import { rand } from "../core/Env";
import { modelMaterial } from "../core/Models";
import { Pool } from "../core/Stream";
import { DUST, POWDER } from "../fx/Puffs";
import { Spark } from "../fx/Sparks";
import type { Kit } from "./Kit";

/** What the shader has a figure of an age do: strike, shoot, ride or roll. */
const doing = (age: number, heavy: boolean): number => (heavy ? (age === 1 ? 2 : 3) : age < 2 ? 0 : 1);

/** Armies walking over ground that changes hands. */
export class Fronts {
  private owners: Uint16Array | null = null;
  private readonly pools = new Map<BufferGeometry, Pool>();
  private readonly material: ShaderMaterial;
  private readonly near: number;
  private readonly far: number;

  /** A scene of its own, for the sun to see it. */
  private readonly field = new Scene();
  private readonly depth: ShaderMaterial;

  constructor(private readonly kit: Kit, group: Group) {
    this.material = modelMaterial(kit.env, { march: true });
    this.depth = modelMaterial(kit.env, { march: true, depth: true });
    this.field.matrixAutoUpdate = false;
    this.field.overrideMaterial = this.depth;
    group.add(this.field);
    kit.models.alsoCasts(this.field);
    const { high } = kit.env.context.quality;
    this.near = high ? 34 : 14;
    this.far = high ? 110 : 45;
  }

  tiles(changed: readonly number[], state: Uint16Array): void {
    // Nothing changed means everything may have: the map was loaded anew.
    if (this.owners === null || changed.length === 0) {
      this.owners ??= new Uint16Array(state.length);
      for (let i = 0; i < state.length; i++) this.owners[i] = state[i] & OWNER_MASK;
      return;
    }
    const { env } = this.kit;
    const { width } = env.context;
    const { owners } = this;
    const n = changed.length;
    // A share of the tiles stands for all of them on busy ticks.
    const figures = Math.min(1, this.near / n);
    const embers = Math.min(1, this.far / n);
    const pace = Math.min(1, env.tickLength / 0.1);
    for (let i = 0; i < n; i++) {
      const tile = changed[i];
      const now = state[tile] & OWNER_MASK;
      const before = owners[tile];
      if (now === before) continue;
      owners[tile] = now;
      if (now === 0) continue;
      const dice = Math.random();
      if (dice > embers * pace) continue;
      const x = (tile % width) + 0.5;
      const z = Math.floor(tile / width) + 0.5;
      const y = env.heightAt(x, z);
      if (!env.visible(x, y, z, 3) || env.seenAt(x, z) < 0.1) continue;
      const px = env.pixelsAt(x, y, z);
      const fight = before !== 0;
      if (fight) {
        const r = Math.random();
        this.kit.fx.sparks.spark(Spark.Ember, x + rand(-0.4, 0.4), y + 0.35, z + rand(-0.4, 0.4), rand(-0.1, 0.3), rand(0.1, 0.5), 0, rand(1.1, 2.2), 0.2, 1.7, 0.42 + r * 0.4, 0.08 + r * 0.12, 0, 0.4, 2.4);
      }
      if (px > 6.5 && dice < figures * pace) this.march(tile, x, z, now, before, px, fight);
    }
  }

  private march(tile: number, x: number, z: number, owner: number, before: number, px: number, fight: boolean): void {
    const { env, fx } = this.kit;
    const { context } = env;
    const { width } = context;
    const owners = this.owners!;
    let dx = 0;
    let dz = 0;
    for (let oz = -2; oz <= 2; oz++)
      for (let ox = -2; ox <= 2; ox++) {
        const o = owners[tile + oz * width + ox];
        const s = o === owner ? -1 : 1;
        dx += ox * s;
        dz += oz * s;
      }
    const l = Math.hypot(dx, dz);
    if (l < 0.5) return;
    dx /= l;
    dz /= l;
    const age = context.ageOf(owner);
    const heavy = fight && age > 0 && Math.random() < 0.12;
    const color = context.colorOf(owner).fill;
    // Tall enough to be seen among trees.
    const scale = Math.min(1.7, Math.max(fight ? 1.15 : 0.9, 10 / px));
    const pool = this.pool(unitModel(heavy ? "heavy" : "soldier", age), heavy ? 48 : 240);
    const group = heavy ? 1 : px > 14 ? 2 : 1;
    for (let i = 0; i < group; i++) {
      const life = fight ? rand(2.8, 3.8) : rand(2.1, 2.7);
      const birth = env.time + rand(0, 0.35);
      const o = pool.spawn(birth + life);
      if (o < 0) break;
      const side = rand(-1, 1);
      const fromX = x - dx * 2.2 - dz * side;
      const fromZ = z - dz * 2.2 + dx * side;
      pool.data.set([fromX, fromZ, x + dx * rand(0.1, 0.8) - dz * side, z + dz * rand(0.1, 0.8) + dx * side, birth, heavy ? 1.9 : 1.5, life, Math.random() * 0.999 + doing(age, heavy), color.r, color.g, color.b, scale * (heavy ? 0.95 : 1)], o);
    }
    if (fight) this.rout(tile, x, z, dx, dz, before, scale, px > 14 ? 2 : 1);
    if (!fight) {
      if (Math.random() < 0.3) fx.puffs.puff(x, env.heightAt(x, z) + 0.1, z, 0, 0.3, 0, 1, 0.08, 0.26, 0, DUST, 1);
      return;
    }
    this.battle(age, context.ageOf(before), x, z, dx, dz, heavy);
  }

  /** Those who held the ground turn and run for their own land; some never get away. */
  private rout(tile: number, x: number, z: number, dx: number, dz: number, loser: number, scale: number, group: number): void {
    const { env, fx } = this.kit;
    const { context } = env;
    const { width } = context;
    const owners = this.owners!;
    const age = context.ageOf(loser);
    const color = context.colorOf(loser).fill;
    for (let i = 0; i < group; i++) {
      if (Math.random() < 0.25) continue;
      const side = rand(-1.2, 1.2);
      const near = rand(0.9, 1.7);
      // As far as the land is theirs, which water never is.
      let far = 0;
      for (let d = 2; d <= 7; d++) {
        const to = tile + Math.round(dz * d) * width + Math.round(dx * d);
        if (owners[to] !== loser) break;
        far = d;
      }
      const falls = far < 4 || Math.random() < 0.22;
      const heavy = !falls && age > 0 && Math.random() < 0.08;
      const run = falls ? 1 : (far - near) / (heavy ? 2.1 : 2.6);
      const life = falls ? rand(1.8, 2.6) : run + 0.9;
      const birth = env.time + rand(0, 0.3);
      const pool = this.pool(unitModel(heavy ? "heavy" : "soldier", age), heavy ? 48 : 240);
      const o = pool.spawn(birth + life);
      if (o < 0) return;
      const fromX = x + dx * near - dz * side;
      const fromZ = z + dz * near + dx * side;
      // Those who fall face the enemy; the others their way home.
      const reach = falls ? -1 : far - near;
      const drift = falls ? 0 : rand(-0.8, 0.8);
      pool.data.set([fromX, fromZ, fromX + dx * reach - dz * drift, fromZ + dz * reach + dx * drift, birth, run, life, Math.random() * 0.999 + (falls ? 8 : 4 + doing(age, heavy)), color.r, color.g, color.b, scale * (heavy ? 0.95 : 1)], o);
      if (falls) fx.dust(fromX, fromZ, 0.45, 3, 0.2, 0.7);
      else if (Math.random() < 0.5) fx.puffs.puff(fromX + dx, env.heightAt(fromX, fromZ) + 0.1, fromZ + dz, dx * 0.8, 0.4, dz * 0.8, 1.1, 0.08, 0.28, 0, DUST, 1, 0.7);
    }
  }

  /** Both sides shoot in the way of their age. */
  private battle(age: number, other: number, x: number, z: number, dx: number, dz: number, heavy: boolean): void {
    const aim = (a: number, sign: number, delay: number) => {
      const { env, fx } = this.kit;
      const fx0 = x - dx * sign * rand(0.6, 1.6) - dz * rand(-1, 1);
      const fz0 = z - dz * sign * rand(0.6, 1.6) + dx * rand(-1, 1);
      const tx = x + dx * sign * rand(2, 4.5) - dz * rand(-1.4, 1.4);
      const tz = z + dz * sign * rand(2, 4.5) + dx * rand(-1.4, 1.4);
      const y0 = env.heightAt(fx0, fz0) + 0.75;
      const y1 = env.heightAt(tx, tz) + 0.3;
      if (a < 2) {
        for (let i = 0; i < (heavy ? 5 : 3); i++) fx.streaks.streak(fx0 + rand(-0.6, 0.6), y0, fz0 + rand(-0.6, 0.6), tx + rand(-0.9, 0.9), y1, tz + rand(-0.9, 0.9), rand(0.5, 0.7), rand(1, 1.8), 0.025, 0.16, 0, 0.13, 0.08, 0.05, 0.7, delay + rand(0, 0.25));
        if (Math.random() < 0.5) fx.sparks.burst(Spark.Streak, x, y1 + 0.5, z, 3, 3, 0.35, 0.05, 1.6, 1.3, 0.9, 6, delay + 0.5);
        if (Math.random() < 0.5) fx.puffs.puff(x, y1, z, rand(-0.4, 0.4), 0.4, rand(-0.4, 0.4), 1.2, 0.1, 0.32, 0, DUST, 1.4, delay);
      } else if (a === 2) {
        fx.sparks.spark(Spark.Flash, fx0 + dx * sign * 0.7, y0, fz0 + dz * sign * 0.7, 0, 0, 0, 0.2, 0.8, 1.8, 1.15, 0.5, 0, 0, 5, delay);
        for (let i = 0; i < 4; i++) fx.puffs.puff(fx0 + dx * sign * 0.7, y0, fz0 + dz * sign * 0.7, dx * sign * rand(0.6, 3), rand(0.1, 0.6), dz * sign * rand(0.6, 3), rand(1.2, 2.2), 0.06, rand(0.16, 0.3), 0, POWDER, 3, delay);
        if (heavy) fx.blast(tx, tz, 1.1, 0, delay + 0.35);
      } else {
        const laser = a >= 4;
        for (let i = 0; i < 3; i++) fx.streaks.streak(fx0, y0, fz0, tx + rand(-0.8, 0.8), y1, tz + rand(-0.8, 0.8), laser ? 0.09 : 0.14, 0, laser ? 0.045 : 0.03, laser ? 1 : 0.5, 1, laser ? 0.3 : 1.5, laser ? 1.4 : 0.85, laser ? 1.6 : 0.3, 1, delay + i * 0.11);
        fx.sparks.spark(Spark.Flash, fx0, y0, fz0, 0, 0, 0, 0.16, 0.6, laser ? 0.4 : 1.7, 1.2, laser ? 1.7 : 0.45, 0, 0, 4, delay);
        if (heavy || Math.random() < 0.14) fx.blast(tx, tz, rand(0.9, 1.5), 0, delay + 0.25);
      }
    };
    if (heavy || Math.random() < 0.5) aim(age, 1, rand(0.2, 0.8));
    if (Math.random() < 0.28) aim(other, -1, rand(0.1, 0.9));
  }

  private pool(geometry: BufferGeometry, size: number): Pool {
    let p = this.pools.get(geometry);
    if (p === undefined) {
      p = new Pool(bake(geometry), this.material, 3, size);
      this.pools.set(geometry, p);
      this.field.add(p.mesh);
    }
    return p;
  }

  frame(): void {
    for (const p of this.pools.values()) p.sweep(this.kit.env.time);
  }

  get count(): number {
    let n = 0;
    for (const p of this.pools.values()) n += p.count;
    return n;
  }

  dispose(): void {
    for (const p of this.pools.values()) p.dispose();
    this.material.dispose();
    this.depth.dispose();
  }
}
