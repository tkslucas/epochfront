import { buildingDef, buildingLook } from "@openfront/engine-api/epoch/Structures";
import { WONDERS } from "@openfront/engine-api/epoch/Wonders";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import { fortRange } from "@openfront/engine-lib/epoch/Rules";
import { FORT_DOWN, SPY_CAUGHT } from "@openfront/engine-lib/epoch/Spies";
import { type BufferGeometry, Color } from "three";
import { STRUCTURE_TYPES, type UnitState } from "../../../render/types";
import type { PlayerView } from "../../../view";
import type { EpochView } from "../../../view/EpochView";
import { GRAND, hasStructureModel, modelsOf, structureModel, tierOf, wonderModel } from "../../models";
import { clamp01, hash, lerp, rand, smooth } from "../core/Env";
import { HASTE } from "../core/Lod";
import { Bed } from "../core/Models";
import { DUST, SMOKE, SOOT, STEAM } from "../fx/Puffs";
import { Spark } from "../fx/Sparks";
import { iconCell } from "../overlay/Atlas";
import { Progress, Shape } from "../overlay/Badges";
import { RANK, buildingRank, symbolSize } from "../overlay/Sizes";
import { Font } from "../overlay/Labels";
import { breathe } from "./Breath";
import { type Kit, shapeOf } from "./Kit";
import { scaffold } from "./Scaffold";
import { rubble, standard } from "./Standard";

/** Badges take over below this many pixels a tile, and are gone above the second. */
const FAR = 2.45;
const NEAR = 2.85;
const DYING = 2.1;
/** Seconds in which one shape gives way to the next, a scaffold comes down, and a new flag flies. */
const CHANGING = 0.9;
const UNVEILING = 1.3;
const FLYING = 3.4;
const LUMPS = 9;

export interface Site {
  id: number;
  type: UnitType;
  state: UnitState;
  owner: number;
  x: number;
  y: number;
  z: number;
  yaw: number;
  age: number;
  tier: number;
  level: number;
  geometry: BufferGeometry;
  radius: number;
  height: number;
  icon: number;
  wonder: string | null;
  /** Its owner's technology has made something else of it. */
  turned: boolean;
  color: Color;
  /** Effect clocks: when it was placed, took this shape, changed hands, fell. */
  born: number;
  formed: number;
  taken: number;
  fell: number;
  leaving: boolean;
  building: boolean;
  /** What stood here before it took this shape, and when it was finished. */
  was: BufferGeometry | null;
  built: number;
  /** When it changes to its owner's new age. */
  nextAge: number;
  nextAt: number;
  nextSmoke: number;
  hover: number;
}

/** The radius a site takes up close. */
const stretch = (s: Site): number => s.radius * (s.wonder !== null ? GRAND : 1);

/** Everything that stands on the map: districts, defenses and wonders. */
export class Structures {
  readonly sites = new Map<number, Site>();
  private sorted: Site[] = [];
  private readonly ages = new Map<number, number>();
  private readonly scratch = new Color();
  private highlight: Set<string> | null = null;
  private pointer: { x: number; z: number } | null = null;
  private started = false;
  /** Raised when a building comes, goes or changes hands. */
  version = 0;

  constructor(private readonly kit: Kit) {}

  setHighlight(types: readonly string[] | null): void {
    this.highlight = types !== null && types.length > 0 ? new Set(types) : null;
  }

  highlights(type: string): boolean {
    return this.highlight?.has(type) ?? false;
  }

  setPointer(x: number, z: number): void {
    this.pointer ??= { x, z };
    this.pointer.x = x;
    this.pointer.z = z;
  }

  update(units: ReadonlyMap<number, UnitState>): void {
    const { env } = this.kit;
    let changed = false;
    for (const u of units.values()) {
      if (!STRUCTURE_TYPES.has(u.unitType)) continue;
      const site = this.sites.get(u.id);
      if (site === undefined) {
        if (u.isActive && this.add(u)) changed = true;
      } else if (!u.isActive) {
        if (site.fell === Infinity) this.fall(site);
        changed = true;
      } else {
        changed = this.sync(site) || changed;
      }
    }
    for (const site of this.sites.values())
      if (site.fell === Infinity && !units.has(site.id)) {
        this.fall(site);
        changed = true;
      }
    this.started ||= env.tick > 0;
    if (changed) this.sort();
  }

  private sort(): void {
    this.version++;
    this.sorted = [...this.sites.values()].sort((a, b) => a.z - b.z);
  }

  private add(u: UnitState): boolean {
    const type = u.unitType as UnitType;
    const wonder = type === UnitType.Wonder ? (WONDERS[u.variant ?? 0] ?? WONDERS[0]) : null;
    if (wonder === null && !hasStructureModel(type)) return false;
    const { env } = this.kit;
    const { width } = env.context;
    const x = (u.pos % width) + 0.5;
    const z = Math.floor(u.pos / width) + 0.5;
    const age = env.context.ageOf(u.ownerID);
    const turned = env.context.turned(u.ownerID, type);
    const site: Site = {
      id: u.id,
      type,
      state: u,
      owner: u.ownerID,
      x,
      y: 0,
      z,
      yaw: 0,
      age,
      tier: tierOf(u.level),
      level: u.level,
      geometry: null!,
      radius: 1,
      height: 1,
      icon: iconCell(wonder?.icon ?? buildingLook(type, age, turned).icon),
      turned,
      wonder: wonder?.name ?? null,
      color: env.context.colorOf(u.ownerID).fill.clone(),
      born: this.started ? env.time : -10,
      formed: this.started ? env.time : -10,
      taken: -10,
      fell: Infinity,
      leaving: false,
      building: u.underConstruction,
      was: null,
      built: -10,
      nextAge: age,
      nextAt: Infinity,
      nextSmoke: env.time + rand(0, 1),
      hover: 0,
    };
    this.shape(site);
    site.yaw = type === UnitType.Port ? this.toWater(x, z) : wonder !== null ? 0 : (hash(u.id) - 0.5) * 0.5;
    this.settle(site);
    this.embed(site);
    this.sites.set(u.id, site);
    if (this.started && this.kit.fx.detail(x, z) > 0) this.kit.fx.dust(x, z, site.radius * 0.7, 9);
    return true;
  }

  private shape(site: Site): void {
    site.geometry = site.wonder !== null ? wonderModel(WONDERS[site.state.variant ?? 0].id) : structureModel(site.type, site.age, site.tier, site.turned);
    const s = shapeOf(site.geometry);
    site.radius = s.radius;
    site.height = s.height;
    if (site.wonder !== null) return;
    const { type, age, tier, turned } = site;
    const next = (a: number, t: number, now: boolean) => this.foresee(`${type}/${a}/${t}/${now}`, () => [() => structureModel(type, a, t, now)]);
    next(age + 1, tier, turned);
    next(age, tier + 1, turned);
    if (!turned && buildingDef(type)?.turn !== undefined) next(age, tier, true);
  }

  /** Has models made while there is time, or a new age would hold up the frames it begins in. */
  private foresee(what: string, makers: () => (() => BufferGeometry)[]): void {
    if (this.foreseen.has(what)) return;
    this.foreseen.add(what);
    for (const make of makers()) this.kit.models.plan(make);
  }
  private readonly foreseen = new Set<string>();

  /** Stands on the high side of its slope. */
  private settle(site: Site): void {
    const { env } = this.kit;
    const mid = env.heightAt(site.x, site.z);
    if (site.type === UnitType.Port) {
      site.y = Math.max(0.12, Math.min(mid, 0.3));
      return;
    }
    let high = mid;
    for (let i = 0; i < 8; i++) {
      const r = stretch(site) * 0.5;
      high = Math.max(high, env.heightAt(site.x + Math.cos(i * 0.785) * r, site.z + Math.sin(i * 0.785) * r));
    }
    site.y = Math.max(0.02, Math.min(high, mid + stretch(site) * 0.3));
  }

  /** The land comes up to its walls; a quay lies on top of it. */
  private embed({ id, x, z, yaw, geometry, wonder }: Site): void {
    this.kit.env.context.bed(id, { geometry, x, z, yaw, scale: wonder !== null ? GRAND : 1, wild: false });
  }

  private toWater(x: number, z: number): number {
    const { game, width, height } = this.kit.env.context;
    let dx = 0;
    let dz = 0;
    for (let a = 0; a < 24; a++)
      for (let r = 1; r <= 5; r++) {
        const cx = Math.cos((a / 24) * Math.PI * 2);
        const cz = Math.sin((a / 24) * Math.PI * 2);
        const tx = Math.floor(x + cx * r);
        const tz = Math.floor(z + cz * r);
        if (tx < 0 || tz < 0 || tx >= width || tz >= height || !game.isWater(tz * width + tx)) continue;
        dx += cx / r;
        dz += cz / r;
      }
    return dx === 0 && dz === 0 ? 0 : Math.atan2(dx, dz);
  }

  private sync(site: Site): boolean {
    const { env, fx } = this.kit;
    const u = site.state;
    let changed = false;
    if (site.building && !u.underConstruction) {
      site.building = false;
      site.formed = site.built = env.time;
      changed = true;
      const near = fx.detail(site.x, site.z);
      if (near > 0) {
        fx.dust(site.x, site.z, site.radius * 0.8, 12);
        fx.glint(site.x, site.y + site.height * 0.5, site.z, 5, site.radius * 0.7);
        this.cheer(site, 14);
      }
    } else site.building = u.underConstruction;
    if (u.level !== site.level) {
      const up = u.level > site.level;
      site.level = u.level;
      const tier = tierOf(u.level);
      site.formed = env.time;
      if (tier !== site.tier) {
        site.tier = tier;
        if (up) site.was = site.geometry;
        this.shape(site);
        this.embed(site);
      }
      changed = true;
      if (fx.detail(site.x, site.z) > 0) {
        fx.dust(site.x, site.z, site.radius * 0.8, 8);
        if (up) {
          fx.glint(site.x, site.y + site.height * 0.6, site.z, 6, site.radius * 0.7);
          fx.rings.wave(site.x, site.z, 1, site.radius * 1.7, 0.7, 0.7, 1, 0.78, 0.35, 0.8, 0.5);
          this.cheer(site, 10);
        } else fx.blast(site.x, site.z, 2, 0.5);
      }
    }
    if (u.ownerID !== site.owner) {
      site.owner = u.ownerID;
      site.taken = env.time;
      changed = true;
      const age = env.context.ageOf(u.ownerID);
      if (age !== site.age || env.context.turned(u.ownerID, site.type) !== site.turned) {
        site.nextAge = age;
        site.nextAt = env.time + 0.6;
      }
      const c = env.context.colorOf(u.ownerID).fill;
      fx.rings.wave(site.x, site.z, 1, site.radius * 2.6, 1.1, 1, c.r * 1.3, c.g * 1.3, c.b * 1.3, 1, 0.25);
      if (fx.detail(site.x, site.z) > 0) {
        fx.dust(site.x, site.z, site.radius, 12);
        fx.sparks.burst(Spark.Streak, site.x, site.y + 1, site.z, 16, 7, 0.9, 0.12, c.r * 2, c.g * 2, c.b * 2, 7);
        fx.embers(site.x, site.z, 8, site.radius);
        fx.smokeColumn(site.x + site.radius * 0.4, site.z + site.radius * 0.2, site.radius * 0.1, 2.5, 0.2);
      }
    }
    return changed;
  }

  /** Bright scraps in the owner's color, thrown from the roofs. */
  private cheer(s: Site, count: number): void {
    const { fx } = this.kit;
    const { r, g, b } = s.color;
    for (let i = 0; i < count; i++) {
      const a = rand(0, 6.28);
      const v = s.radius * rand(0.5, 1.1);
      const k = i % 3 === 0 ? 1.1 : 0;
      fx.sparks.spark(Spark.Streak, s.x, s.y + s.height * 0.7, s.z, Math.cos(a) * v, rand(3.2, 5.5), Math.sin(a) * v, rand(1, 1.7), 0.075, r * 1.5 + k, g * 1.5 + k * 0.8, b * 1.5 + k * 0.4, 6, 0.9, 1.6, rand(0, 0.25));
    }
  }

  private fall(site: Site): void {
    const { env, fx } = this.kit;
    site.leaving = site.state.markedForDeletion !== false;
    site.fell = env.time;
    env.context.bed(site.id, null);
    if (site.leaving) fx.dust(site.x, site.z, site.radius * 0.8, 14);
    else if (env.visible(site.x, site.y, site.z, 12)) {
      fx.collapse(site.x, site.z, site.radius);
      // The dust of the fall rolls outward once it is down.
      if (fx.detail(site.x, site.z) > 0) {
        fx.dust(site.x, site.z, site.radius * 1.15, 18, site.radius * 0.26, 0.75);
        fx.embers(site.x, site.z, 14, site.radius * 1.4, 0.5);
      }
    }
  }

  /** Lumps thrown out of what comes down; they bounce once and are gone with it. */
  private lumps(s: Site, t: number, size: number): void {
    const { env, models } = this.kit;
    for (let i = 0; i < LUMPS; i++) {
      const [a, b, c] = [hash(s.id * 7 + i), hash(s.id * 13 + i * 3), hash(s.id * 5 + i * 11)];
      const age = t - 0.1 - b * 0.5;
      if (age <= 0) continue;
      const up = 3.5 + c * 4;
      const air = up / 6.5;
      const turn = a * 6.28;
      const gone = Math.min(1, age / (air * 1.45));
      const far = s.radius * size * (0.7 + b * 0.8) * gone;
      const hop = age < air ? up * age - 6.5 * age * age : Math.max(0, up * 0.3 * (age - air) - 6.5 * (age - air) ** 2);
      const [x, z] = [s.x + Math.cos(turn) * far, s.z + Math.sin(turn) * far];
      const d = models.at(x, Math.max(0, env.heightAt(x, z)) + 0.1 + hop + s.height * 0.3 * Math.max(0, 1 - age / air), z, a * 9 + gone * 5, (0.3 + c * 0.45) * (1 - smooth(DYING - 0.4, DYING, t)), s.color);
      d.pitch = 0.01 + gone * (4 + b * 5);
      d.char = 0.3 + b * 0.4;
      models.push(rubble());
    }
  }

  /** The new owner's flag flies over it for a while. */
  private fly(s: Site, px: number, size: number): void {
    const { env, models } = this.kit;
    const t = env.time - s.taken;
    if (t > FLYING) return;
    // Big enough to be read, small enough to belong to the building.
    const tall = Math.min(s.radius * 1.5, Math.max(s.radius * 0.8, 42 / px)) * size;
    const open = smooth(0, 0.35, t) * (1 - smooth(FLYING - 0.5, FLYING, t));
    const d = models.at(s.x, s.y + s.height * size * 0.72 - tall * 0.25 * (1 - open), s.z, 0, tall * open, s.color);
    d.squash = 1 + 0.14 * Math.sin(t * 9) * Math.exp(-t * 3);
    d.glow = 1.2;
    models.push(standard());
  }

  /** The heart of a civilization: its biggest, oldest city. */
  capital(owner: number): Site | null {
    let best: Site | null = null;
    for (const s of this.sites.values()) {
      if (s.owner !== owner || s.fell !== Infinity) continue;
      const rank = (t: Site) => (t.type === UnitType.City ? 1000 : 0) + t.level * 4 - t.id * 1e-6;
      if (best === null || rank(s) > rank(best)) best = s;
    }
    return best;
  }

  /** A new age reaches each building as it spreads from the capital. */
  syncAges(): void {
    const { env } = this.kit;
    const { context } = env;
    const late = (s: Site, age: number) => s.age !== age || s.turned !== context.turned(s.owner, s.type);
    for (const s of this.sites.values()) {
      const age = env.context.ageOf(s.owner);
      if (this.ages.get(s.owner) === age && !late(s, age)) continue;
      const known = this.ages.has(s.owner);
      this.ages.set(s.owner, age);
      for (const a of [age, age + 1]) this.foresee(`${a}`, () => modelsOf(a));
      const heart = this.capital(s.owner);
      for (const t of this.sites.values()) {
        if (t.owner !== s.owner || t.nextAt !== Infinity || !late(t, age)) continue;
        t.nextAge = age;
        t.nextAt = known && heart !== null ? env.time + 0.5 + Math.hypot(t.x - heart.x, t.z - heart.z) / 42 + hash(t.id) * 0.25 : 0;
      }
    }
  }

  private renew(site: Site): void {
    const { env, fx } = this.kit;
    const quiet = site.nextAt === 0;
    site.age = site.nextAge;
    site.nextAt = Infinity;
    if (site.wonder !== null) return;
    site.turned = env.context.turned(site.owner, site.type);
    site.icon = iconCell(buildingLook(site.type, site.age, site.turned).icon);
    if (!quiet) site.was = site.geometry;
    this.shape(site);
    this.settle(site);
    this.embed(site);
    if (quiet) return;
    site.formed = env.time;
    if (fx.detail(site.x, site.z) > 0) {
      fx.dust(site.x, site.z, site.radius * 0.8, 10);
      fx.glint(site.x, site.y + site.height * 0.5, site.z, 6, site.radius * 0.8);
    }
  }

  resettle(): void {
    for (const s of this.sites.values()) this.settle(s);
  }

  private hovered(): Site | null {
    const p = this.pointer;
    if (p === null) return null;
    let best: Site | null = null;
    let near = Infinity;
    for (const s of this.sites.values()) {
      const d = Math.hypot(s.x - p.x, s.z - p.z);
      if (d < stretch(s) * 1.15 && d < near && s.fell === Infinity) {
        best = s;
        near = d;
      }
    }
    return best;
  }

  /** How far a building is, 0-1; below 0 when nothing is going on. */
  private progress(site: Site): { value: number; kind: Progress } {
    const u = site.state;
    const { env } = this.kit;
    const { config } = env.context;
    const out = this.answer;
    out.value = -1;
    out.kind = Progress.Building;
    const now = env.ticksNow();
    if (u.markedForDeletion !== false) {
      out.kind = Progress.Leaving;
      out.value = clamp01((u.markedForDeletion - now) / config.deletionMarkDuration());
    } else if (u.underConstruction && u.constructionStartTick !== null) {
      const all = u.buildTicks ?? config.unitInfo(site.type).constructionDuration ?? 50;
      out.value = clamp01((now - u.constructionStartTick) / Math.max(1, all));
    } else if (u.missileTimerQueue.length > 0 && (site.type === UnitType.MissileSilo || site.type === UnitType.SAMLauncher)) {
      const wait = site.type === UnitType.SAMLauncher ? config.SAMCooldown() : config.SiloCooldown();
      let ready = u.level - u.missileTimerQueue.length;
      for (const t of u.missileTimerQueue) ready += clamp01((now - t) / wait);
      out.kind = Progress.Loading;
      out.value = clamp01(ready / Math.max(1, u.level));
      if (out.value >= 0.999) out.value = -1;
    } else {
      const until = this.epoch?.forts.get(site.id);
      if (until !== undefined && until > now) {
        out.kind = Progress.Leaving;
        out.value = clamp01((until - now) / FORT_DOWN);
      }
    }
    return out;
  }
  /** Knocked out forts, and whether a spy is being sent. */
  epoch: EpochView | null = null;
  private readonly answer = { value: -1, kind: Progress.Building };

  frame(): void {
    const { env, models, shadows, badges, labels, fx } = this.kit;
    const { context } = env;
    const now = env.time;
    const over = this.hovered();
    const start = performance.now();
    let gone = false;
    for (const s of this.sorted) {
      // New models take a while to make: a nation that changes at once does so over several frames.
      if (now >= s.nextAt && performance.now() - start < HASTE) this.renew(s);
      const falling = now - s.fell;
      if (falling > DYING) {
        this.sites.delete(s.id);
        gone = true;
        continue;
      }
      s.hover += ((s === over ? 1 : 0) - s.hover) * Math.min(1, env.dt * 12);
      // Before it is culled, so that it doesn't flash its old color when it comes into view.
      const taken = clamp01((now - s.taken) / 0.9);
      s.color.lerp(context.colorOf(s.owner).fill, taken >= 1 ? 1 : Math.min(1, env.dt * 5));
      const px = env.pixelsAt(s.x, s.y, s.z);
      const seen = env.visible(s.x, s.y + s.height * 0.4, s.z, Math.max(stretch(s) * 1.8, s.height * GRAND)) ? env.seenAt(s.x, s.z) : 0;
      if (seen < 0.1) {
        models.expect(s.geometry);
        continue;
      }
      const show = 1 - smooth(FAR, NEAR, px);
      const lit = this.highlight === null ? 0 : this.highlight.has(s.type) ? 1 : -1;
      const progress = this.progress(s);
      const wonder = s.wonder !== null;
      const big = Math.min(wonder ? 2.6 : 1.85, (wonder ? 14 : 7.8) / s.radius, Math.max(wonder ? GRAND : 1, (wonder ? 105 : 40) / (2 * s.radius * px)));
      const reveal = smooth(0.1, 0.8, seen);

      if (show < 1 || wonder) {
        const born = clamp01((now - s.formed) / 0.55);
        // Settles with a small bounce.
        const pop = born >= 1 ? 1 : 1 + Math.sin(born * Math.PI * 2.2) * 0.16 * (1 - born) - (1 - born) ** 3 * 0.35;
        const size = big * (wonder ? 1 : 1 - show) * reveal;
        const flash = Math.max(0, 1 - (now - s.formed) / 0.55) * (s.building ? 0 : 0.5) + Math.max(0, 1 - taken) * 0.55 * (s.taken > 0 ? 1 : 0);
        const d = models.at(s.x, s.y + s.hover * 0.12, s.z, s.yaw, size, s.color);
        d.squash = pop;
        d.bed = s.type === UnitType.Port ? Bed.None : Bed.Site;
        d.flash = flash + s.hover * 0.12 + (lit > 0 ? 0.22 + 0.12 * Math.sin(now * 5) : 0);
        d.glow = 0.75 + s.age * 0.16;
        const changing = (now - s.formed) / CHANGING;
        if (changing >= 1 || px < NEAR) s.was = null;
        if (falling >= 0) {
          d.sink = smooth(0.1, DYING * 0.7, falling);
          d.char = s.leaving ? 0 : smooth(0, 0.4, falling);
          d.y -= smooth(DYING * 0.45, DYING, falling) * s.height * 0.3;
          if (!s.leaving && env.lively) {
            // It staggers, then leans over as it goes down.
            const lean = smooth(0.05, DYING * 0.8, falling) * 0.32 + Math.sin(now * 46) * 0.018 * (1 - smooth(0.1, 0.7, falling));
            d.roll = lean * (hash(s.id + 5) < 0.5 ? -1 : 1);
            d.pitch = lean * 0.6 * (hash(s.id + 9) - 0.5);
          }
        } else if (s.was !== null && env.lively) d.cut = 0.12 + smooth(0.05, 1, changing) * s.height * 1.02;
        const grown = 0.12 + Math.max(0, progress.value) * s.height * 1.02;
        if (s.building) d.cut = grown;
        models.push(s.geometry, px);
        if (s.was !== null && env.lively && falling < 0) {
          // The old one goes down as the new one comes up through it.
          const q = models.at(s.x, s.y, s.z, s.yaw, size, s.color);
          q.sink = smooth(0, 0.75, changing);
          q.y -= smooth(0.3, 0.9, changing) * s.height * 0.4;
          models.push(s.was, px);
        }
        const outline = Math.max(s.hover, lit > 0 ? 1 : 0);
        if (outline > 0.05 && falling < 0 && !s.building) models.outline(s.geometry, 1, 0.9, 0.62, outline * Math.max(0.09, 1.8 / px / size));
        const down = (now - s.built) / UNVEILING;
        if (s.building || (down < 1 && falling < 0 && px > NEAR)) {
          const q = models.at(s.x, s.y, s.z, s.yaw, size, s.color);
          q.squash = smooth(0, 0.5, now - s.born);
          // Taken down from the top when the work is done.
          if (!s.building) q.cut = (1 - smooth(0, 1, down)) * (s.height + 3);
          models.push(scaffold(s.radius, s.height, s.age), px);
          if (s.building && px > 8) this.work(s, size, grown);
        }
        if (px > NEAR && falling < 0) this.fly(s, px, size);
        if (falling >= 0 && !s.leaving && px > 5 && env.lively) this.lumps(s, falling, size);
        if (falling < 0 && !s.building) breathe(this.kit, s.geometry, s.x, s.y, s.z, s.yaw, size, px);
        if (px > 3) shadows.cast(s.x, s.z, s.radius * size * 0.92, (s.building ? s.height * Math.max(0.1, progress.value) : s.height) * size * 0.55 * (1 - d.sink), 0.42);
        if (px > 6 && now > s.nextSmoke && falling < 0 && !s.building) this.chimneys(s, size);
      }

      if (falling >= 0) continue;
      const dim = lit < 0 ? 0.35 : 1;
      const mid = smooth(4, 5.5, px);
      if (show > 0.01 && !(wonder && show < 0.2)) {
        const size = symbolSize(wonder ? RANK.wonder : buildingRank(s.type), px) * (0.55 + 0.45 * show) * (1 + s.hover * 0.12 + (lit > 0 ? 0.2 : 0));
        const flash = Math.max(0, 1 - (now - Math.max(s.taken, s.formed)) / 0.6);
        badges.badge(s.x, s.y, s.z, wonder && show < 1 ? s.height * big * px + 14 : 0, size * (1 + flash * 0.35), wonder ? Shape.Golden : Shape.Round, s.icon, s.color, show, s.level, show * smooth(13, 17, size), progress.value, progress.kind, dim * reveal);
      } else {
        const foot = env.pixelsAt(s.x, s.y, s.z + s.radius * big);
        if (s.level > 1) badges.badge(s.x, s.y, s.z + s.radius * big * 0.86, -0.12 * s.radius * foot, 14, Shape.Round, s.icon, s.color, 0, s.level, 1, -1, 0, dim * reveal);
        if (progress.value >= 0) badges.badge(s.x, s.y + s.height * big, s.z, 13, 14, Shape.Round, s.icon, s.color, 0, 0, 0, progress.value, progress.kind, reveal);
      }
      if (wonder && !s.building) {
        if (px > 3 && Math.random() < env.dt * 1.1) fx.glint(s.x, s.y + s.height * big * rand(0.2, 0.9), s.z, 1, s.radius * 0.6);
        const plate = smooth(1.6, 2.4, px) * (1 - smooth(40, 60, px)) * reveal;
        labels.text(s.wonder!, s.x, s.y + s.height * big, s.z, 15, lerp(14, 21, mid), 1, 0.86, 0.55, plate * dim, Font.Title);
      }
    }
    if (gone) this.sort();
  }

  /** Dust and sparks where the walls are growing. */
  private work(s: Site, size: number, cut: number): void {
    const { env, fx } = this.kit;
    if (!env.lively || Math.random() > env.dt * 2.2) return;
    const a = rand(0, 6.28);
    const r = s.radius * size * rand(0.3, 0.75);
    const [x, y, z] = [s.x + Math.cos(a) * r, s.y + Math.min(cut, s.height) * size, s.z + Math.sin(a) * r];
    if (s.age >= 2 && Math.random() < 0.45)
      for (let i = 0; i < 5; i++) fx.sparks.spark(Spark.Streak, x, y, z, rand(-1.2, 1.2), rand(0.6, 2), rand(-1.2, 1.2), rand(0.3, 0.6), 0.035, 1.9, 1.3, 0.5, 6, 0.5, 1);
    else fx.puffs.puff(x, y, z, rand(-0.3, 0.3), rand(0.1, 0.5), rand(-0.3, 0.3), rand(0.7, 1.2), 0.06, rand(0.18, 0.3), 0, DUST, 1.4);
  }

  private chimneys(s: Site, size: number): void {
    const { env, fx } = this.kit;
    const { smoke } = shapeOf(s.geometry);
    s.nextSmoke = env.time + (smoke.length === 0 ? 5 : rand(0.28, 0.5));
    if (smoke.length === 0 || s.age < 1) return;
    const [lx, ly, lz] = smoke[Math.floor(Math.random() * smoke.length)];
    const c = Math.cos(s.yaw);
    const n = Math.sin(s.yaw);
    const tone = s.age <= 2 ? (Math.random() < 0.6 ? SOOT : SMOKE) : s.age === 3 ? SMOKE : STEAM;
    fx.puffs.puff(s.x + (lx * c + lz * n) * size, s.y + ly * size, s.z + (-lx * n + lz * c) * size, 0.12, rand(0.9, 1.3), 0.05, rand(2.4, 3.6), 0.1 * size, rand(0.34, 0.55) * size, 0, tone, 0.35);
  }

  /** Where rival forts would catch a spy, while one is being sent. */
  private watches(): void {
    const { epoch } = this;
    if (epoch === null || !epoch.aimingSpy) return;
    const { env, fx } = this.kit;
    const { game } = env.context;
    const me = game.playerBySmallID(env.context.localPlayer() ?? 0);
    if (!me.isPlayer()) return;
    for (const s of this.sorted) {
      if (s.type !== UnitType.DefensePost || s.fell !== Infinity || s.building || epoch.forts.has(s.id)) continue;
      const owner = game.playerBySmallID(s.owner);
      if (!owner.isPlayer() || owner === me || (me as PlayerView).isFriendly(owner as PlayerView)) continue;
      if (!env.visible(s.x, s.y, s.z, SPY_CAUGHT) || env.seenAt(s.x, s.z) < 0.1) continue;
      fx.rings.ring(s.x, s.z, SPY_CAUGHT, 0.3, 1, 0.22, 0.12, 0.85, 3, 0.8, 2);
    }
  }

  /** Reach of fortifications and siege workshops, while asked for. */
  ranges(): void {
    this.watches();
    if (this.highlight === null) return;
    const { env, fx } = this.kit;
    const forts = this.highlight.has(UnitType.DefensePost);
    if (!forts) return;
    const { game, config } = env.context;
    const me = env.context.localPlayer();
    for (const s of this.sorted) {
      if (s.fell !== Infinity || s.building) continue;
      if (s.type !== UnitType.DefensePost) continue;
      const owner = game.playerBySmallID(s.owner);
      if (!owner.isPlayer()) continue;
      const r = fortRange(config.defensePostRange(), owner);
      if (!env.visible(s.x, s.y, s.z, r) || env.seenAt(s.x, s.z) < 0.1) continue;
      const mine = s.owner === me;
      fx.rings.ring(s.x, s.z, r, 0.3, mine ? 0.45 : 1, mine ? 0.95 : 0.22, mine ? 0.42 : 0.12, 0.85, 0, 1.5, 2);
    }
  }
}
