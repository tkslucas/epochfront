import {
  LANDMARKS,
  type LandmarkId,
} from "@openfront/engine-api/epoch/Landmarks";
import {
  type ResourceDef,
  type ResourceGround,
  type ResourceId,
  type ResourceKind,
  RESOURCES,
} from "@openfront/engine-api/epoch/Resources";
import type { FeatureKind } from "@openfront/engine-api/epoch/State";
import type { GameMap, TileRef } from "@openfront/engine-api/game/GameMap";
import { PseudoRandom } from "../PseudoRandom";
import { VillageNames } from "./Names";
import { subSeed } from "./Noise";
import {
  clearOf,
  distance2,
  findSites,
  INLAND,
  nearest2,
  type Place,
  type Site,
} from "./Sites";

export interface PlacedFeature {
  kind: FeatureKind;
  /** Resource or landmark; empty for a village. */
  what: ResourceId | LandmarkId | "";
  name: string;
  tile: TileRef;
}

/** Tiles kept free around starts, and between any two features. */
const FROM_START = 15;
const APART = 14;
/** How near a start its own village and resource are, at most and at best. */
const HOME = 56;
const NEARBY = 32;
/** Tiles a landmark keeps from a start where the map allows it. */
const CONTESTED = 45;

const TILES_PER_VILLAGE = 9000;
const TILES_PER_RESOURCE = 6500;
const TILES_PER_LANDMARK = 170_000;
/** Shares of the deposits. The rest is food and stone. */
const STRATEGIC = 0.36;
const LUXURY = 0.3;
/** Deposits of each strategic resource, at least. */
const STRATEGIC_EACH = 3;
/** Deposits of a luxury that lie together. */
const HOARD = 3.2;

const USE = { choices: 1, sites: 2, names: 3 };

const clampInt = (v: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, Math.round(v)));

type Fits = (s: Site) => boolean;

/**
 * Villages, resources and natural wonders for any map, the same ones for the
 * same seed and starts.
 */
export function placeFeatures(
  map: GameMap,
  seed: number,
  starts: readonly TileRef[],
): PlacedFeature[] {
  return new Board(map, seed, starts).fill();
}

class Board {
  private readonly placed: PlacedFeature[] = [];
  private readonly rng: PseudoRandom;
  private readonly names: VillageNames;
  private readonly land: number;
  private readonly starts: Place[];
  private readonly sites: Site[];
  /** Taken places by square of APART tiles. */
  private readonly squares = new Map<number, Place[]>();
  private readonly columns: number;

  constructor(
    private readonly map: GameMap,
    seed: number,
    starts: readonly TileRef[],
  ) {
    this.rng = new PseudoRandom(subSeed(seed, USE.choices));
    this.names = new VillageNames(new PseudoRandom(subSeed(seed, USE.names)));
    this.land = map.numLandTiles();
    this.columns = Math.ceil(map.width() / APART) + 2;
    this.starts = starts.map((t) => ({ x: map.x(t), y: map.y(t) }));
    this.sites = findSites(map, subSeed(seed, USE.sites)).filter((s) =>
      clearOf(s, this.starts, FROM_START * FROM_START),
    );
  }

  fill(): PlacedFeature[] {
    this.placeLandmarks();
    this.placeVillages();
    this.placeResources();
    return this.placed;
  }

  private free(s: Site): boolean {
    const cx = Math.floor(s.x / APART) + 1;
    const cy = Math.floor(s.y / APART) + 1;
    for (let v = cy - 1; v <= cy + 1; v++) {
      for (let u = cx - 1; u <= cx + 1; u++) {
        const near = this.squares.get(v * this.columns + u);
        if (near !== undefined && !clearOf(s, near, APART * APART)) {
          return false;
        }
      }
    }
    return true;
  }

  private put(
    s: Site,
    kind: FeatureKind,
    what: PlacedFeature["what"],
    name: string,
  ): void {
    this.placed.push({ kind, what, name, tile: s.tile });
    const cx = Math.floor(s.x / APART) + 1;
    const cy = Math.floor(s.y / APART) + 1;
    const square = this.squares.get(cy * this.columns + cx);
    if (square === undefined) this.squares.set(cy * this.columns + cx, [s]);
    else square.push(s);
  }

  /** The best free site in reach of a start, rather not in reach of others. */
  private closeTo(start: Place, fits: Fits): Site | null {
    const others = this.starts.filter((o) => o !== start);
    let best: Site | null = null;
    let least = Infinity;
    for (const s of this.sites) {
      const d2 = distance2(s, start);
      if (d2 > HOME * HOME || !fits(s)) continue;
      let off = Math.abs(Math.sqrt(d2) - NEARBY);
      if (nearest2(s, others) < 1.7 * d2) off += HOME;
      if (off >= least || !this.free(s)) continue;
      least = off;
      best = s;
    }
    return best;
  }

  /**
   * Adds sites until there are `count` of the `same`, as evenly as it goes:
   * first far apart, then ever closer until there are enough.
   */
  private spread(
    count: number,
    same: readonly Place[],
    fits: Fits,
    add: (s: Site) => void,
  ): void {
    let apart = 0.95 * Math.sqrt(this.land / count);
    for (; same.length < count && apart >= 0.8 * APART; apart *= 0.82) {
      for (const s of this.sites) {
        if (same.length >= count) return;
        if (!fits(s) || !clearOf(s, same, apart * apart)) continue;
        if (this.free(s)) add(s);
      }
    }
  }

  /** Far from starts and from each other, on land worth marching to. */
  private placeLandmarks(): void {
    const { rng, starts } = this;
    const count = clampInt(2 + this.land / TILES_PER_LANDMARK, 3, 8);
    const taken: Place[] = [];
    for (const def of rng.shuffleArray([...LANDMARKS])) {
      if (taken.length >= count) break;
      const ground: readonly ResourceGround[] = def.ground;
      let best: Site | null = null;
      let most = 0;
      let looked = 0;
      for (const s of this.sites) {
        if (!ground.includes(s.ground)) continue;
        // A few hundred places are plenty to choose from.
        if (looked++ > 400) break;
        const start2 = nearest2(s, starts);
        const clear = start2 >= CONTESTED * CONTESTED ? 1 : 0.1;
        const space = Math.min(1, 1.6 * this.landAround(s));
        const v = clear * space * Math.min(nearest2(s, taken), 4 * start2, 1e9);
        if (v <= most || !this.free(s)) continue;
        most = v;
        best = s;
      }
      if (best === null) continue;
      this.put(best, "landmark", def.id, rng.randElement([...def.names]));
      taken.push(best);
    }
  }

  /** Share of land around a place, out to 45 tiles. */
  private landAround(p: Place): number {
    const { map } = this;
    let land = 0;
    let all = 0;
    for (let y = p.y - 45; y <= p.y + 45; y += 15) {
      for (let x = p.x - 45; x <= p.x + 45; x += 15) {
        all++;
        if (map.isValidCoord(x, y) && map.isLand(map.ref(x, y))) land++;
      }
    }
    return land / all;
  }

  private placeVillages(): void {
    const { names, starts } = this;
    const villages: Place[] = [];
    const add = (s: Site) => {
      const where =
        s.ground === "hills" ? "hills" : this.byTheSea(s) ? "shore" : "plains";
      this.put(s, "village", "", names.next(where));
      villages.push(s);
    };
    const fits: Fits = (s) => s.ground === "plains" || s.ground === "hills";
    for (const start of starts) {
      const s = this.closeTo(start, fits);
      if (s !== null) add(s);
    }
    const count = clampInt(this.land / TILES_PER_VILLAGE, 10, 90);
    this.spread(count, villages, fits, add);
  }

  private byTheSea({ x, y }: Place): boolean {
    const { map } = this;
    for (let d = INLAND; d <= 16; d += 5) {
      for (const [u, v] of [
        [x + d, y],
        [x - d, y],
        [x, y + d],
        [x, y - d],
      ]) {
        if (map.isValidCoord(u, v) && map.isOcean(map.ref(u, v))) return true;
      }
    }
    return false;
  }

  private placeResources(): void {
    const { rng, land, starts, sites } = this;
    const grounds = new Set(sites.map((s) => s.ground));
    const ofKind = (kind: ResourceKind) =>
      (RESOURCES as readonly ResourceDef[]).filter(
        (d) => d.kind === kind && d.ground.some((g) => grounds.has(g)),
      );
    const on = (def: ResourceDef): Fits => {
      return (s) => def.ground.includes(s.ground);
    };
    const total = clampInt(land / TILES_PER_RESOURCE, 18, 130);
    let left = total;
    const deposits = new Map<ResourceDef, Place[]>();
    const add = (def: ResourceDef) => (s: Site) => {
      this.put(s, "resource", def.id as ResourceId, def.name);
      const mine = deposits.get(def);
      if (mine === undefined) deposits.set(def, [s]);
      else mine.push(s);
      left--;
    };
    const of = (def: ResourceDef): Place[] => {
      if (!deposits.has(def)) deposits.set(def, []);
      return deposits.get(def)!;
    };

    const bonus = rng.shuffleArray(ofKind("bonus"));
    const luxuries = ofKind("luxury");
    const luxuryCount = Math.round(LUXURY * total);
    const regions = this.regions(luxuries, luxuryCount);
    const regionOf = (p: Place): Region | null => {
      let best: Region | null = null;
      let least = Infinity;
      for (const r of regions) {
        const d2 = distance2(p, r);
        if (d2 >= least) continue;
        least = d2;
        best = r;
      }
      return best;
    };

    // One in reach of each start, of a kind that shows from the beginning:
    // food and stone, or for every other start the luxury of its region.
    starts.forEach((start, i) => {
      const own = regionOf(start)?.luxury;
      const food = bonus.map((_, k) => bonus[(i + k) % bonus.length]);
      const choices =
        own === undefined
          ? food
          : i % 2 === 0
            ? [own, ...food]
            : [...food, own];
      for (const def of choices) {
        const s = this.closeTo(start, on(def));
        if (s === null) continue;
        add(def)(s);
        return;
      }
    });

    // Strategic resources lie far from their like, so some land lacks each.
    const strategic = rng.shuffleArray(ofKind("strategic"));
    const each = Math.max(
      STRATEGIC_EACH,
      Math.round((STRATEGIC * total) / Math.max(1, strategic.length)),
    );
    for (const def of strategic) this.spread(each, of(def), on(def), add(def));

    // Each luxury lies in the middle of its regions.
    let more = luxuryCount;
    for (const def of luxuries) more -= of(def).length;
    const share = Math.ceil(more / Math.max(1, regions.length));
    for (const reach of [0.35, 0.55, 0.75]) {
      for (const r of rng.shuffleArray(regions)) {
        const fits = on(r.luxury);
        for (const s of sites) {
          if (more <= 0 || r.deposits >= share) break;
          if (distance2(s, r) > reach * reach * r.size * r.size) continue;
          if (!fits(s) || regionOf(s) !== r || !this.free(s)) continue;
          add(r.luxury)(s);
          r.deposits++;
          more--;
        }
      }
    }

    bonus.forEach((def, k) => {
      const count = of(def).length + Math.ceil(left / (bonus.length - k));
      this.spread(count, of(def), on(def), add(def));
    });
  }

  /** Where each luxury is found: around the starts, then wherever is left. */
  private regions(luxuries: readonly ResourceDef[], count: number): Region[] {
    const { rng, sites, starts, land } = this;
    const regions: Region[] = [];
    const size = Math.sqrt((HOARD * land) / Math.max(6, count));
    const found = ({ x, y }: Place) => {
      const here = new Set<ResourceGround>();
      for (const s of sites) {
        if (distance2(s, { x, y }) < 0.36 * size * size) here.add(s.ground);
      }
      // Of the luxuries this ground has, the one furthest from its like.
      let luxury: ResourceDef | null = null;
      let most = 0;
      for (const def of rng.shuffleArray([...luxuries])) {
        if (!def.ground.some((g) => here.has(g))) continue;
        const like = regions.filter((r) => r.luxury === def);
        const far = Math.min(4 * size * size, nearest2({ x, y }, like));
        const v = far / (1 + 0.35 * like.length);
        if (v <= most) continue;
        most = v;
        luxury = def;
      }
      if (luxury !== null) regions.push({ x, y, size, luxury, deposits: 0 });
    };
    for (const s of starts) {
      if (clearOf(s, regions, 0.3 * size * size)) found(s);
    }
    for (const s of sites) {
      if (clearOf(s, regions, size * size)) found(s);
    }
    return regions;
  }
}

/** Land whose people trade in one luxury. */
interface Region extends Place {
  size: number;
  luxury: ResourceDef;
  deposits: number;
}
