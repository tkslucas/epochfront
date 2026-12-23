import type { Scout } from "@openfront/engine-api/epoch/State";
import { scoutAt, scoutSupplies, suppliesLeft } from "@openfront/engine-lib/epoch/Scouts";
import type { EpochView } from "../../../view/EpochView";
import { unitModel } from "../../models";
import { clamp01, smooth } from "../core/Env";
import { DUST } from "../fx/Puffs";
import { iconCell } from "../overlay/Atlas";
import { Progress, Shape } from "../overlay/Badges";
import { type Kit, shapeOf } from "./Kit";
import type { Orders } from "./Orders";

/** Lone figures who walk ahead of their people, by boat where there is water. */
export class Scouts {
  private scouts: ReadonlyMap<number, Scout> = new Map();
  private readonly told = new Set<number>();
  private readonly yaws = new Map<number, number>();
  private me: number | null = null;

  constructor(private readonly kit: Kit, private readonly orders: Orders) {}

  update(epoch: EpochView, me: number | null): void {
    this.scouts = epoch.scouts;
    this.me = me;
    const { width } = this.kit.env.context;
    for (const s of this.scouts.values()) {
      if (this.told.has(s.id)) continue;
      this.told.add(s.id);
      const to = s.path[s.path.length - 1];
      if (s.player === me) this.orders.move(to % width, Math.floor(to / width), me);
    }
    for (const id of this.yaws.keys()) if (!this.scouts.has(id)) this.yaws.delete(id);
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
      if (!env.visible(x, y + 1, z, 6)) continue;
      const seen = env.seenAt(x, z);
      if (seen <= 0) continue;
      const px = env.pixelsAt(x, y, z);
      const color = context.colorOf(s.player).fill;
      const here = seen * clamp01(suppliesLeft(s, now) / 5);
      const show = smooth(1.6, 2.6, px);
      if (show > 0) {
        const age = context.ageOf(s.player);
        const model = unitModel(wet ? "transport" : "soldier", age);
        const { radius, height } = shapeOf(model);
        const size = Math.min(5, Math.max(1.3, 34 / (height * px))) * show * here;
        const step = Math.abs(Math.sin(now * 0.9 + s.id));
        models.at(x, wet ? 0.05 : y + step * 0.12 * size, z, yaw, wet ? size * 0.5 : size, color);
        models.push(model, px);
        if (px > 3) shadows.cast(x, z, radius * size * 0.9, height * size * 0.5, 0.36);
        if (!wet && px > 5 && Math.random() < env.dt * 3) fx.puffs.puff(x, y + 0.1, z, 0, 0.3, 0, 0.9, 0.08, 0.24, 0, DUST, 1);
      }
      // What is left of the supplies, for its own people.
      const left = s.player === this.me ? clamp01(suppliesLeft(s, now) / scoutSupplies(context.ageOf(s.player))) : -1;
      if (show > 0.5 && left >= 0) badges.badge(x, y + 5 * Math.min(1, 7 / px), z, 14, 14, Shape.Round, 0, color, 0, 0, 0, left, Progress.Building, here);
      if (show < 1) badges.badge(x, y, z, 0, 15, Shape.Round, iconCell("spyglass"), color, (1 - show) * here, 0, 0, show > 0.5 ? -1 : left, Progress.Building, here);
    }
  }
}
