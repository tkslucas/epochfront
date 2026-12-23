import { SWITCHED_OFF } from "@openfront/engine-lib/epoch/Spies";
import { type BufferGeometry, Color } from "three";
import type { BonusEvent, ConquestFx } from "../../../render/types";
import type { EpochView, TimedMoment } from "../../../view/EpochView";
import { Mesh } from "../../models/kit/Mesh";
import { P } from "../../models/kit/Paint";
import { rand, smooth } from "../core/Env";
import { GOLD } from "../fx/Fx";
import { SMOKE, STEAM } from "../fx/Puffs";
import { Spark } from "../fx/Sparks";
import type { Kit } from "./Kit";
import { formatGold } from "./Orders";
import type { Structures } from "./Structures";

interface Launch {
  x: number;
  y: number;
  z: number;
  born: number;
  stage: number;
  owner: number;
  trail: number;
}

/** What was made or lost around one place since it was last told. */
interface Takings {
  x: number;
  z: number;
  gold: number;
  troops: number;
  next: number;
}

/** Tiles across a place, and seconds between two sums over it. */
const PLACE = 14;
const TELL_EVERY = 1.6;

const rockets: (BufferGeometry | undefined)[] = [];

/** Taller with each stage; the last is the generation ship. */
function rocket(stage: number): BufferGeometry {
  let g = rockets[stage];
  if (g !== undefined) return g;
  const m = new Mesh(stage + 71);
  const h = [6, 8, 11][stage];
  const r = [0.55, 0.7, 1][stage];
  m.lathe(0, 0, 0, [[r * 0.5, -0.3, P.fire], [r * 0.7, 0, P.ironDark], [r, 0.4], [r, h * 0.3, P.owner], [r, h * 0.38], [r * 0.96, h * 0.62, P.black], [r * 0.96, h * 0.65], [r * 0.8, h * 0.82, P.owner], [r * 0.35, h * 0.95, P.gold], [0, h]], P.white, { sides: 12 });
  for (let i = 0; i < 4; i++)
    m.pose({ ry: (i / 4) * Math.PI * 2 }, () => {
      m.slab([[r * 0.9, 0.1], [r * 2, -0.4], [r * 2, h * 0.08], [r * 0.9, h * 0.24]], 0.12, P.owner);
      if (stage > 0) m.lathe(r * 1.3, 0, 0, [[r * 0.2, -0.3, P.fire], [r * 0.34, 0], [r * 0.34, h * 0.36, P.owner], [0, h * 0.46]], P.shell, { sides: 8 });
    });
  if (stage === 2) {
    for (const y of [0.45, 0.56]) m.lathe(0, h * y, 0, [[r * 1.5, 0, P.neon], [r * 1.55, 0.18], [r * 1.1, 0.26]], P.shell, { sides: 14 });
  }
  g = m.build();
  rockets[stage] = g;
  return g;
}

/** Things worth stopping for, drawn where they happen. */
export class Moments {
  private readonly launches: Launch[] = [];
  private readonly takings = new Map<number, Takings>();
  private readonly parties: { x: number; z: number; y: number; until: number; next: number; color: Color }[] = [];

  constructor(private readonly kit: Kit, private readonly structures: Structures) {}

  update(epoch: EpochView): void {
    for (const m of epoch.moments) this.tell(m);
  }

  private at(tile: number): { x: number; y: number; z: number } {
    const { env } = this.kit;
    const { width } = env.context;
    const x = (tile % width) + 0.5;
    const z = Math.floor(tile / width) + 0.5;
    return { x, y: Math.max(0, env.heightAt(x, z)), z };
  }

  private tell(m: TimedMoment): void {
    const { env, fx, labels } = this.kit;
    const { rings, sparks, pillars } = fx;
    const color = env.context.colorOf(m.player).fill;
    switch (m.kind) {
      case "age": {
        const heart = this.structures.capital(m.player);
        if (heart === null) break;
        const a = new Color("#e8b647");
        pillars.raise(heart.x, heart.z, 3.4, 42, 4.2, a.r * 1.5 + 0.2, a.g * 1.5 + 0.2, a.b * 1.5 + 0.2);
        // Runs ahead of the wave that rebuilds each town.
        for (let i = 0; i < 3; i++) rings.wave(heart.x, heart.z, 2, 95 - i * 14, 5 - i, 2.8, a.r * 1.3 + 0.1, a.g * 1.3 + 0.1, a.b * 1.3 + 0.1, 0.9, 0.6, i * 0.28);
        fx.glint(heart.x, heart.y + 3, heart.z, 26, 9, { r: a.r + 0.2, g: a.g + 0.2, b: a.b + 0.2 });
        for (const s of this.structures.sites.values())
          if (s.owner === m.player && s !== heart) fx.glint(s.x, s.y + s.height * 0.6, s.z, 3, s.radius * 0.6, GOLD, 0.5 + Math.hypot(s.x - heart.x, s.z - heart.z) / 42);
        if (m.first) fx.fireworks(heart.x, heart.y + 2, heart.z, 7, 9, 15, color);
        break;
      }
      case "wonder_started": {
        const p = this.at(m.tile);
        rings.wave(p.x, p.z, 1, 12, 1.4, 1.1, 1, 0.8, 0.4, 0.9, 0.4);
        break;
      }
      case "wonder_built": {
        const p = this.at(m.tile);
        pillars.raise(p.x, p.z, 4.2, 70, 6.5, 1.5, 1.15, 0.6);
        rings.wave(p.x, p.z, 2, 42, 4, 2.4, 1, 0.8, 0.4, 1, 0.6);
        rings.wave(p.x, p.z, 2, 26, 3, 2.4, 1, 0.9, 0.6, 1, 0.6, 0.35);
        fx.glint(p.x, p.y + 4, p.z, 40, 7);
        this.parties.push({ ...p, until: env.time + 7, next: 0, color: color.clone() });
        break;
      }
      case "wonder_taken": {
        const p = this.at(m.tile);
        pillars.raise(p.x, p.z, 4, 46, 3, color.r * 1.6 + 0.1, color.g * 1.6 + 0.1, color.b * 1.6 + 0.1);
        rings.wave(p.x, p.z, 2, 30, 3.4, 1.8, color.r * 1.4, color.g * 1.4, color.b * 1.4, 1, 0.4);
        break;
      }
      case "wonder_fallen": {
        const p = this.at(m.tile);
        fx.collapse(p.x, p.z, 7);
        fx.smokeColumn(p.x, p.z, 2.4, 10);
        env.shake(0.3, p.x, p.z);
        break;
      }
      case "spy_off": {
        const p = this.at(m.tile);
        fx.dust(p.x, p.z, 3, 18);
        rings.wave(p.x, p.z, 0.6, 12, 1.4, 1, 1, 0.45, 0.2, 1, 0.4);
        fx.smokeColumn(p.x, p.z, 1.8, SWITCHED_OFF / 10);
        break;
      }
      case "visit":
      case "loan": {
        const p = this.at(m.tile);
        const gives: [number, number, number] = m.kind === "visit" ? [0.4, 0.8, 1] : [1, 0.82, 0.4];
        rings.wave(p.x, p.z, 0.6, 10, 1.2, 1, ...gives, 0.9, 0.4);
        fx.glint(p.x, p.y + 2, p.z, 10, 3, { r: gives[0], g: gives[1], b: gives[2] });
        if (m.kind === "visit" && m.player === env.context.localPlayer()) labels.rise(`+${formatGold(m.science)} science`, p.x, p.z, ...gives, 20, 2.6);
        break;
      }
      case "spy_caught": {
        const p = this.at(m.tile);
        rings.wave(p.x, p.z, 0.6, 9, 1.2, 0.9, 1, 0.25, 0.14, 1, 0.4);
        break;
      }
      case "landmark": {
        const p = this.at(m.tile);
        pillars.raise(p.x, p.z, 3, 34, 3.4, 0.7, 1.25, 1.2);
        rings.wave(p.x, p.z, 1, 26, 2.6, 1.9, 0.6, 1, 0.9, 1, 0.5);
        fx.glint(p.x, p.y + 2, p.z, 24, 6, { r: 0.7, g: 1, b: 0.95 });
        break;
      }
      case "village": {
        const p = this.at(m.tile);
        const [text, r, g, b] = REWARD[m.reward](m.amount);
        rings.wave(p.x, p.z, 0.6, 11, 1.4, 1, r, g, b, 1, 0.5);
        for (let i = 0; i < 22; i++) {
          const a = rand(0, 6.28);
          const v = rand(1.5, 4);
          sparks.spark(i % 3 === 0 ? Spark.Glint : Spark.Streak, p.x, p.y + 0.8, p.z, Math.cos(a) * v, rand(4, 8), Math.sin(a) * v, rand(0.8, 1.5), i % 3 === 0 ? 0.6 : 0.13, r * 1.7, g * 1.7, b * 1.7, 8, 0.6, i % 3 === 0 ? 7 : 2);
        }
        if (m.player === env.context.localPlayer()) labels.rise(text, p.x, p.z, r, g, b, 22, 2.8);
        break;
      }
      case "voyage": {
        this.launch(m.tile, m.stage, m.player);
        break;
      }
      case "voyage_countdown": {
        const p = this.at(m.tile);
        pillars.raise(p.x, p.z, 3, 80, 8, 0.6, 1.1, 1.5);
        for (let i = 0; i < 5; i++) rings.wave(p.x, p.z, 1, 60, 3, 3, 0.5, 0.85, 1, 1, 0.6, i * 0.7);
        break;
      }
      default:
    }
  }

  private launch(tile: number, stage: number, owner: number): void {
    const p = this.at(tile);
    const { env, fx } = this.kit;
    this.launches.push({ ...p, born: env.time, stage: Math.max(0, Math.min(2, stage - 1)), owner, trail: 0 });
    fx.rings.wave(p.x, p.z, 1, 28, 5, 2.4, 1, 0.8, 0.55, 0.9, 0.5, 1);
    env.shake(0.4, p.x, p.z);
  }

  /** Gains and losses, summed by place: a busy port would bury itself. */
  bonus(events: readonly BonusEvent[]): void {
    const { env } = this.kit;
    const { width } = env.context;
    const me = env.context.localPlayer();
    for (const e of events) {
      if (e.smallID !== me) continue;
      const x = e.tile % width;
      const z = Math.floor(e.tile / width);
      const place = Math.floor(z / PLACE) * width + Math.floor(x / PLACE);
      let t = this.takings.get(place);
      if (t === undefined) this.takings.set(place, (t = { x: x + 0.5, z: z + 0.5, gold: 0, troops: 0, next: 0 }));
      t.gold += e.gold;
      t.troops += e.troops;
    }
  }

  /** The sums float up where they were made. */
  private tellTakings(): void {
    const { env, labels } = this.kit;
    const signed = (n: number) => `${n > 0 ? "+" : "-"}${formatGold(n)}`;
    for (const [place, t] of this.takings) {
      if (env.time < t.next) continue;
      if (t.gold === 0 && t.troops === 0) {
        this.takings.delete(place);
        continue;
      }
      if (t.gold !== 0) labels.rise(signed(t.gold), t.x, t.z, 1, 0.78, 0.3, 17);
      if (t.troops !== 0) labels.rise(signed(t.troops / 10), t.x, t.z, 0.55, 0.95, 0.5, 17, 1.8, 0.25);
      t.gold = t.troops = 0;
      t.next = env.time + TELL_EVERY;
    }
  }

  conquest(events: readonly ConquestFx[]): void {
    const { env, labels, fx } = this.kit;
    for (const e of events) {
      if (env.seenAt(e.x, e.y) < 0.1) continue;
      const y = env.heightAt(e.x, e.y);
      fx.rings.wave(e.x, e.y, 1, 30, 2.6, 1.6, 1, 0.75, 0.3, 0.8, 0.4);
      fx.pillars.raise(e.x, e.y, 2.6, 30, 2.6, 1.5, 1.05, 0.45);
      for (let i = 0; i < 26; i++) fx.sparks.spark(Spark.Streak, e.x, y + 1, e.y, rand(-4, 4), rand(5, 11), rand(-4, 4), rand(1, 1.8), 0.16, 1.9, 1.25, 0.35, 9, 0.5, 2.4);
      if (e.gold > 0) labels.rise(`+${formatGold(e.gold)}`, e.x, e.y, 1, 0.8, 0.32, 27, 3);
    }
  }

  frame(): void {
    const { env, fx, models, shadows } = this.kit;
    this.tellTakings();
    for (let i = this.parties.length - 1; i >= 0; i--) {
      const p = this.parties[i];
      if (env.time > p.until) this.parties.splice(i, 1);
      else if (env.time > p.next) {
        p.next = env.time + 1.1;
        fx.fireworks(p.x, p.y + 3, p.z, 3, 9, 17, p.color);
      }
    }
    for (let i = this.launches.length - 1; i >= 0; i--) {
      const l = this.launches[i];
      const t = env.time - l.born;
      if (t > 13) {
        this.launches.splice(i, 1);
        continue;
      }
      if (env.seenAt(l.x, l.z) < 0.1) continue;
      // Smoke first, then a slow climb that never stops gaining.
      const fly = Math.max(0, t - 1.6);
      const y = l.y + 0.8 + fly * fly * (l.stage === 2 ? 1.1 : 1.6);
      const lean = smooth(3, 11, fly) * 0.5;
      const x = l.x + lean * fly * 1.6;
      const px = env.pixelsAt(x, y, l.z);
      const size = Math.max(1, 34 / ([6, 8, 11][l.stage] * px)) * (1 - smooth(11.4, 13, t));
      const d = models.at(x, y, l.z, 0, size, env.context.colorOf(l.owner).fill);
      d.roll = -lean;
      d.glow = 2.2;
      // Below 0 nothing of it reaches down to the ground.
      d.char = fly > 0 ? -0.001 : 0;
      models.push(rocket(l.stage));
      shadows.cast(l.x, l.z, 1.6, 6, 0.4 * (1 - smooth(0, 3, fly)));
      const big = 1 + l.stage * 0.4;
      if (t < 5)
        for (let k = 0; k < 2; k++) {
          const a = rand(0, 6.28);
          const v = rand(4, 9) * big;
          fx.puffs.puff(l.x, l.y + 0.3, l.z, Math.cos(a) * v, rand(0.1, 1), Math.sin(a) * v, rand(3, 5), 0.4, rand(1, 1.9) * big, 0.8, k % 2 ? STEAM : SMOKE, 1.1);
        }
      if (fly > 0) {
        l.trail += env.dt * Math.min(70, 10 + fly * 9);
        while (l.trail > 1) {
          l.trail--;
          fx.puffs.puff(x + rand(-0.2, 0.2), y - rand(0, 1.5) * size, l.z, rand(-0.5, 0.5), rand(-3, -1), rand(-0.5, 0.5), rand(4, 6.5), 0.45 * big, rand(1, 1.7) * big, 1.1, STEAM, 0.9);
        }
      }
      fx.sparks.spark(Spark.Glow, x, y - 0.8 * size, l.z, 0, 0, 0, 0.09, 4.5 * size * big, 1.8, 1, 0.4, 0, 0, 16);
    }
  }
}

const REWARD: Record<Extract<TimedMoment, { kind: "village" }>["reward"], (n: number) => readonly [string, number, number, number]> = {
  gold: (n) => [`+${formatGold(n)} gold`, 1, 0.76, 0.28],
  troops: (n) => [`+${formatGold(n / 10)} troops`, 0.95, 0.45, 0.3],
  science: (n) => [`+${formatGold(n)} science`, 0.4, 0.8, 1],
  eureka: () => ["Eureka!", 0.45, 0.9, 1],
  map: () => ["Maps of the land", 0.95, 0.85, 0.6],
};
