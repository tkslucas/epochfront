import type { Scout } from "@openfront/engine-api/epoch/State";
import { BUILDINGS } from "@openfront/engine-api/epoch/Structures";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import { scoutAt, scoutSupplies, suppliesLeft } from "@openfront/engine-lib/epoch/Scouts";
import { SPY_HIDES } from "@openfront/engine-lib/epoch/Spies";
import type { Color } from "three";
import type { EpochView } from "../../../view/EpochView";
import { unitModel } from "../../models";
import { clamp01, smooth } from "../core/Env";
import { DUST } from "../fx/Puffs";
import { iconCell } from "../overlay/Atlas";
import { Progress, Shape } from "../overlay/Badges";
import { type Kit, shapeOf } from "./Kit";
import type { Orders } from "./Orders";

const iconOf = (type: UnitType) => BUILDINGS.find((b) => b.type === type)!.icon;
/** What a spy brings home, by the building it came from. */
const LOOT = { gold: iconOf(UnitType.Factory), science: "erlenmeyer", fort: iconOf(UnitType.DefensePost) };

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

  constructor(private readonly kit: Kit, private readonly orders: Orders) {}

  update(epoch: EpochView, me: number | null): void {
    this.scouts = epoch.scouts;
    this.me = me;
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

  frame(): void {
    const { env, models, shadows, badges, fx } = this.kit;
    const { context } = env;
    const { width } = context;
    for (const s of this.scouts.values()) {
      const now = env.ticksNow();
      const { index, toward } = scoutAt(width, s.path, now - s.from);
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
      // Hidden from everyone but their own people.
      if (hides !== null && !mine) continue;
      if (!env.visible(x, y + 1, z, 6)) continue;
      const seen = env.seenAt(x, z);
      if (seen <= 0) continue;
      const px = env.pixelsAt(x, y, z);
      const color = context.colorOf(s.player).fill;
      const here = seen * clamp01(suppliesLeft(s, now) / 5);
      const show = smooth(1.6, 2.6, px);
      let top = y;
      if (show > 0) {
        const age = context.ageOf(s.player);
        const model = unitModel(wet ? "transport" : s.spy ? "spy" : "scout", age);
        const { radius, height } = shapeOf(model);
        // Tall enough to be seen over the woods.
        const size = Math.min(5, Math.max(age > 0 && !s.spy ? 1.8 : 2.2, 40 / (height * px))) * show * here;
        top = y + (wet ? height * 0.5 : height) * size;
        const walks = !wet && index + 1 < s.path.length && hides === null;
        const rides = !s.spy && age > 0;
        const pace = env.time * (rides ? 11 : 9) + (s.id % 7);
        const step = walks ? Math.abs(Math.sin(pace)) : 0;
        const d = models.at(x, wet ? 0.05 : y + step * (rides ? 0.09 : 0.05) * size, z, yaw, wet ? size * 0.5 : size, color);
        if (walks) {
          // Below -100 for riders, by whole turns.
          d.flash = -((pace % TAU) + 0.01) - (rides ? TAU * 20 : 0);
          d.pitch = rides ? Math.sin(pace * 2) * 0.025 : 0.06;
        }
        models.push(model, px);
        if (!wet && !s.spy && age === 0) this.dog(x, z, yaw, size, pace, walks, color, px);
        if (px > 3) shadows.cast(x, z, radius * size * 0.9, height * size * 0.5, 0.36);
        if (!wet && px > 5 && Math.random() < env.dt * 3) fx.puffs.puff(x, y + 0.1, z, 0, 0.3, 0, 0.9, 0.08, 0.24, 0, DUST, 1);
      }
      // What is left of the supplies, for its own people.
      const left = !mine ? -1 : hides !== null ? clamp01(1 - (hides - now) / SPY_HIDES) : clamp01(suppliesLeft(s, now) / scoutSupplies(context.ageOf(s.player)));
      const ring = hides === null ? Progress.Building : Progress.Loading;
      const loot = mine && s.task !== null && s.task.loot !== null ? iconCell(LOOT[s.task.job]) : null;
      if (show > 0.5 && loot !== null) badges.badge(x, top, z, 13, 21, Shape.Round, loot, color, here, 0, 0, -1, ring, here);
      else if (show > 0.5 && left >= 0) badges.badge(x, top, z, 11, 14, Shape.Round, 0, color, 0, 0, 0, left, ring, here);
      if (show < 1) badges.badge(x, y, z, 0, 15, Shape.Round, loot ?? iconCell(s.spy ? "spy" : "spyglass"), color, (1 - show) * here, 0, 0, show > 0.5 ? -1 : left, ring, here);
    }
  }
}
