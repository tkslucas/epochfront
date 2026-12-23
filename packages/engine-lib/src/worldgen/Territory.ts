import { LAND_BIT, MAGNITUDE_MASK, OCEAN_BIT } from "../mapgen/TerrainBytes";
import { findBodies } from "./Bodies";
import { blur, distanceTo } from "./Grids";

/** Tiles to a side of a cell. */
export const CELL = 8;
/** What ground is worth to whoever holds it, against plains. */
const HIGHLAND_WORTH = 0.55;
const MOUNTAIN_WORTH = 0.25;
/** Steps it takes to cross a cell of plains, highland and mountain. */
export const STEPS = [2, 3, 5];

/** A map as people looking for a home see it, one cell per 8 x 8 tiles. */
export interface Territory {
  w: number;
  h: number;
  /** What each cell is worth, 0 to 1. */
  worth: Float32Array;
  /** Steps to cross it, 0 if it is water. */
  steps: Uint8Array;
  /** Share of plains around it, 0 to 1. */
  open: Float32Array;
  /** Cells to the ocean. */
  shore: Float32Array;
  /** Its landmass, -1 at sea. */
  mass: Int32Array;
  massWorth: number[];
}

export function survey(terrain: Uint8Array, W: number, H: number): Territory {
  const w = W / CELL;
  const h = H / CELL;
  const n = w * h;
  const worth = new Float32Array(n);
  const steps = new Uint8Array(n);
  const open = new Float32Array(n);
  const ocean = new Uint8Array(n);
  // Every other tile each way is plenty.
  const samples = (CELL * CELL) / 4;
  const seen = new Int32Array(5);
  for (let y = 0, c = 0; y < h; y++) {
    for (let x = 0; x < w; x++, c++) {
      // Plains, highland, mountain, ocean and lake tiles.
      seen.fill(0);
      for (let dy = 0; dy < CELL; dy += 2) {
        const row = (y * CELL + dy) * W + x * CELL;
        for (let dx = 0; dx < CELL; dx += 2) {
          const b = terrain[row + dx];
          const m = b & MAGNITUDE_MASK;
          if ((b & LAND_BIT) === 0) seen[(b & OCEAN_BIT) !== 0 ? 3 : 4]++;
          else seen[m < 10 ? 0 : m < 20 ? 1 : 2]++;
        }
      }
      const [plains, highland, mountain, sea] = seen;
      worth[c] =
        (plains + HIGHLAND_WORTH * highland + MOUNTAIN_WORTH * mountain) /
        samples;
      open[c] = plains / samples;
      ocean[c] = sea * 2 > samples ? 1 : 0;
      if ((plains + highland + mountain) * 2 > samples) {
        const kind = mountain * 2 > samples ? 2 : plains * 2 >= samples ? 0 : 1;
        steps[c] = STEPS[kind];
      }
    }
  }
  blur(open, w, h, 2, 2);
  const bodies = findBodies(steps, w, h);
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
  const shore = distanceTo(ocean, 1, w, h);
  return { w, h, worth, steps, open, shore, mass, massWorth };
}

const NEVER = 0x7fffffff;

/** Who gets where first when everyone sets out at once. */
export class Race {
  /** The start that reaches each cell first, -1 if none does. */
  readonly owner: Int32Array;
  private readonly time: Int32Array;
  /** Queue entries: a cell, and the next entry due at the same time. */
  private readonly cell: Int32Array;
  private readonly next: Int32Array;

  constructor(private readonly t: Territory) {
    const n = t.w * t.h;
    this.owner = new Int32Array(n);
    this.time = new Int32Array(n);
    // A cell is queued once per side it can be reached from, or as a start.
    this.cell = new Int32Array(5 * n);
    this.next = new Int32Array(5 * n);
  }

  /** `wait` holds back each start for so many steps. */
  run(starts: readonly number[], wait: Int32Array): void {
    const { owner, time, cell, next } = this;
    const { w, h, steps } = this.t;
    const n = w * h;
    owner.fill(-1);
    time.fill(NEVER);
    // A step costs at most 5, so 8 lists in turn keep the cells in order.
    const due = new Int32Array(8).fill(-1);
    let entries = 0;
    const reach = (c: number, by: number, at: number) => {
      if (at >= time[c]) return;
      time[c] = at;
      owner[c] = by;
      cell[entries] = c;
      next[entries] = due[at & 7];
      due[at & 7] = entries++;
    };
    let last = 0;
    for (const at of wait) last = Math.max(last, at);
    for (let now = 0, idle = 0; idle < 8 || now <= last; now++) {
      if (now <= last) {
        for (let s = 0; s < starts.length; s++) {
          if (wait[s] === now) reach(starts[s], s, now);
        }
      }
      let e = due[now & 7];
      due[now & 7] = -1;
      idle = e < 0 ? idle + 1 : 0;
      for (; e >= 0; e = next[e]) {
        const c = cell[e];
        // Reached sooner another way since it was queued.
        if (time[c] !== now) continue;
        const x = c % w;
        const by = owner[c];
        if (c >= w && steps[c - w] > 0) reach(c - w, by, now + steps[c - w]);
        if (c < n - w && steps[c + w] > 0) reach(c + w, by, now + steps[c + w]);
        if (x > 0 && steps[c - 1] > 0) reach(c - 1, by, now + steps[c - 1]);
        if (x < w - 1 && steps[c + 1] > 0) reach(c + 1, by, now + steps[c + 1]);
      }
    }
  }

  /** What the land each start reached first is worth. */
  holdings(count: number): Float64Array {
    const { owner, t } = this;
    const land = new Float64Array(count);
    for (let c = 0; c < owner.length; c++) {
      if (owner[c] >= 0) land[owner[c]] += t.worth[c];
    }
    return land;
  }
}
