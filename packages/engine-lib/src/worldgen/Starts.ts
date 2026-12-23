import { LAND_BIT, MAGNITUDE_MASK } from "../mapgen/TerrainBytes";
import { clamp, smoothstep } from "./Grids";
import { CELL, Race, STEPS, survey, type Territory } from "./Territory";

/** Times starts move to the middle of their land. */
const ROUNDS = 12;
/** Moves tried so that no start has less than this share of the average. */
const TRADES = 6;
const ENOUGH = 0.65;
/**
 * What is tried in turn to fit all starts in: distance between them, and the
 * smallest landmass for one, both against a fair share of the land.
 */
const ROOM = [
  [0.62, 0.4],
  [0.54, 0.4],
  [0.46, 0.35],
  [0.36, 0.25],
  [0.2, 0.1],
];

/** Shares of plains around a start that a landmass offers, best first. */
const OPEN = [0.8, 0.6, 0.4];

/** Starts while they are being found, as cells. */
interface Search {
  t: Territory;
  starts: number[];
  /** How good each cell is to start on, 0 where nobody should. */
  fit: Float32Array;
  /** The same, with rougher ground let in. */
  rolling: Float32Array;
  /** Cells between any two starts. */
  apart: number;
}

/**
 * `spots` open plains with land to grow into, most near a coast. Best and
 * fairest first, so that any first few are spread over the map too.
 */
export function findStarts(
  terrain: Uint8Array,
  W: number,
  H: number,
  spots: number,
): [number, number][] {
  if (spots <= 0) return [];
  const search = settle(survey(terrain, W, H), spots);
  const race = new Race(search.t);
  const wait = new Int32Array(search.starts.length);
  for (let round = 0; round < ROUNDS; round++) {
    race.run(search.starts, wait);
    recenter(search, search.starts, search.fit, race);
    balance(search, race, wait);
  }
  trade(search, race);
  return rank(search, race).map((s) =>
    plainTile(terrain, W, H, search.starts[s], search.t.w),
  );
}

/** Open country a little off the shore, but not far from it, fits best. */
function fitness(t: Territory, plains: number): Float32Array {
  const { open, shore, mass, steps } = t;
  const fit = new Float32Array(open.length);
  for (let c = 0; c < fit.length; c++) {
    if (mass[c] < 0 || open[c] < plains) continue;
    if (plains > 0 && steps[c] !== STEPS[0]) continue;
    const reach = 1 - smoothstep(7, 15, shore[c]);
    const wet = shore[c] < 2 ? 0.1 : 1;
    const v = wet * open[c] * open[c] * (0.25 + 0.75 * reach);
    fit[c] = Math.max(0.01, v);
  }
  return fit;
}

/** The first places, as far apart as the map has good ground for. */
function settle(t: Territory, spots: number): Search {
  let land = 0;
  for (const m of t.massWorth) land += m;
  const share = land / spots;
  const grounds = OPEN.map((plains) => fitness(t, plains));
  for (const [near, islet] of ROOM) {
    const apart = near * Math.sqrt(share);
    const { starts, tier } = place(t, grounds, spots, apart, islet * share);
    if (starts.length < spots) continue;
    const fit = offered(t, grounds, tier, 0);
    return { t, starts, fit, rolling: offered(t, grounds, tier, 1), apart };
  }
  const any = fitness(t, 0);
  const { starts } = place(t, [any], spots, 1, 0);
  return { t, starts, fit: any, rolling: any, apart: 1 };
}

/** Each landmass's ground of the tier its starts needed, or of `least`. */
function offered(
  { mass }: Territory,
  grounds: readonly Float32Array[],
  tier: readonly number[],
  least: number,
): Float32Array {
  const fit = new Float32Array(mass.length);
  for (let c = 0; c < fit.length; c++) {
    if (mass[c] < 0) continue;
    fit[c] = grounds[clamp(tier[mass[c]], least, grounds.length - 1)][c];
  }
  return fit;
}

/**
 * Up to `spots` cells. Landmasses take turns, whichever has most land for one
 * more, and make do with rougher ground before they pass.
 */
function place(
  t: Territory,
  grounds: readonly Float32Array[],
  spots: number,
  apart: number,
  islet: number,
): { starts: number[]; tier: number[] } {
  const { w, h, mass, massWorth } = t;
  const n = w * h;
  const starts: number[] = [];
  const given = massWorth.map(() => 0);
  // The ground each landmass offers. It passes when there is no worse.
  const tier = massWorth.map((m) => (m > islet ? 0 : grounds.length));
  // Squared distance to the nearest start.
  const near = new Float32Array(n).fill(1e9);
  while (starts.length < spots) {
    let on = -1;
    let share = 0;
    for (let b = 0; b < given.length; b++) {
      const next = massWorth[b] / (given[b] + 1);
      if (tier[b] >= grounds.length || next <= share) continue;
      share = next;
      on = b;
    }
    if (on < 0) break;
    const fit = grounds[tier[on]];
    let best = -1;
    let most = 0;
    for (let c = 0; c < n; c++) {
      if (mass[c] !== on || fit[c] === 0 || near[c] < apart * apart) continue;
      const v = Math.min(near[c], 1e6) * (0.4 + 0.6 * fit[c]);
      if (v <= most) continue;
      most = v;
      best = c;
    }
    if (best < 0) {
      tier[on]++;
      continue;
    }
    given[on]++;
    starts.push(best);
    const x = best % w;
    const y = (best - x) / w;
    for (let v = 0, j = 0; v < h; v++) {
      for (let u = 0; u < w; u++, j++) {
        const d = (u - x) * (u - x) + (v - y) * (v - y);
        if (d < near[j]) near[j] = d;
      }
    }
  }
  return { starts, tier };
}

/** Squared distance from a cell to the nearest start but one. */
function nearest2(
  w: number,
  starts: readonly number[],
  except: number,
  cell: number,
): number {
  const x = cell % w;
  const y = (cell - x) / w;
  let near = Infinity;
  for (let s = 0; s < starts.length; s++) {
    if (s === except) continue;
    const dx = (starts[s] % w) - x;
    const dy = Math.floor(starts[s] / w) - y;
    near = Math.min(near, dx * dx + dy * dy);
  }
  return near;
}

/** Moves each start towards the middle of the land it reached first. */
function recenter(
  { t, apart }: Search,
  starts: number[],
  fit: Float32Array,
  { owner }: Race,
): void {
  const { w, h, worth } = t;
  const count = starts.length;
  const sx = new Float64Array(count);
  const sy = new Float64Array(count);
  const sum = new Float64Array(count);
  for (let c = 0; c < owner.length; c++) {
    const o = owner[c];
    if (o < 0) continue;
    const x = c % w;
    sx[o] += worth[c] * x;
    sy[o] += worth[c] * ((c - x) / w);
    sum[o] += worth[c];
  }
  for (let s = 0; s < count; s++) {
    if (sum[s] === 0) continue;
    const mx = sx[s] / sum[s];
    const my = sy[s] / sum[s];
    const size = Math.sqrt(sum[s]);
    const reach = Math.ceil(0.6 * size) + 2;
    const y1 = Math.min(h - 1, my + reach);
    const x1 = Math.min(w - 1, mx + reach);
    let lowest = Infinity;
    for (let y = Math.max(0, Math.floor(my) - reach); y <= y1; y++) {
      for (let x = Math.max(0, Math.floor(mx) - reach); x <= x1; x++) {
        const c = y * w + x;
        if (owner[c] !== s || fit[c] === 0) continue;
        const dx = x - mx;
        const dy = y - my;
        // Better ground is worth a detour.
        const off = Math.sqrt(dx * dx + dy * dy) + 0.5 * size * (1 - fit[c]);
        if (off >= lowest) continue;
        if (nearest2(w, starts, s, c) < apart * apart) continue;
        lowest = off;
        starts[s] = c;
      }
    }
  }
}

/** Holds back starts with more land than others on the same landmass. */
function balance({ t, starts }: Search, race: Race, wait: Int32Array): void {
  const { mass, massWorth } = t;
  const land = race.holdings(starts.length);
  const given = massWorth.map(() => 0);
  for (const c of starts) given[mass[c]]++;
  const soonest = massWorth.map(() => Infinity);
  for (let s = 0; s < starts.length; s++) {
    const b = mass[starts[s]];
    const fair = Math.sqrt(massWorth[b] / given[b]);
    wait[s] += Math.round(0.8 * (Math.sqrt(land[s]) - fair));
    soonest[b] = Math.min(soonest[b], wait[s]);
  }
  for (let s = 0; s < starts.length; s++) wait[s] -= soonest[mass[starts[s]]];
}

/**
 * While some start has too little land, moves it into the land of whoever has
 * most. A move that doesn't help is undone. Leaves the race as it ends.
 */
function trade(search: Search, race: Race): void {
  const { t, rolling, apart } = search;
  const count = search.starts.length;
  const together = new Int32Array(count);
  race.run(search.starts, together);
  for (let k = 0; k < TRADES; k++) {
    const { starts } = search;
    const land = race.holdings(count);
    let poor = 0;
    let rich = 0;
    let total = 0;
    for (let s = 0; s < count; s++) {
      if (land[s] < land[poor]) poor = s;
      if (land[s] > land[rich]) rich = s;
      total += land[s];
    }
    if (land[poor] * count >= ENOUGH * total) return;
    let best = -1;
    let most = 0;
    for (let c = 0; c < rolling.length; c++) {
      if (race.owner[c] !== rich || rolling[c] === 0) continue;
      const near = nearest2(t.w, starts, poor, c);
      if (near <= most) continue;
      most = near;
      best = c;
    }
    if (best < 0) return;
    const moved = [...starts];
    moved[poor] = best;
    for (let round = 0; round < 3; round++) {
      race.run(moved, together);
      recenter(search, moved, rolling, race);
    }
    race.run(moved, together);
    let least = Infinity;
    for (const l of race.holdings(count)) least = Math.min(least, l);
    const crowded = moved.some(
      (c, s) => nearest2(t.w, moved, s, c) < apart * apart,
    );
    if (crowded || least < 1.05 * land[poor]) {
      race.run(starts, together);
      return;
    }
    search.starts = moved;
  }
}

/** The best start first, then each time a good one far from those before. */
function rank({ t, starts, rolling }: Search, race: Race): number[] {
  const { w } = t;
  const count = starts.length;
  const land = race.holdings(count);
  let total = 0;
  for (const l of land) total += l;
  const score = starts.map((c, s) => {
    const share = (land[s] * count) / total;
    return Math.min(1.2, share) * (0.4 + 0.6 * rolling[c]);
  });
  const order: number[] = [];
  const left = starts.map((_, s) => s);
  while (left.length > 0) {
    const before = order.map((s) => starts[s]);
    let best = 0;
    let most = -1;
    for (let k = 0; k < left.length; k++) {
      const s = left[k];
      const near = Math.min(w * w, nearest2(w, before, -1, starts[s]));
      const v = Math.sqrt(near) * score[s];
      if (v <= most) continue;
      most = v;
      best = k;
    }
    order.push(left.splice(best, 1)[0]);
  }
  return order;
}

/** The most open tile in and around a cell. */
function plainTile(
  terrain: Uint8Array,
  W: number,
  H: number,
  cell: number,
  w: number,
): [number, number] {
  const SIGHT = 6;
  const cx = (cell % w) * CELL + CELL / 2;
  const cy = Math.floor(cell / w) * CELL + CELL / 2;
  /** 0 for water, 1 for land, 2 for plains. */
  const ground = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= W || y >= H) return 0;
    const b = terrain[y * W + x];
    if ((b & LAND_BIT) === 0) return 0;
    return (b & MAGNITUDE_MASK) < 10 ? 2 : 1;
  };
  let best: [number, number] = [cx, cy];
  let most = -1;
  for (let dy = -SIGHT; dy <= SIGHT; dy += 2) {
    for (let dx = -SIGHT; dx <= SIGHT; dx += 2) {
      const x = cx + dx;
      const y = cy + dy;
      if (ground(x, y) === 0) continue;
      let v = 100 * ground(x, y) - 0.01 * (Math.abs(dx) + Math.abs(dy));
      for (let ey = -SIGHT; ey <= SIGHT; ey += 2) {
        for (let ex = -SIGHT; ex <= SIGHT; ex += 2) {
          if (ground(x + ex, y + ey) === 2) v++;
        }
      }
      if (v <= most) continue;
      most = v;
      best = [x, y];
    }
  }
  return best;
}
