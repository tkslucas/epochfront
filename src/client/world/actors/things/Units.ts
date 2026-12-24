import { WEAPONS } from "@openfront/engine-api/epoch/Structures";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import { lineOf } from "@openfront/engine-lib/epoch/Shots";
import { maxHealthWithVeterancy } from "@openfront/engine-lib/game/Veterancy";
import type { Color } from "three";
import { type DeadUnitFx, STRUCTURE_TYPES, TrainType, type UnitState } from "../../../render/types";
import { unitModel, type UnitModelKind } from "../../models";
import { clamp01, hash, lerp, rand, smooth, turn } from "../core/Env";
import { SMOKE, SOOT, STEAM } from "../fx/Puffs";
import { Spark } from "../fx/Sparks";
import { iconCell } from "../overlay/Atlas";
import { Disc } from "../overlay/Rings";
import { Progress, Shape } from "../overlay/Badges";
import { flightHeight, planeHeight, PLANES, shotHeight } from "./Flight";
import { Helm } from "./Helm";
import { Broadsides, type Hull } from "./Broadsides";
import { type Kit, shapeOf } from "./Kit";

const enum Way {
  Sea,
  Rail,
  Air,
}

interface Track {
  id: number;
  type: UnitType;
  way: Way;
  state: UnitState;
  owner: number;
  /** Where it is drawn. */
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  yaw: number;
  bend: number;
  pitch: number;
  /** Where it is going, and was, by the last tick. */
  tx: number;
  tz: number;
  fx: number;
  fz: number;
  movedAt: number;
  gap: number;
  travelled: number;
  startY: number;
  /** Where it set out. */
  fromX: number;
  fromZ: number;
  born: number;
  hit: number;
  health: number;
  trail: number;
  nextSmoke: number;
  tick: number;
  over: number;
  /** After its end: sinking, tying up, or flying on. */
  ending: number;
  /** Shells only: the ship it was fired at, once the volley has been drawn. */
  prey: Track | null;
  /** When it last fired, and to which side. */
  fired: number;
  side: number;
  /** Ships only. */
  helm: Helm | null;
  /** Out of sight, so nobody is at the helm. */
  adrift: boolean;
}

const WAYS: Partial<Record<UnitType, Way>> = {
  [UnitType.TransportShip]: Way.Sea,
  [UnitType.TradeShip]: Way.Sea,
  [UnitType.Warship]: Way.Sea,
  [UnitType.Train]: Way.Rail,
  [UnitType.Shell]: Way.Air,
  [UnitType.SAMMissile]: Way.Air,
  [UnitType.AtomBomb]: Way.Air,
  [UnitType.HydrogenBomb]: Way.Air,
  [UnitType.MIRV]: Way.Air,
  [UnitType.MIRVWarhead]: Way.Air,
};
/** Ships are drawn larger than life, or they would be lost beside a city. */
const LARGER = 1.4;
/** How many trade ships long these are, up close. */
const WARSHIP = 2.2;
const TRANSPORT = 1.5;
const STRIKES = new Set<UnitType>([UnitType.HydrogenBomb, UnitType.MIRVWarhead]);

const SHIP = iconCell("galleon");
const TROOPS = iconCell("crossed-swords");

/** Everything that moves by itself: ships, trains, shells, missiles, planes. */
export class Units {
  readonly tracks = new Map<number, Track>();
  private readonly endings: Track[] = [];
  private readonly told = new Set<number>();
  private selected: readonly number[] = [];
  private readonly warshipHealth: number;
  private readonly rankBonus: number;
  private readonly broadsides: Broadsides;

  constructor(private readonly kit: Kit) {
    this.broadsides = new Broadsides(kit);
    const { config } = kit.env.context;
    this.warshipHealth = config.unitInfo(UnitType.Warship).maxHealth ?? 1000;
    this.rankBonus = config.warshipVeterancyHealthBonus();
  }

  select(ids: readonly number[]): void {
    this.selected = ids;
  }

  private readonly wet = (tile: number): boolean => this.kit.env.context.game.isWater(tile);

  update(units: ReadonlyMap<number, UnitState>, tick: number): void {
    const { env } = this.kit;
    const { width, game } = env.context;
    const plans = game.motionPlans();
    this.told.clear();
    for (const u of units.values()) {
      if (STRUCTURE_TYPES.has(u.unitType)) continue;
      const way = WAYS[u.unitType as UnitType];
      if (way === undefined) continue;
      let t = this.tracks.get(u.id);
      if (!u.isActive) {
        if (t !== undefined) {
          this.finish(t);
          this.told.add(u.pos);
        }
        continue;
      }
      if (u.waitTicks > 0) continue;
      const x = (u.pos % width) + 0.5;
      const z = Math.floor(u.pos / width) + 0.5;
      const fx = (u.lastPos % width) + 0.5;
      const fz = Math.floor(u.lastPos / width) + 0.5;
      if (t === undefined) {
        t = this.start(u, way, fx, fz, x, z);
        this.tracks.set(u.id, t);
      } else if (x !== t.tx || z !== t.tz) {
        if (way === Way.Air) t.travelled += Math.hypot(x - t.tx, z - t.tz);
        else {
          t.gap += (Math.min(1.2, env.time - t.movedAt) - t.gap) * 0.3;
          t.movedAt = env.time;
        }
        t.fx = way === Way.Air ? t.tx : fx;
        t.fz = way === Way.Air ? t.tz : fz;
        t.tx = x;
        t.tz = z;
        if (t.type === UnitType.Shell && t.prey === null) this.fire(t);
      } else {
        t.fx = x;
        t.fz = z;
      }
      t.helm?.log(tick, x, z, plans.get(u.id) ?? null, u.targetTile);
      t.state = u;
      t.owner = u.ownerID;
      t.tick = tick;
      if (u.health !== null) {
        if (u.health < t.health) t.hit = env.time;
        t.health = u.health;
      }
    }
    for (const t of this.tracks.values()) if (t.tick !== tick) this.tracks.delete(t.id);
  }

  private start(u: UnitState, way: Way, fx: number, fz: number, x: number, z: number): Track {
    const { env } = this.kit;
    const type = u.unitType as UnitType;
    const { width } = env.context;
    let yaw = Math.atan2(x - fx, z - fz);
    if (u.targetTile !== null && (x === fx && z === fz)) yaw = Math.atan2((u.targetTile % width) - x, Math.floor(u.targetTile / width) - z);
    const y = way === Way.Sea ? 0 : env.heightAt(fx, fz);
    const t: Track = {
      id: u.id, type, way, state: u, owner: u.ownerID, x: fx, y, z: fz, vx: 0, vz: 0, yaw, bend: 0, pitch: 0, tx: x, tz: z, fx, fz,
      movedAt: env.time, gap: 0.15, travelled: Math.hypot(x - fx, z - fz), startY: y, fromX: fx, fromZ: fz, born: env.time, hit: -10, health: u.health ?? 0, trail: 0, nextSmoke: env.time + rand(0, 0.5), tick: 0, over: 0, ending: 0, prey: null, fired: -10, side: 1,
      helm: way === Way.Sea ? new Helm(width, this.wet, env.tick - 1, fx, fz, yaw) : null, adrift: true,
    };
    if (type === UnitType.MIRVWarhead) t.startY = flightHeight(300) * 0.9;
    if (env.visible(fx, y, fz, 6)) this.launch(t);
    return t;
  }

  /** A shell is one shot of a whole volley, from the ship it set out from. */
  private fire(t: Track): void {
    const { env } = this.kit;
    const from = this.nearest(t.fromX, t.fromZ, (s) => s.type === UnitType.Warship && s.owner === t.owner, 6);
    if (from === null) return;
    const [dx, dz] = [t.tx - t.fromX, t.tz - t.fromZ];
    // The ship forgets a target that one shell will sink: then it is whoever lies that way.
    const to =
      this.tracks.get(from.state.targetUnitId ?? -1) ??
      this.nearest(from.tx, from.tz, (s) => s.way === Way.Sea && s.owner !== t.owner && Math.abs(turn(Math.atan2(dx, dz), Math.atan2(s.tx - from.tx, s.tz - from.tz))) < 0.5, 150);
    if (to === null) return;
    t.prey = to;
    from.fired = env.time;
    from.side = Math.sin(turn(from.yaw, Math.atan2(to.x - from.x, to.z - from.z))) > 0 ? 1 : -1;
    const seconds = Math.max(0.2, (Math.hypot(to.tx - from.tx, to.tz - from.tz) / 3) * env.tickLength);
    this.broadsides.fire(this.hull(from), this.hull(to), env.context.ageOf(t.owner), seconds);
  }

  private nearest(x: number, z: number, is: (t: Track) => boolean, within: number): Track | null {
    let best: Track | null = null;
    for (const t of this.tracks.values()) {
      const d = Math.hypot(t.tx - x, t.tz - z);
      if (d >= within || !is(t)) continue;
      within = d;
      best = t;
    }
    return best;
  }

  private hull(t: Track): Hull {
    const { env } = this.kit;
    const age = env.context.ageOf(t.owner);
    const shape = shapeOf(unitModel(this.kindOf(t), age));
    const size = this.shipSize(t, age, shape.radius * 2, env.pixelsAt(t.x, 0, t.z));
    return { id: t.id, x: t.x, z: t.z, yaw: t.yaw, long: shape.radius * 2 * size, beam: shape.radius * 0.3 * size, deck: shape.height * 0.24 * size };
  }

  private launch(t: Track): void {
    const { fx, env } = this.kit;
    const dx = Math.sin(t.yaw);
    const dz = Math.cos(t.yaw);
    if (isPlane(t)) fx.dust(t.x + dx * 2, t.z + dz * 2, 2.6, 16, 0.6);
    else if (t.type === UnitType.AtomBomb) {
      if (t.state.variant === 0) fx.dust(t.x, t.z, 1.6, 7, 0.4);
      else {
        fx.sparks.spark(Spark.Flash, t.x + dx, t.y + 1.2, t.z + dz, 0, 0, 0, 0.26, 3.4, 1.7, 1, 0.45, 0, 0, 7);
        for (let i = 0; i < 8; i++) fx.puffs.puff(t.x + dx, t.y + 1, t.z + dz, dx * rand(1, 6), rand(0.2, 1.2), dz * rand(1, 6), rand(1, 1.9), 0.3, 0.9, 0.5, SMOKE, 2);
        env.shake(0.06, t.x, t.z);
      }
    }
    else if (t.type === UnitType.HydrogenBomb || t.type === UnitType.MIRV || t.type === UnitType.SAMMissile) {
      const big = t.type === UnitType.SAMMissile ? 0.5 : 1;
      fx.sparks.spark(Spark.Flash, t.x, t.y + 1, t.z, 0, 0, 0, 0.8, 5 * big, 1.6, 1, 0.5, 0, 0, 14);
      for (let i = 0; i < 14 * big; i++) {
        const a = rand(0, 6.28);
        const v = rand(2, 5) * big;
        fx.puffs.puff(t.x, t.y + 0.4, t.z, Math.cos(a) * v, rand(0.2, 1), Math.sin(a) * v, rand(1.6, 3), 0.3, rand(0.7, 1.2) * big, 0.7, STEAM, 1.6);
      }
      if (big === 1) env.shake(0.12, t.x, t.z);
    }
  }

  /** Dead units nobody was tracking: born and gone between two ticks. */
  dead(units: readonly DeadUnitFx[]): void {
    const { width } = this.kit.env.context;
    for (const u of units) {
      const type = u.unitType as UnitType;
      if (this.told.has(u.pos) || WAYS[type] === undefined || !u.reachedTarget) continue;
      const x = (u.pos % width) + 0.5;
      const z = Math.floor(u.pos / width) + 0.5;
      if (STRIKES.has(type)) this.strike(type, x, z);
    }
  }

  private reach(type: UnitType): number {
    return this.kit.env.context.config.nukeMagnitudes(type).outer;
  }

  private strike(type: UnitType, x: number, z: number): void {
    this.kit.fx.nuke(x, z, type === UnitType.MIRVWarhead ? 13 : this.reach(type));
  }

  /** A stone or a ball comes down. */
  private crash(weapon: number, x: number, z: number): void {
    const { fx, env } = this.kit;
    const { radius } = WEAPONS[weapon];
    if (!env.visible(x, 0, z, radius * 2)) return;
    fx.dust(x, z, radius * 0.7, 16, 1.1);
    if (weapon > 0) {
      fx.blast(x, z, radius * 0.38);
      fx.smokeColumn(x, z, 0.9, 3, 0.2);
    }
    fx.rings.wave(x, z, 1, radius * 1.3, 1.6, 0.7, 0.85, 0.72, 0.5, 0.8, 0.2);
    fx.rings.mark(Disc.Scorch, x, z, radius * 0.6, radius * 0.7, 9, 0.05, 0.04, 0.03, 0.55);
    env.shake(weapon > 0 ? 0.14 : 0.07, x, z);
  }

  /** Bombs in a row, the first behind the plane that dropped them. */
  private stick(t: Track, x: number, z: number): void {
    const { fx, env } = this.kit;
    const def = WEAPONS[PLANES];
    const { line, radius } = def;
    if (!env.visible(x, 0, z, line)) return;
    const { ax, ay, bx, by } = lineOf(def, { x: t.fromX, y: t.fromZ }, { x, y: z });
    const dx = (bx - ax) / line;
    const dz = (by - ay) / line;
    const n = Math.ceil(line / radius);
    for (let i = 0; i <= n; i++) {
      const far = (i / n) * line;
      const side = rand(-0.4, 0.4) * radius;
      fx.blast(ax + dx * far + dz * side, ay + dz * far - dx * side, radius * 0.42, 0, i * 0.07);
    }
    env.shake(0.35, x, z);
  }

  private finish(t: Track): void {
    const { fx, env } = this.kit;
    this.tracks.delete(t.id);
    const { reachedTarget } = t.state;
    const { width } = env.context;
    const x = (t.state.pos % width) + 0.5;
    const z = Math.floor(t.state.pos / width) + 0.5;
    const near = env.visible(x, 0, z, 8);
    switch (t.type) {
      case UnitType.AtomBomb:
        if (!isPlane(t)) {
          if (reachedTarget) this.crash(t.state.variant ?? 0, x, z);
        } else if (reachedTarget) {
          this.stick(t, x, z);
          this.leave(t);
        } else {
          fx.midair(t.x, t.y, t.z, 2.4);
          fx.smokeColumn(t.x + Math.sin(t.yaw) * 5, t.z + Math.cos(t.yaw) * 5, 0.9, 5, 0.7);
        }
        break;
      case UnitType.HydrogenBomb:
      case UnitType.MIRVWarhead:
        if (reachedTarget) this.strike(t.type, x, z);
        else fx.midair(t.x, t.y, t.z, t.type === UnitType.MIRVWarhead ? 1.4 : 3);
        break;
      case UnitType.MIRV:
        fx.midair(t.x, t.y, t.z, 3);
        break;
      case UnitType.Shell:
        if (!near || !reachedTarget) break;
        if (t.prey === null) fx.blast(x, z, 1.1, 0.4);
        else this.broadsides.hit(this.hull(t.prey), env.context.ageOf(t.owner));
        break;
      case UnitType.TransportShip:
      case UnitType.TradeShip:
      case UnitType.Warship:
        if (reachedTarget) {
          if (near && t.type === UnitType.TransportShip) fx.dust(x, z, 1.4, 6, 0.3, 0.25);
          else if (near) fx.glint(x, 1, z, 5, 1.2, undefined, 0.35);
        } else if (near) {
          fx.blast(t.x, t.z, t.type === UnitType.Warship ? 4.2 : 1.5, 0.4);
          fx.splash(t.x, t.z, 1.6);
          fx.smokeColumn(t.x, t.z, 0.6, 3, 0.2);
        }
        this.leave(t);
        break;
      case UnitType.Train:
        if (!reachedTarget && near && Math.random() < 0.5) fx.blast(t.x, t.z, 1.2, 0.3);
        break;
      default:
    }
  }

  private leave(t: Track): void {
    t.ending = this.kit.env.time;
    if (this.endings.length < 80) this.endings.push(t);
  }

  /** The height a missile has reached, by how much of its way is behind it. */
  private altitude(t: Track, x: number, z: number): number {
    const { env } = this.kit;
    const { width } = env.context;
    const target = t.state.targetTile;
    const ground = env.heightAt(x, z);
    const step = Math.hypot(t.tx - x, t.tz - z);
    const done = Math.max(0, t.travelled - step);
    if (t.type === UnitType.Shell || t.type === UnitType.SAMMissile) {
      const prey = t.state.targetUnitId === null ? undefined : this.tracks.get(t.state.targetUnitId);
      const left = prey === undefined ? 6 : Math.hypot(prey.x - x, prey.z - z);
      const k = done / Math.max(0.01, done + left);
      if (t.type === UnitType.Shell) return 0.7 + Math.min(2.2, (done + left) * 0.12) * 4 * k * (1 - k);
      return lerp(t.startY + 1, prey === undefined ? flightHeight(done * 2) : prey.y, k * k * (3 - 2 * k));
    }
    const left = target === null ? 20 : Math.hypot((target % width) + 0.5 - x, Math.floor(target / width) + 0.5 - z);
    const all = done + left;
    const k = done / Math.max(0.01, all);
    if (isPlane(t)) return Math.max(ground + 4 * smooth(0, 16, done), t.startY + planeHeight(done));
    if (t.type === UnitType.AtomBomb) return lerp(t.startY + 1, ground, k) + shotHeight(t.state.variant ?? 0, all) * 4 * k * (1 - k);
    if (t.type === UnitType.MIRV) return t.startY + flightHeight(300) * Math.sin(Math.min(1, k) * 1.5708);
    if (t.type === UnitType.MIRVWarhead) return Math.max(ground, t.startY * (1 - k * k));
    // The curve bows sideways too, so the way left looks short at first.
    const height = (t.over = Math.max(t.over, flightHeight(all)));
    return Math.max(ground + 0.5, t.startY + height * 4 * k * (1 - k));
  }

  frame(): void {
    const { env } = this.kit;
    const alpha = env.alpha();
    const dt = env.dt;
    for (const t of this.tracks.values()) {
      const px0 = t.x;
      const py0 = t.y;
      const pz0 = t.z;
      if (t.way === Way.Air) {
        t.x = lerp(t.fx, t.tx, alpha);
        t.z = lerp(t.fz, t.tz, alpha);
        t.y = this.altitude(t, t.x, t.z);
        const dx = t.x - px0;
        const dy = t.y - py0;
        const dz = t.z - pz0;
        const flat = Math.hypot(dx, dz);
        if (flat > 0.02) {
          const k = Math.min(1, dt * 16);
          const swing = turn(t.yaw, Math.atan2(dx, dz)) * k;
          t.yaw += swing;
          t.bend += (Math.max(-0.7, Math.min(0.7, (-swing / Math.max(dt, 0.004)) * 0.35)) - t.bend) * Math.min(1, dt * 5);
          t.pitch += (-Math.atan2(dy, flat) * (isPlane(t) ? 0.6 : 1) - t.pitch) * k;
        }
      } else if (t.helm === null) this.glide(t, dt);
      else if (!this.sail(t, t.helm)) continue;
      if (!env.visible(t.x, t.y, t.z, 7)) {
        // Trails still have to be there when the view comes back.
        if (t.way === Way.Air) this.exhaust(t, px0, py0, pz0, 0);
        continue;
      }
      if (env.seenAt(t.x, t.z) < 0.1 && !(t.way === Way.Air && t.owner === env.context.localPlayer())) continue;
      this.show(t, px0, py0, pz0);
    }
    this.finale();
    this.selection();
  }

  /** Steers a ship on; false when it is out of sight. */
  private sail(t: Track, helm: Helm): boolean {
    const { env } = this.kit;
    const size = 9 + 40 / Math.max(1, env.context.tilePixels());
    if (!env.visible(t.tx, 0, t.tz, size)) {
      t.x = t.tx;
      t.z = t.tz;
      t.adrift = true;
      return false;
    }
    const now = env.ticksNow();
    if (t.adrift) helm.place(now);
    else helm.sail(now, env.dt / env.tickLength);
    t.adrift = false;
    t.x = helm.x;
    t.z = helm.z;
    t.yaw = helm.yaw;
    t.vx = (Math.sin(t.yaw) * helm.speed) / env.tickLength;
    t.vz = (Math.cos(t.yaw) * helm.speed) / env.tickLength;
    // Ships heel slowly, and out of the turn.
    t.bend += (Math.max(-1, Math.min(1, helm.swing * 4)) - t.bend) * (1 - Math.exp(-env.dt / 0.35));
    return true;
  }

  /** Follows its tiles like a cart on a loose rope, so corners come out round. */
  private glide(t: Track, dt: number): void {
    const far = Math.hypot(t.tx - t.x, t.tz - t.z);
    if (far > 30) {
      t.x = t.tx;
      t.z = t.tz;
      t.vx = t.vz = 0;
      return;
    }
    const time = Math.min(0.9, Math.max(0.06, t.gap * 1.5));
    const omega = 2 / time;
    const k = omega * Math.min(dt, 0.05);
    const decay = 1 / (1 + k + 0.48 * k * k + 0.235 * k * k * k);
    const step = Math.min(dt, 0.05);
    let d = t.x - t.tx;
    let m = (t.vx + omega * d) * step;
    t.vx = (t.vx - omega * m) * decay;
    t.x = t.tx + (d + m) * decay;
    d = t.z - t.tz;
    m = (t.vz + omega * d) * step;
    t.vz = (t.vz - omega * m) * decay;
    t.z = t.tz + (d + m) * decay;
    const speed = Math.hypot(t.vx, t.vz);
    if (speed > 0.35) {
      const swing = turn(t.yaw, Math.atan2(t.vx, t.vz)) * Math.min(1, dt * (t.way === Way.Rail ? 14 : 5));
      t.yaw += swing;
      t.bend += (Math.max(-1, Math.min(1, swing / Math.max(dt, 0.004))) - t.bend) * Math.min(1, dt * 3);
    } else t.bend *= 0.95;
  }

  private kindOf(t: Track): UnitModelKind {
    switch (t.type) {
      case UnitType.TransportShip:
        return "transport";
      case UnitType.TradeShip:
        return "tradeship";
      case UnitType.Warship:
        return "warship";
      case UnitType.Train:
        if (this.kit.env.context.stage(t.owner, UnitType.Factory) < 2) return t.state.trainType === TrainType.Engine ? "caravan_lead" : "caravan_cart";
        return t.state.trainType !== TrainType.Carriage ? "train_engine" : t.state.loaded ? "train_car" : "train_car_empty";
      case UnitType.Shell:
        return "shell";
      case UnitType.SAMMissile:
        return "interceptor";
      case UnitType.AtomBomb:
        return isPlane(t) ? "bomber" : t.state.variant === 0 ? "stone" : "cannonball";
      case UnitType.MIRV:
        return "mirv";
      case UnitType.MIRVWarhead:
        return "warhead";
      default:
        return "hydrogen";
    }
  }

  private shipSize(t: Track, age: number, long: number, px: number): number {
    const longer = t.type === UnitType.Warship ? WARSHIP : t.type === UnitType.TransportShip ? TRANSPORT : 0;
    const least = longer === WARSHIP ? 24 : longer === TRANSPORT ? 21 : 14;
    const near = longer > 0 ? (LARGER * longer * 2 * shapeOf(unitModel("tradeship", age)).radius) / long : LARGER;
    return Math.min(5, Math.max(near, least / (long * px)));
  }

  /** From afar a warship or a boat of troops is a sign, as scouts are. True when that is all to draw. */
  private sign(t: Track, px: number, color: Color): boolean {
    const show = 1 - smooth(1.6, 2.6, px);
    if (show <= 0) return false;
    const { badges, env } = this.kit;
    if (t.type === UnitType.TransportShip) {
      badges.badge(t.x, 0, t.z, 0, 19, Shape.Round, TROOPS, color, show * env.seenAt(t.x, t.z), 0, 0, -1, Progress.Building, 1);
      return show >= 1;
    }
    const health = t.health / maxHealthWithVeterancy(this.warshipHealth, t.state.veterancy, this.rankBonus);
    const size = this.selected.includes(t.id) ? 23 : 19;
    badges.badge(t.x, 0, t.z, 0, size, Shape.Round, SHIP, color, show * env.seenAt(t.x, t.z), 0, 0, health < 0.995 ? health : -1, Progress.Building, 1);
    return show >= 1;
  }

  private show(t: Track, px0: number, py0: number, pz0: number): void {
    const { env, models, shadows, fx, bars } = this.kit;
    const { context } = env;
    const age = context.ageOf(t.owner);
    const color: Color = context.colorOf(t.owner).fill;
    const px = env.pixelsAt(t.x, t.y, t.z);
    const kind = this.kindOf(t);
    const geometry = unitModel(kind, Math.max(age, t.type === UnitType.Train ? 3 : 0));
    const shape = shapeOf(geometry);
    const now = env.time;
    const seed = hash(t.id);
    if (Math.hypot(t.x - px0, t.z - pz0) * px > 1.2) models.rush();
    if (t.way === Way.Sea) {
      const long = shape.radius * 2;
      const size = this.shipSize(t, age, long, px);
      if (t.type !== UnitType.TradeShip && this.sign(t, px, color)) return;
      const speed = Math.hypot(t.vx, t.vz);
      // A long swell, slower for longer ships.
      const slow = now * (2.2 / Math.sqrt(long));
      const d = models.at(t.x, Math.sin(slow + seed * 6.3) * 0.03 * size, t.z, t.yaw, size, color);
      // Its own guns push it over.
      const kick = now - t.fired < 1.5 ? t.side * 0.09 * Math.exp((t.fired - now) * 2.6) * Math.sin((now - t.fired) * 7) : 0;
      d.roll = Math.sin(slow * 0.83 + seed * 9) * 0.022 - t.bend * 0.075 + kick;
      d.pitch = Math.sin(slow * 1.13 + seed * 4) * 0.014 - Math.min(0.03, speed * 0.003);
      d.flash = Math.max(0, 1 - (now - t.hit) / 0.25) * 0.8;
      models.push(geometry, px);
      if (px > 7 && context.quality.high) models.mirror(geometry, px);
      this.lantern(t.x, t.z, long * size * 0.72, seed, px);
      if (this.selected.length > 0 && this.selected.includes(t.id)) models.outline(geometry, 1, 0.92, 0.6, Math.max(0.07, 1.6 / px / size));
      const strength = clamp01(speed / 3);
      if (strength > 0.05 && t.helm !== null) this.foam(t.helm, long * size, shape.radius * 0.36 * size, strength, seed);
      if (px > 3) shadows.cast(t.x, t.z, shape.radius * size * 0.5, shape.height * size * 0.4, 0.3);
      if (t.type === UnitType.Warship) {
        const most = maxHealthWithVeterancy(this.warshipHealth, t.state.veterancy, this.rankBonus);
        const health = t.health / most;
        const hurt = health < 0.995;
        if ((hurt || t.state.veterancy > 0) && px > 1.1) bars.bar(t.x, shape.height * size, t.z, 9, hurt ? health : -1, Math.min(56, Math.max(18, long * size * px * 0.5)), t.state.veterancy, smooth(1.1, 1.8, px));
        if (hurt && health < 0.5 && px > 3) this.broadsides.burn(this.hull(t), health, env.dt);
        if (hurt && health < 0.5 && now > t.nextSmoke && px > 4) {
          t.nextSmoke = now + 0.11;
          fx.puffs.puff(t.x, shape.height * 0.4 * size, t.z, t.vx * 0.5, rand(1, 1.7), t.vz * 0.5, 1.7, 0.12 * size, rand(0.3, 0.48) * size, health < 0.25 ? 0.9 : 0.15, SOOT, 0.7);
        }
      }
      if (shape.smoke.length > 0) this.stack(t, shape.smoke, size, px, age);
      return;
    }
    if (t.way === Way.Rail) {
      const size = Math.min(3.4, Math.max(1, 9 / (2 * px)));
      const wet = context.game.isWater(t.state.pos);
      const y = wet ? 0.55 : Math.max(env.heightAt(t.x, t.z), 0) + 0.12;
      const ahead = env.heightAt(t.x + Math.sin(t.yaw) * 0.8, t.z + Math.cos(t.yaw) * 0.8);
      const behind = env.heightAt(t.x - Math.sin(t.yaw) * 0.8, t.z - Math.cos(t.yaw) * 0.8);
      t.y += (y - t.y) * Math.min(1, env.dt * 12);
      const d = models.at(t.x, t.y, t.z, t.yaw, size, color);
      d.pitch = wet ? 0 : -Math.atan2(ahead - behind, 1.6);
      d.flash = t.state.loaded === true ? 0.06 : 0;
      models.push(geometry, px);
      if (t.state.trainType !== TrainType.Carriage) this.lantern(t.x + Math.sin(t.yaw) * size, t.z + Math.cos(t.yaw) * size, 2.2 * size, seed, px);
      if (px > 4) shadows.cast(t.x, t.z, 0.75 * size, 0.6 * size, 0.32);
      if (kind === "train_engine" && t.state.trainType === TrainType.Engine) this.stack(t, shape.smoke.length > 0 ? shape.smoke : STACK, size, px, age);
      return;
    }
    if (t.prey !== null) return;
    const least = t.type === UnitType.Shell ? 3.5 : isPlane(t) ? 36 : t.type === UnitType.AtomBomb ? 9 : t.type === UnitType.SAMMissile ? 12 : t.type === UnitType.MIRVWarhead ? 9 : 22;
    const long = shape.radius * 2;
    const base = t.type === UnitType.HydrogenBomb || t.type === UnitType.MIRV ? 2.7 : isPlane(t) ? PLANE : t.type === UnitType.AtomBomb ? 1.7 : 1;
    const size = Math.min(12, Math.max(base, least / (long * px)));
    const d = models.at(t.x, t.y, t.z, t.yaw, size, color);
    d.pitch = t.pitch;
    d.roll = t.bend;
    d.glow = 1.6;
    models.push(geometry, px);
    const lift = t.y - Math.max(0, env.heightAt(t.x, t.z));
    shadows.cast(t.x, t.z, shape.radius * size * (isPlane(t) ? 0.8 : 0.4), 0.2, 0.34 * (1 - smooth(20, 60, lift)), lift);
    this.exhaust(t, px0, py0, pz0, px);
  }

  /** The light a ship or a train carries about after dark. */
  private lantern(x: number, z: number, radius: number, seed: number, px: number): void {
    const { env, fx } = this.kit;
    const on = smooth(seed * 0.6, seed * 0.6 + 0.3, env.uniforms.uLamps.value) * smooth(4, 7, px);
    if (on > 0) fx.rings.disc(Disc.Light, x, z, radius, 1, 0.42, 0.09, 0.42 * on);
  }

  private foam(helm: Helm, long: number, hull: number, strength: number, seed: number): void {
    const { spot } = this;
    const at = (tiles: number) => {
      helm.behind(tiles - long * 0.42, spot);
      return spot;
    };
    this.kit.wakes.wake(at, long * (1.3 + strength * 1.5), hull, strength, seed * 10);
  }
  private readonly spot = { x: 0, z: 0 };

  private stack(t: Track, smoke: readonly (readonly [number, number, number])[], size: number, px: number, age: number): void {
    const { env, fx } = this.kit;
    if (px < 10 || env.time < t.nextSmoke || age !== 3) return;
    t.nextSmoke = env.time + 0.09;
    const [lx, ly, lz] = smoke[Math.floor(Math.random() * smoke.length)];
    const c = Math.cos(t.yaw);
    const n = Math.sin(t.yaw);
    fx.puffs.puff(t.x + (lx * c + lz * n) * size, t.y + ly * size, t.z + (-lx * n + lz * c) * size, t.vx * 0.72, rand(0.9, 1.3), t.vz * 0.72, rand(1, 1.5), 0.09 * size, rand(0.19, 0.3) * size, 0, t.way === Way.Rail && age <= 4 ? STEAM : SMOKE, 0.9);
  }

  /** Smoke laid evenly along the way flown since the last frame. */
  private exhaust(t: Track, x0: number, y0: number, z0: number, px: number): void {
    if (t.type === UnitType.Shell || t.travelled < 0.5) return;
    const { fx } = this.kit;
    const { puffs, sparks } = fx;
    // A plane leaves two thin trails, a ball a wisp, a stone none.
    if (t.type === UnitType.AtomBomb) {
      if (isPlane(t) && px > 2) this.contrails(t, x0, y0, z0);
      else if (t.state.variant === 1 && px > 2) puffs.puff(t.x, t.y, t.z, 0, 0.1, 0, 0.7, 0.2, 0.45, 0.4, SMOKE, 0.8);
      return;
    }
    const small = t.type === UnitType.MIRVWarhead || t.type === UnitType.SAMMissile;
    const crowded = puffs.pool.room < 700;
    if (crowded && small) return;
    const gap = small ? 0.85 : 1.25;
    const dx = t.x - x0;
    const dy = t.y - y0;
    const dz = t.z - z0;
    const d = Math.hypot(dx, dy, dz);
    if (d > 60) return;
    t.trail += d;
    const n = Math.min(24, Math.floor(t.trail / gap));
    t.trail -= n * gap;
    const s = small ? 0.42 : 1.15;
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n;
      puffs.puff(x0 + dx * k, y0 + dy * k, z0 + dz * k, rand(-0.3, 0.3), rand(-0.2, 0.3), rand(-0.3, 0.3), small ? 1 : rand(2.4, 3), s * 0.5, s * rand(0.95, 1.3), 0.75, STEAM, 0.8);
    }
    if (!small || !crowded) sparks.spark(Spark.Glow, t.x, t.y, t.z, 0, 0, 0, 0.09, s * 1.7, 1.6, 0.8, 0.3, 0, 0, small ? 5 : 11);
  }

  private contrails(t: Track, x0: number, y0: number, z0: number): void {
    const { puffs } = this.kit.fx;
    const dx = t.x - x0;
    const dz = t.z - z0;
    const d = Math.hypot(dx, dz);
    if (d > 60 || puffs.pool.room < 700) return;
    t.trail += d;
    const n = Math.min(20, Math.floor(t.trail / 0.8));
    t.trail -= n * 0.8;
    for (let i = 0; i < n; i++) {
      const k = (i + 0.5) / n;
      for (const side of [-2.4, 2.4])
        puffs.puff(x0 + dx * k + Math.cos(t.yaw) * side, lerp(y0, t.y, k), z0 + dz * k - Math.sin(t.yaw) * side, 0, 0.1, 0, rand(1.2, 1.7), 0.2, 0.5, 0, STEAM, 0.6);
    }
  }

  private finale(): void {
    const { env, models } = this.kit;
    const { context } = env;
    let kept = 0;
    for (const t of this.endings) {
      const k = (env.time - t.ending) / (isPlane(t) ? 3.6 : 2);
      if (k >= 1) continue;
      this.endings[kept++] = t;
      if (env.seenAt(t.x, t.z) < 0.1) continue;
      const geometry = unitModel(this.kindOf(t), context.ageOf(t.owner));
      const px = env.pixelsAt(t.x, t.y, t.z);
      const long = shapeOf(geometry).radius * 2;
      if (isPlane(t)) {
        // Turns hard for home, to be clear of the blast.
        const side = hash(t.id) < 0.5 ? -1 : 1;
        const speed = Math.min(64, 7 / env.tickLength) * (1 - 0.35 * k);
        const [x0, y0, z0] = [t.x, t.y, t.z];
        t.bend += (0.85 * smooth(0, 0.12, k) * (1 - smooth(0.5, 0.75, k)) - t.bend) * Math.min(1, env.dt * 6);
        t.yaw += env.dt * 1.75 * t.bend * side;
        t.x += Math.sin(t.yaw) * speed * env.dt;
        t.z += Math.cos(t.yaw) * speed * env.dt;
        t.y += env.dt * 3;
        this.contrails(t, x0, y0, z0);
        const d = models.at(t.x, t.y, t.z, t.yaw, Math.min(12, Math.max(PLANE, 36 / (long * px))) * (1 - smooth(0.8, 1, k)), context.colorOf(t.owner).fill);
        d.pitch = -0.08;
        d.roll = -t.bend * side;
      } else {
        const size = this.shipSize(t, context.ageOf(t.owner), long, px);
        const { fill } = context.colorOf(t.owner);
        if (t.state.reachedTarget) {
          // Glides in, ties up, and is gone.
          const near = 1 - Math.exp(-env.dt * 2.5);
          t.x += (t.tx - t.x) * near;
          t.z += (t.tz - t.z) * near;
          t.bend *= 1 - near;
          models.at(t.x, 0, t.z, t.yaw, size * (1 - smooth(0.45, 1, k)), fill).roll = -t.bend * 0.075;
        } else {
          const d = models.at(t.x, -k * k * 3, t.z, t.yaw, size, fill);
          d.pitch = -k * 0.7;
          d.roll = k * 0.5;
          d.char = smooth(0, 0.3, k);
        }
      }
      models.push(geometry, px);
    }
    this.endings.length = kept;
  }

  private selection(): void {
    const { env, fx } = this.kit;
    for (const id of this.selected) {
      const t = this.tracks.get(id);
      if (t === undefined) continue;
      const px = env.pixelsAt(t.x, 0, t.z);
      const age = env.context.ageOf(t.owner);
      const long = shapeOf(unitModel(this.kindOf(t), age)).radius * 2;
      const r = Math.max(long * this.shipSize(t, age, long, px) * 0.75, 17 / px) + Math.sin(env.time * 4) * 0.12;
      fx.rings.ring(t.x, t.z, r, 0.16, 1, 0.86, 0.45, 1, r * 0.9, 1.6, 2.2);
    }
  }

  get count(): number {
    return this.tracks.size;
  }
}

const isPlane = (t: Track): boolean => t.type === UnitType.AtomBomb && t.state.variant === PLANES;
const PLANE = 2.6;
const STACK: readonly (readonly [number, number, number])[] = [[0, 1.2, 0.66]];
