import type { Scout, ScoutTask } from "@openfront/engine-api/epoch/State";
import { WONDER_IDS } from "@openfront/engine-api/epoch/Wonders";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import { SCOUT_TICKS, scoutAt, scoutLeft } from "@openfront/engine-lib/epoch/Scouts";
import { GUARD_REACH, SPY_AGE, SPY_HIDES } from "@openfront/engine-lib/epoch/Spies";
import type { Color } from "three";
import type { EpochView } from "../../../view/EpochView";
import { unitModel } from "../../models";
import { clamp01, smooth } from "../core/Env";
import { DUST } from "../fx/Puffs";
import { iconCell } from "../overlay/Atlas";
import { Progress, Shape } from "../overlay/Badges";
import { type Kit, shapeOf } from "./Kit";
import type { Orders } from "./Orders";
import type { Structures } from "./Structures";

/** What is written over someone who carries something, or stands guard. */
const SIGN: Partial<Record<ScoutTask["job"], string>> = { gold: "two-coins", science: "erlenmeyer", guard: "shield" };

const TAU = Math.PI * 2;

/** Ticks within which an order to go elsewhere is answered. */
const ANSWER = 30;

/** Lone figures who walk ahead of their people, by boat where there is water. */
export class Scouts {
  private scouts: ReadonlyMap<number, Scout> = new Map();
  /** When each set out on the way it is on. */
  private readonly told = new Map<number, number>();
  private readonly yaws = new Map<number, number>();
  private me: number | null = null;
  private aiming = false;
  /** Countries and wonders with something for a scout of ours to learn. */
  private countries: readonly number[] = [];
  private wonders: ReadonlySet<string> = new Set();

  constructor(private readonly kit: Kit, private readonly orders: Orders, private readonly structures: Structures) {}

  update(epoch: EpochView, me: number | null): void {
    this.scouts = epoch.scouts;
    this.me = me;
    this.aiming = epoch.aiming;
    this.countries = epoch.own?.visits.countries ?? [];
    this.wonders = new Set(epoch.own?.visits.wonders);
    const { width } = this.kit.env.context;
    for (const s of this.scouts.values()) {
      const before = this.told.get(s.id);
      if (before === s.from) continue;
      this.told.set(s.id, s.from);
      // Marked where they were sent, first or since, not where they wander.
      const sent = epoch.redirected.get(s.id);
      epoch.redirected.delete(s.id);
      if (before !== undefined && (sent === undefined || this.kit.env.ticksNow() - sent > ANSWER)) continue;
      const to = s.path[s.path.length - 1];
      if (s.player === me) this.orders.move(to % width, Math.floor(to / width), me);
    }
    for (const id of this.yaws.keys()) if (!this.scouts.has(id)) this.yaws.delete(id);
  }

  /** Runs beside its master, and sits still when they do. */
  private dog(x: number, z: number, yaw: number, size: number, pace: number, runs: boolean, color: Color, px: number): void {
    const { env, models, shadows } = this.kit;
    const away = 0.62 * size;
    const lead = (0.15 + Math.sin(pace * 0.17) * 0.35) * size;
    const dx = x + Math.cos(yaw) * away + Math.sin(yaw) * lead;
    const dz = z - Math.sin(yaw) * away + Math.cos(yaw) * lead;
    const y = Math.max(0, env.heightAt(dx, dz));
    const d = models.at(dx, y + (runs ? Math.abs(Math.sin(pace * 0.8)) * 0.12 * size : 0), dz, yaw, size, color);
    if (runs) d.pitch = Math.sin(pace * 1.6) * 0.2;
    models.push(unitModel("hound", 0), px);
    if (px > 3) shadows.cast(dx, dz, 0.35 * size, 0.3 * size, 0.3);
  }

  /** A small spyglass over whatever a visit would pay for. */
  private marks(): void {
    const { env, badges } = this.kit;
    const { context } = env;
    const mark = (s: { x: number; y: number; z: number; height: number; owner: number }) => {
      if (env.seenAt(s.x, s.z) < 0.5 || !env.visible(s.x, s.y, s.z, 6)) return;
      const bob = Math.sin(env.time * 2.4 + s.x) * 1.5;
      badges.badge(s.x, s.y + s.height, s.z, 30 + bob, this.aiming ? 22 : 16, Shape.Round, iconCell("spyglass"), context.colorOf(this.me ?? 0).fill, 1, 0, 0, -1, Progress.Building, 1);
    };
    for (const id of this.countries) {
      const heart = this.structures.capital(id);
      if (heart !== null) mark(heart);
    }
    if (!this.aiming) return;
    for (const s of this.structures.sites.values()) {
      const { variant } = s.state;
      if (s.type !== UnitType.Wonder || s.building || variant === null || s.owner === this.me) continue;
      if (this.wonders.has(WONDER_IDS[variant])) mark(s);
    }
  }

  frame(): void {
    this.marks();
    const { env, models, shadows, badges, fx } = this.kit;
    const { context } = env;
    const { width } = context;
    for (const s of this.scouts.values()) {
      const now = env.ticksNow();
      const { index, toward } = scoutAt(width, s, now);
      const a = s.path[index];
      const b = s.path[Math.min(index + 1, s.path.length - 1)];
      const dx = (b % width) - (a % width);
      const dz = Math.floor(b / width) - Math.floor(a / width);
      const x = (a % width) + 0.5 + dx * toward;
      const z = Math.floor(a / width) + 0.5 + dz * toward;
      // Turns into a bend instead of snapping.
      let yaw = this.yaws.get(s.id) ?? Math.atan2(dx, dz);
      if (dx !== 0 || dz !== 0) {
        const turn = Math.atan2(dx, dz) - yaw;
        yaw += Math.atan2(Math.sin(turn), Math.cos(turn)) * Math.min(1, env.dt * 8);
      }
      this.yaws.set(s.id, yaw);
      const wet = !context.game.isLand(context.game.ref(Math.floor(x), Math.floor(z)));
      const y = wet ? 0 : Math.max(0, env.heightAt(x, z));
      const mine = s.player === this.me;
      const hides = s.task?.hides ?? null;
      const guards = s.task?.job === "guard" && hides !== null;
      const works = hides !== null && !guards;
      // Who would catch them, while one is being sent.
      if (guards && this.aiming && env.seenAt(x, z) > 0.1 && env.visible(x, y, z, GUARD_REACH)) {
        const tone: [number, number, number] = mine ? [0.45, 0.95, 0.42] : [1, 0.22, 0.12];
        fx.rings.ring(x, z, GUARD_REACH, 0.3, ...tone, 0.85, 3, 0.8, 2);
      }
      if (!env.visible(x, y + 1, z, 6)) continue;
      const seen = env.seenAt(x, z);
      if (seen <= 0) continue;
      const px = env.pixelsAt(x, y, z);
      const color = context.colorOf(s.player).fill;
      const here = seen * clamp01(scoutLeft(s, now) / 5);
      const show = smooth(1.6, 2.6, px);
      let top = y;
      if (show > 0) {
        const age = context.ageOf(s.player);
        const spy = age >= SPY_AGE;
        const model = unitModel(wet ? "transport" : spy ? "spy" : "scout", age);
        const { radius, height } = shapeOf(model);
        // Tall enough to be seen over the woods.
        const size = Math.min(5, Math.max(age > 0 && !spy ? 1.8 : 2.2, 40 / (height * px))) * show * here;
        top = y + (wet ? height * 0.5 : height) * size;
        const walks = !wet && index + 1 < s.path.length && hides === null;
        const rides = !spy && age > 0;
        const pace = env.time * (rides ? 11 : 9) + (s.id % 7);
        const step = walks ? Math.abs(Math.sin(pace)) : 0;
        const d = models.at(x, wet ? 0.05 : y + step * (rides ? 0.09 : 0.05) * size, z, yaw, wet ? size * 0.5 : size, color);
        if (walks) {
          // Below -100 for riders, by whole turns.
          d.flash = -((pace % TAU) + 0.01) - (rides ? TAU * 20 : 0);
          d.pitch = rides ? Math.sin(pace * 2) * 0.025 : 0.06;
        }
        models.push(model, px);
        if (!wet && age === 0) this.dog(x, z, yaw, size, pace, walks, color, px);
        if (px > 3) shadows.cast(x, z, radius * size * 0.9, height * size * 0.5, 0.36);
        if (!wet && px > 5 && Math.random() < env.dt * 3) fx.puffs.puff(x, y + 0.1, z, 0, 0.3, 0, 0.9, 0.08, 0.24, 0, DUST, 1);
      }
      // The time they have left, for their own people; how far the job is, for all.
      const left = works ? clamp01(1 - (hides - now) / SPY_HIDES) : mine ? clamp01(scoutLeft(s, now) / SCOUT_TICKS) : -1;
      const ring = works ? Progress.Loading : Progress.Building;
      const sign = s.task !== null && (guards || s.task.loot !== null) ? SIGN[s.task.job] : undefined;
      const loot = sign === undefined ? null : iconCell(sign);
      if (show > 0.5 && loot !== null) badges.badge(x, top, z, 13, 21, Shape.Round, loot, color, here, 0, 0, left, ring, here);
      else if (show > 0.5 && left >= 0) badges.badge(x, top, z, 11, 14, Shape.Round, 0, color, 0, 0, 0, left, ring, here);
      if (show < 1) badges.badge(x, y, z, 0, 15, Shape.Round, loot ?? iconCell(context.ageOf(s.player) >= SPY_AGE ? "spy" : "spyglass"), color, (1 - show) * here, 0, 0, show > 0.5 ? -1 : left, ring, here);
    }
  }
}
