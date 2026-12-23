import {
  LANDMARKS,
  LandmarkId,
} from "@openfront/engine-api/epoch/Landmarks";
import {
  ResourceDef,
  ResourceGround,
  ResourceId,
  RESOURCES,
} from "@openfront/engine-api/epoch/Resources";
import type { FeatureKind } from "@openfront/engine-api/epoch/State";
import { GameMap, TileRef } from "@openfront/engine-api/game/GameMap";
import {
  IMPASSABLE_MAGNITUDE,
  LAND_BIT,
  MAGNITUDE_MASK,
  OCEAN_BIT,
  SHORELINE_BIT,
} from "../mapgen/TerrainBytes";
import { PseudoRandom } from "../PseudoRandom";
import { VillageNames } from "./Names";
import { hash2, subSeed } from "./Noise";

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
/** How near a start its own village and resource lie, in tiles. */
const HOME = 56;
/** Tiles a landmark keeps from a start where the map allows it. */
const CONTESTED = 45;
/** Inland features have land this far around them. */
const INLAND = 6;
/** One place is looked at in each square of so many tiles, or on large maps
 * in each of so many squares. */
const STRIDE = 7;
const SQUARES = 45_000;

const TILES_PER_VILLAGE = 9000;
const TILES_PER_RESOURCE = 6500;
/** Deposits of each strategic resource, at least. */
const STRATEGIC_EACH = 3;

const clampInt = (v: number, lo: number, hi: number): number =>
  Math.max(lo, Math.min(hi, Math.round(v)));

interface Site {
  tile: TileRef;
  x: number;
  y: number;
  ground: ResourceGround;
}

/** Everything a map has room for: places of each ground, in random order. */
function findSites(map: GameMap, seed: number): Site[] {
  const w = map.width();
  const h = map.height();
  const terrain = new Uint8Array(w * h);
  for (let i = 0; i < terrain.length; i++) terrain[i] = map.terrainByte(i);
  const passable = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= w || y >= h) return false;
    const b = terrain[y * w + x];
    return (
      (b & LAND_BIT) !== 0 && (b & MAGNITUDE_MASK) !== IMPASSABLE_MAGNITUDE
    );
  };
  const bySea = (x: number, y: number) =>
    (x > 0 && (terrain[y * w + x - 1] & OCEAN_BIT) !== 0) ||
    (x < w - 1 && (terrain[y * w + x + 1] & OCEAN_BIT) !== 0) ||
    (y > 0 && (terrain[y * w + x - w] & OCEAN_BIT) !== 0) ||
    (y < h - 1 && (terrain[y * w + x + w] & OCEAN_BIT) !== 0);
  const slant = Math.floor(INLAND * 0.7);
  const inland = (x: number, y: number) =>
    passable(x - INLAND, y) &&
    passable(x + INLAND, y) &&
    passable(x, y - INLAND) &&
    passable(x, y + INLAND) &&
    passable(x - slant, y - slant) &&
    passable(x + slant, y - slant) &&
    passable(x - slant, y + slant) &&
    passable(x + slant, y + slant);
  const sites: Site[] = [];
  const add = (x: number, y: number, ground: ResourceGround) =>
    sites.push({ tile: y * w + x, x, y, ground });
  const side = Math.max(STRIDE, Math.ceil(Math.sqrt((w * h) / SQUARES)));
  for (let cy = 0; cy * side < h; cy++) {
    for (let cx = 0; cx * side < w; cx++) {
      const r = hash2(seed, cx, cy);
      const x = cx * side + (r % side);
      const y = cy * side + ((r >>> 8) % side);
      if (passable(x, y) && inland(x, y)) {
        const m = terrain[y * w + x] & MAGNITUDE_MASK;
        add(x, y, m < 10 ? "plains" : m < 20 ? "hills" : "mountain");
      }
      // The first tile of sea shore in the square's row and column.
      if (((r >>> 16) & 1) === 0) continue;
      for (let k = 0; k < 2 * side; k++) {
        const sx = k < side ? cx * side + k : x;
        const sy = k < side ? y : cy * side + k - side;
        if (!passable(sx, sy)) continue;
        if ((terrain[sy * w + sx] & SHORELINE_BIT) === 0) continue;
        if (!bySea(sx, sy)) continue;
        add(sx, sy, "shore");
        break;
      }
    }
  }
  return new PseudoRandom(subSeed(seed, 1)).shuffleArray(sites);
}

/** Keeps features apart from each other and from starts. */
class Board {
  readonly placed: PlacedFeature[] = [];
  readonly sites: Site[];
  readonly starts: { x: number; y: number }[];
  /** Taken places by square of APART tiles. */
  private readonly squares = new Map<number, { x: number; y: number }[]>();
  private readonly columns: number;

  constructor(map: GameMap, seed: number, starts: readonly TileRef[]) {
    this.columns = Math.ceil(map.width() / APART) + 2;
    this.starts = starts.map((t) => ({ x: map.x(t), y: map.y(t) }));
    this.sites = findSites(map, seed).filter((s) =>
      this.starts.every((o) => far(s, o, FROM_START)),
    );
  }

  free(s: Site): boolean {
    const cx = Math.floor(s.x / APART) + 1;
    const cy = Math.floor(s.y / APART) + 1;
    for (let v = cy - 1; v <= cy + 1; v++) {
      for (let u = cx - 1; u <= cx + 1; u++) {
        const near = this.squares.get(v * this.columns + u);
        if (near?.some((o) => !far(s, o, APART))) return false;
      }
    }
    return true;
  }

  put(s: Site, kind: FeatureKind, what: PlacedFeature["what"], name: string) {
    this.placed.push({ kind, what, name, tile: s.tile });
    const key =
      (Math.floor(s.y / APART) + 1) * this.columns + Math.floor(s.x / APART) + 1;
    const square = this.squares.get(key);
    if (square === undefined) this.squares.set(key, [s]);
    else square.push(s);
  }
}

type Place = { x: number; y: number };

const distance2 = (a: Place, b: Place): number =>
  (a.x - b.x) * (a.x - b.x) + (a.y - b.y) * (a.y - b.y);

/** At least `d` tiles apart. */
const far = (a: Place, b: Place, d: number): boolean =>
  distance2(a, b) >= d * d;

const clearOf = (s: Place, others: readonly Place[], d2: number): boolean => {
  for (let k = 0; k < others.length; k++) {
    if (distance2(s, others[k]) < d2) return false;
  }
  return true;
};

const nearest2 = (s: Place, others: readonly Place[]): number => {
  let least = Infinity;
  for (const o of others) least = Math.min(least, distance2(s, o));
  return least;
};

/** Luxuries by region: the sites nearest a region's center share one. */
interface Region extends Place {
  luxury: ResourceDef;
}

/**
 * Villages, resources and natural wonders for any map, the same ones for the
 * same seed and starts. Landmarks lie away from every start, each start has a
 * village and a resource of its own close by, and the rest is spread evenly.
 */
export function placeFeatures(
  map: GameMap,
  seed: number,
  starts: readonly TileRef[],
): PlacedFeature[] {
  const rng = new PseudoRandom(subSeed(seed, 2));
  const board = new Board(map, subSeed(seed, 3), starts);
  const land = map.numLandTiles();
  placeLandmarks(map, board, rng, clampInt(2 + land / 170_000, 3, 8));

  const names = new VillageNames(new PseudoRandom(subSeed(seed, 4)));
  const villages: Place[] = [];
  const addVillage = (s: Site) => {
    const ground = s.ground === "mountain" ? "hills" : s.ground;
    const byShore = ground === "plains" && nearShore(map, s);
    board.put(s, "village", "", names.next(byShore ? "shore" : ground));
    villages.push(s);
  };
  const settled = (s: Site) => s.ground === "plains" || s.ground === "hills";
  for (const start of board.starts) {
    const s = closeTo(board, start, settled);
    if (s !== null) addVillage(s);
  }
  const wanted = clampInt(land / TILES_PER_VILLAGE, 10, 90);
  spread(board, wanted, villages, land / wanted, settled, addVillage);

  placeResources(board, rng, land);
  return board.placed;
}

function nearShore(map: GameMap, s: Place): boolean {
  for (let d = INLAND; d <= 16; d += 5) {
    for (const [dx, dy] of [
      [d, 0],
      [-d, 0],
      [0, d],
      [0, -d],
    ]) {
      const x = s.x + dx;
      const y = s.y + dy;
      if (map.isValidCoord(x, y) && map.isOcean(map.ref(x, y))) return true;
    }
  }
  return false;
}

/** The best free site within reach of a start and nearer it than to others. */
function closeTo(
  board: Board,
  start: Place,
  fits: (s: Site) => boolean,
): Site | null {
  const others = board.starts.filter((o) => o !== start);
  let best: Site | null = null;
  let least = Infinity;
  for (const s of board.sites) {
    const d2 = distance2(s, start);
    if (d2 > HOME * HOME || !fits(s) || !board.free(s)) continue;
    // About 32 tiles off is far enough to be worth a march; a neighbor who
    // could as well claim it makes it worse.
    let v = Math.abs(Math.sqrt(d2) - 32);
    if (nearest2(s, others) < d2 * 1.7) v += 40;
    if (v < least) {
      least = v;
      best = s;
    }
  }
  return best;
}

/**
 * Fills up to `count` places as evenly as they go: first far apart, then ever
 * closer until there are enough. `room` is the land each one has to itself.
 */
function spread(
  board: Board,
  count: number,
  same: Place[],
  room: number,
  fits: (s: Site) => boolean,
  add: (s: Site) => void,
): void {
  for (
    let apart = 0.95 * Math.sqrt(room);
    same.length < count && apart >= APART * 0.8;
    apart *= 0.82
  ) {
    for (const s of board.sites) {
      if (same.length >= count) return;
      if (!fits(s) || !clearOf(s, same, apart * apart)) continue;
      if (board.free(s)) add(s);
    }
  }
}

/** Share of land around a place, out to 45 tiles. */
function landAround(map: GameMap, s: Place): number {
  let land = 0;
  let all = 0;
  for (let dy = -45; dy <= 45; dy += 15) {
    for (let dx = -45; dx <= 45; dx += 15) {
      const x = s.x + dx;
      const y = s.y + dy;
      all++;
      if (map.isValidCoord(x, y) && map.isLand(map.ref(x, y))) land++;
    }
  }
  return land / all;
}

/** Far from starts and from each other, on land worth marching to. */
function placeLandmarks(
  map: GameMap,
  board: Board,
  rng: PseudoRandom,
  count: number,
): void {
  const taken: Place[] = [];
  for (const def of rng.shuffleArray([...LANDMARKS])) {
    if (taken.length >= count) break;
    const ground: readonly ResourceGround[] = def.ground;
    let best: Site | null = null;
    let most = 0;
    let looked = 0;
    for (const s of board.sites) {
      if (!ground.includes(s.ground)) continue;
      // A few hundred places are plenty to choose from.
      if (looked++ > 400) break;
      const start2 = nearest2(s, board.starts);
      const clear = start2 >= CONTESTED * CONTESTED ? 1 : 0.1;
      const space = Math.min(1, 1.6 * landAround(map, s));
      const v = clear * space * Math.min(nearest2(s, taken), 4 * start2, 1e9);
      if (v > most && board.free(s)) {
        most = v;
        best = s;
      }
    }
    if (best === null) continue;
    board.put(best, "landmark", def.id, rng.randElement([...def.names]));
    taken.push(best);
  }
}

function placeResources(board: Board, rng: PseudoRandom, land: number): void {
  const defs: readonly ResourceDef[] = RESOURCES;
  const available = new Set(board.sites.map((s) => s.ground));
  const on = (def: ResourceDef) => (s: Site) => def.ground.includes(s.ground);
  const kinds = (kind: ResourceDef["kind"]) =>
    defs.filter(
      (d) => d.kind === kind && d.ground.some((g) => available.has(g)),
    );
  const bonus = kinds("bonus");
  const luxuries = kinds("luxury");
  const strategic = kinds("strategic");

  const total = clampInt(land / TILES_PER_RESOURCE, 18, 130);
  const each = Math.max(STRATEGIC_EACH, Math.round((0.36 * total) / 6));
  const all: Place[] = [];
  const by = new Map<string, Place[]>(defs.map((d) => [d.id, []]));
  const add = (def: ResourceDef, s: Site) => {
    board.put(s, "resource", def.id as ResourceId, def.name);
    by.get(def.id)!.push(s);
    all.push(s);
  };

  // Regions around the starts first, so that neighbors find different
  // luxuries, then wherever land is left without one.
  const regions: Region[] = [];
  const used = new Map<string, number>(luxuries.map((d) => [d.id, 0]));
  const span = Math.sqrt((3.2 * land) / Math.max(6, 0.3 * total));
  const found = (at: Place) => {
    // The luxury furthest from here, among those this ground has.
    let best: ResourceDef | null = null;
    let most = -1;
    const grounds = new Set<ResourceGround>();
    for (const s of board.sites) {
      if (distance2(s, at) < span * span * 0.36) grounds.add(s.ground);
    }
    for (const def of rng.shuffleArray([...luxuries])) {
      if (!def.ground.some((g) => grounds.has(g))) continue;
      let least = 4 * span * span;
      for (const r of regions) {
        if (r.luxury === def) least = Math.min(least, distance2(r, at));
      }
      const v = least / (1 + 0.35 * used.get(def.id)!);
      if (v > most) {
        most = v;
        best = def;
      }
    }
    if (best === null) return;
    used.set(best.id, used.get(best.id)! + 1);
    regions.push({ x: at.x, y: at.y, luxury: best });
  };
  board.starts.forEach((s) => {
    if (nearest2(s, regions) > 0.3 * span * span) found(s);
  });
  for (const s of board.sites) {
    if (clearOf(s, regions, span * span)) found(s);
  }
  const regionOf = (s: Place): Region | null => {
    let best: Region | null = null;
    let least = Infinity;
    for (const r of regions) {
      const d = distance2(s, r);
      if (d < least) {
        least = d;
        best = r;
      }
    }
    return best;
  };

  // One in reach of each start, of a kind that is on the map from the first
  // minute: its region's luxury, or food and stone.
  const luxuryCount = Math.max(6, Math.round(0.3 * total));
  board.starts.forEach((start, i) => {
    const own = regionOf(start)?.luxury;
    const choices =
      own !== undefined && i % 2 === 0 ? [own, ...bonus] : [...bonus];
    if (i % 2 === 1 && own !== undefined) choices.push(own);
    const pick =
      i % 2 === 0
        ? choices
        : [...rng.shuffleArray(choices.slice(0, bonus.length)), ...choices];
    for (const def of pick) {
      const s = closeTo(board, start, on(def));
      if (s === null) continue;
      add(def, s);
      return;
    }
  });

  // Strategic resources lie far from their like: some land will lack each.
  for (const def of rng.shuffleArray([...strategic])) {
    spread(board, each, by.get(def.id)!, land / each, on(def), (s) =>
      add(def, s),
    );
  }
  const luxuriesPlaced = () => {
    let n = 0;
    for (const d of luxuries) n += by.get(d.id)!.length;
    return n;
  };
  // Deposits of one luxury huddle in the middle of its region.
  const perRegion = Math.ceil(
    (luxuryCount - luxuriesPlaced()) / Math.max(1, regions.length),
  );
  for (let ring = 0.35; ring <= 0.75; ring += 0.2) {
    for (const r of rng.shuffleArray(regions)) {
      let more = perRegion;
      for (const s of board.sites) {
        if (more <= 0 || luxuriesPlaced() >= luxuryCount) break;
        const reach = ring * span;
        if (distance2(s, r) > reach * reach || !on(r.luxury)(s)) continue;
        if (regionOf(s) !== r || !board.free(s)) continue;
        add(r.luxury, s);
        more--;
      }
    }
  }
  // The rest is food and stone, evenly.
  const rest = rng.shuffleArray([...bonus]);
  rest.forEach((def, k) => {
    const mine = by.get(def.id)!;
    const share = Math.ceil((total - all.length) / (rest.length - k));
    if (share <= 0) return;
    const count = mine.length + share;
    spread(board, count, mine, land / count, on(def), (s) => add(def, s));
  });
}
