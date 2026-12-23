import { LAND_BIT, MAGNITUDE_MASK, OCEAN_BIT } from "../mapgen/TerrainBytes";
import { findBodies } from "./Bodies";
import { blur, distanceTo, smoothstep } from "./Grids";

/** Tiles to a side of the cells starts are weighed on. */
const CELL = 8;
/** What ground is worth to whoever holds it. */
const HIGHLAND_WORTH = 0.55;
const MOUNTAIN_WORTH = 0.25;
/** Steps to cross a cell of plains, highland and mountain, as armies do. */
const STEP_COST = [2, 3, 5];
const ROUNDS = 14;

/** The ground as starts see it, one cell per 8 x 8 tiles. */
interface Ground {
  w: number;
  h: number;
  /** Worth of each cell, 0 to 1. */
  worth: Float32Array;
  /** Cost to cross it, 0 if it is water. */
  cost: Uint8Array;
  /** Share of plains nearby, 0 to 1. */
  open: Float32Array;
  /** Cells to the ocean. */
  shore: Float32Array;
  /** Landmass of each cell, -1 at sea. */
  mass: Int32Array;
  massWorth: number[];
}

function survey(terrain: Uint8Array, W: number, H: number): Ground {
  const w = W / CELL;
  const h = H / CELL;
  const n = w * h;
  const worth = new Float32Array(n);
  const cost = new Uint8Array(n);
  const open = new Float32Array(n);
  const wet = new Uint8Array(n);
  // Every other tile each way is plenty.
  const samples = (CELL * CELL) / 4;
  for (let y = 0, c = 0; y < h; y++) {
    for (let x = 0; x < w; x++, c++) {
      let plains = 0;
      let highland = 0;
      let mountain = 0;
      let ocean = 0;
      for (let dy = 0; dy < CELL; dy += 2) {
        const row = (y * CELL + dy) * W + x * CELL;
        for (let dx = 0; dx < CELL; dx += 2) {
          const b = terrain[row + dx];
          if ((b & LAND_BIT) === 0) {
            if ((b & OCEAN_BIT) !== 0) ocean++;
          } else if ((b & MAGNITUDE_MASK) < 10) plains++;
          else if ((b & MAGNITUDE_MASK) < 20) highland++;
          else mountain++;
        }
      }
      worth[c] =
        (plains + HIGHLAND_WORTH * highland + MOUNTAIN_WORTH * mountain) /
        samples;
      open[c] = plains / samples;
      wet[c] = ocean * 2 > samples ? 1 : 0;
      if ((plains + highland + mountain) * 2 > samples) {
        cost[c] =
          STEP_COST[mountain * 2 > samples ? 2 : plains * 2 >= samples ? 0 : 1];
      }
    }
  }
  blur(open, w, h, 2, 2);
  const bodies = findBodies(cost, w, h);
  const mass = new Int32Array(n).fill(-1);
  const massWorth = Array.from(bodies.size, () => 0);
  for (let r = 0; r < bodies.body.length; r++) {
    const b = bodies.body[r];
    if (bodies.land[b] === 0) continue;
    for (let c = bodies.from[r]; c < bodies.to[r]; c++) {
      mass[c] = b;
      massWorth[b] += worth[c];
    }
  }
  return {
    w,
    h,
    worth,
    cost,
    open,
    shore: distanceTo(wet, 1, w, h),
    mass,
    massWorth,
  };
}

/** Who gets where first when everyone sets out at once. */
class Race {
  readonly owner: Int32Array;
  readonly time: Int32Array;
  /** Queue entries: a cell, and the next entry due at the same time. */
  private readonly cell: Int32Array;
  private readonly next: Int32Array;

  constructor(private readonly g: Ground) {
    const n = g.w * g.h;
    this.owner = new Int32Array(n);
    this.time = new Int32Array(n);
    // A cell is queued once per side it can be reached from, or as a start.
    this.cell = new Int32Array(5 * n);
    this.next = new Int32Array(5 * n);
  }

  /** `wait` holds back each start for so many steps. */
  run(starts: readonly number[], wait?: Int32Array): void {
    const { g, owner, time, cell, next } = this;
    const { w, h, cost } = g;
    const n = w * h;
    const NEVER = 0x7fffffff;
    owner.fill(-1);
    time.fill(NEVER);
    // Costs are at most 5, so 8 lists in turn keep the cells in order.
    const due = new Int32Array(8).fill(-1);
    let entries = 0;
    const queue = (c: number, at: number) => {
      cell[entries] = c;
      next[entries] = due[at & 7];
      due[at & 7] = entries++;
    };
    let last = 0;
    if (wait !== undefined) for (const t of wait) last = Math.max(last, t);
    for (let t = 0, idle = 0; idle < 8 || t <= last; t++) {
      for (let i = 0; t <= last && i < starts.length; i++) {
        const c = starts[i];
        if ((wait === undefined ? 0 : wait[i]) !== t || time[c] <= t) continue;
        owner[c] = i;
        time[c] = t;
        queue(c, t);
      }
      let e = due[t & 7];
      due[t & 7] = -1;
      idle = e < 0 ? idle + 1 : 0;
      for (; e >= 0; e = next[e]) {
        const c = cell[e];
        // Reached sooner another way since it was queued.
        if (time[c] !== t) continue;
        const x = c % w;
        for (let side = 0; side < 4; side++) {
          let j: number;
          if (side === 0) j = c >= w ? c - w : -1;
          else if (side === 1) j = c < n - w ? c + w : -1;
          else if (side === 2) j = x > 0 ? c - 1 : -1;
          else j = x < w - 1 ? c + 1 : -1;
          if (j < 0 || cost[j] === 0) continue;
          const at = t + cost[j];
          if (at >= time[j]) continue;
          time[j] = at;
          owner[j] = owner[c];
          queue(j, at);
        }
      }
    }
  }
}

/**
 * `spots` places to start from, best and fairest first, so that any first few
 * of them are spread over the map too. Each is on open plains, on a landmass
 * large enough for its share of the starts.
 */
export function findStarts(
  terrain: Uint8Array,
  W: number,
  H: number,
  spots: number,
): [number, number][] {
  if (spots <= 0) return [];
  const g = survey(terrain, W, H);
  const fit = fitness(g, spots);
  let land = 0;
  for (const m of g.massWorth) land += m;
  const apart = 0.62 * Math.sqrt(land / spots);
  const { starts, least } = settle(g, fit, spots, apart);
  const race = new Race(g);
  const wait = new Int32Array(starts.length);
  for (let round = 0; round < ROUNDS; round++) {
    race.run(starts, wait);
    recenter(g, fit, starts, race.owner, least);
    balance(g, starts, race.owner, wait);
  }
  race.run(starts);
  return rank(g, fit, starts, race.owner).map((s) =>
    plainTile(terrain, W, H, starts[s], g.w),
  );
}

/** How good each cell is to start on, 0 where nobody should. */
function fitness(g: Ground, spots: number): Float32Array {
  const { open, shore, mass } = g;
  const n = g.w * g.h;
  const fit = new Float32Array(n);
  // Open country a little off the shore, but not far from it. Where there is
  // too little of it, rougher ground will do.
  for (const least of [0.8, 0.65, 0.45, 0.2, 0]) {
    let good = 0;
    for (let c = 0; c < n; c++) {
      fit[c] = 0;
      if (mass[c] < 0 || open[c] < least || shore[c] < 2) continue;
      const reach = 1 - smoothstep(8, 18, shore[c]);
      fit[c] = open[c] * open[c] * (0.35 + 0.65 * reach);
      good++;
    }
    if (good >= 12 * spots) return fit;
  }
  for (let c = 0; c < n; c++) if (mass[c] >= 0 && fit[c] === 0) fit[c] = 0.01;
  return fit;
}

/**
 * The first places. Landmasses take starts in turn, whichever has most land
 * for one more, so that no start has less than it must; on each, starts keep
 * as far apart as they can, and at least `apart` cells if there is room.
 */
function settle(
  g: Ground,
  fit: Float32Array,
  spots: number,
  apart: number,
): { starts: number[]; least: number } {
  const { w, h, mass, massWorth } = g;
  const n = w * h;
  const starts: number[] = [];
  const given = massWorth.map(() => 0);
  // Squared distance to the nearest start.
  const near = new Float32Array(n).fill(1e9);
  let least = apart;
  // Nobody starts on an island much smaller than a fair share of the land,
  // unless there is nowhere else.
  let total = 0;
  for (const m of massWorth) total += m;
  let islet = (0.45 * total) / spots;
  let full = massWorth.map((m) => m <= islet);
  while (starts.length < spots) {
    let on = -1;
    for (let b = 0; b < given.length; b++) {
      if (full[b]) continue;
      const more = massWorth[b] * (given[on] + 1);
      if (on < 0 || more > massWorth[on] * (given[b] + 1)) on = b;
    }
    if (on < 0) {
      // No room left anywhere at this distance.
      if (least < 0.5) break;
      least *= 0.85;
      if (least < 0.5 * apart) islet *= 0.6;
      full = massWorth.map((m) => m <= islet);
      continue;
    }
    let best = -1;
    let most = 0;
    for (let c = 0; c < n; c++) {
      if (mass[c] !== on || fit[c] === 0 || near[c] < least * least) continue;
      const v = Math.min(near[c], 1e6) * (0.4 + 0.6 * fit[c]);
      if (v > most) {
        most = v;
        best = c;
      }
    }
    if (best < 0) {
      full[on] = true;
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
  return { starts, least };
}

/** Holds back starts with more land than others on the same landmass. */
function balance(
  g: Ground,
  starts: readonly number[],
  owner: Int32Array,
  wait: Int32Array,
): void {
  const { mass, massWorth, worth } = g;
  const land = new Float64Array(starts.length);
  for (let c = 0; c < owner.length; c++) {
    if (owner[c] >= 0) land[owner[c]] += worth[c];
  }
  const given = massWorth.map(() => 0);
  for (const c of starts) given[mass[c]]++;
  const soonest = massWorth.map(() => 0x7fffffff);
  for (let s = 0; s < starts.length; s++) {
    const b = mass[starts[s]];
    const fair = Math.sqrt(massWorth[b] / given[b]);
    wait[s] += Math.round(0.8 * (Math.sqrt(land[s]) - fair));
    soonest[b] = Math.min(soonest[b], wait[s]);
  }
  for (let s = 0; s < starts.length; s++) wait[s] -= soonest[mass[starts[s]]];
}

/** Moves each start towards the middle of the land it reaches first. */
function recenter(
  g: Ground,
  fit: Float32Array,
  starts: number[],
  owner: Int32Array,
  least: number,
): void {
  const { w, worth } = g;
  const n = owner.length;
  const count = starts.length;
  const sx = new Float64Array(count);
  const sy = new Float64Array(count);
  const sum = new Float64Array(count);
  for (let c = 0; c < n; c++) {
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
    let best = starts[s];
    let lowest = Infinity;
    const reach = Math.ceil(0.6 * size) + 2;
    for (let y = Math.floor(my) - reach; y <= my + reach; y++) {
      if (y < 0 || y >= g.h) continue;
      for (let x = Math.floor(mx) - reach; x <= mx + reach; x++) {
        if (x < 0 || x >= w) continue;
        const c = y * w + x;
        if (owner[c] !== s || fit[c] === 0) continue;
        const dx = x - mx;
        const dy = y - my;
        // Better ground is worth a detour.
        const v = Math.sqrt(dx * dx + dy * dy) + 0.95 * size * (1 - fit[c]);
        if (v >= lowest) continue;
        let clear = true;
        for (let o = 0; o < count && clear; o++) {
          if (o === s) continue;
          const ox = (starts[o] % w) - x;
          const oy = Math.floor(starts[o] / w) - y;
          clear = ox * ox + oy * oy >= least * least;
        }
        if (!clear) continue;
        lowest = v;
        best = c;
      }
    }
    starts[s] = best;
  }
}

/**
 * The best start first, then each time one that is good and far from those
 * before it.
 */
function rank(
  g: Ground,
  fit: Float32Array,
  starts: readonly number[],
  owner: Int32Array,
): number[] {
  const { w, worth } = g;
  const count = starts.length;
  const land = new Float64Array(count);
  let total = 0;
  for (let c = 0; c < owner.length; c++) {
    if (owner[c] < 0) continue;
    land[owner[c]] += worth[c];
    total += worth[c];
  }
  const score = starts.map((c, s) => {
    const share = (land[s] * count) / total;
    return (share > 1.2 ? 1.2 : share) * (0.4 + 0.6 * fit[c]);
  });
  const order: number[] = [];
  const left = starts.map((_, s) => s);
  while (left.length > 0) {
    let best = 0;
    let most = -1;
    for (let k = 0; k < left.length; k++) {
      const x = starts[left[k]] % w;
      const y = Math.floor(starts[left[k]] / w);
      let far = w * w;
      for (const o of order) {
        const dx = (starts[o] % w) - x;
        const dy = Math.floor(starts[o] / w) - y;
        far = Math.min(far, dx * dx + dy * dy);
      }
      const v = Math.sqrt(far) * score[left[k]];
      if (v > most) {
        most = v;
        best = k;
      }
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
  const cx = (cell % w) * CELL + CELL / 2;
  const cy = Math.floor(cell / w) * CELL + CELL / 2;
  let best: [number, number] = [cx, cy];
  let most = -Infinity;
  for (let dy = -6; dy <= 6; dy += 2) {
    for (let dx = -6; dx <= 6; dx += 2) {
      const x = cx + dx;
      const y = cy + dy;
      if (x < 6 || y < 6 || x >= W - 6 || y >= H - 6) continue;
      const at = terrain[y * W + x];
      if ((at & LAND_BIT) === 0) continue;
      let v = (at & MAGNITUDE_MASK) < 10 ? 40 : 0;
      for (let ey = -6; ey <= 6; ey += 2) {
        for (let ex = -6; ex <= 6; ex += 2) {
          const b = terrain[(y + ey) * W + x + ex];
          if ((b & LAND_BIT) !== 0 && (b & MAGNITUDE_MASK) < 10) v++;
        }
      }
      v -= 0.05 * (Math.abs(dx) + Math.abs(dy));
      if (v > most) {
        most = v;
        best = [x, y];
      }
    }
  }
  return best;
}
