import { PseudoRandom } from "../PseudoRandom";
import { findBodies } from "./Bodies";
import { nearestBodies, pathBack } from "./Bridges";
import { Erosion } from "./Erosion";
import { clamp, quantile, smoothstep, upsample2 } from "./Grids";
import { floodValley, lakeRivers, shrinkLakes } from "./Lakes";
import type { Plan } from "./Layout";
import { addNoise, fbm, hash2, noiseAt, subSeed } from "./Noise";
import { eachNear } from "./Strokes";
import type { Style } from "./Style";

/** Heights over a grid of 2 x 2 tile cells: water below 0. */
export interface Relief {
  w: number;
  h: number;
  height: Float32Array;
}

const USE = {
  hills: 50,
  rock: 51,
  rugged: 52,
  cliffs: 53,
  lakes: 54,
  necks: 55,
  shoals: 56,
  shores: 57,
  coarse: 60,
  middle: 61,
  fine: 63,
  finest: 65,
};

/** Rise per step on the crest of a great range, and of the lowlands. */
const UPLIFT = 0.16;
const LOWLAND = 0.05;
/** The rivers' strength per step. */
const CUT = 0.35;
/** Steps at 8, 4 and 2 tiles a cell. */
const STEPS = [22, 6, 4];
/** How far coasts sink or rise. */
const SINK = 0.01;
/** Height of a sea cliff: about the foot of the highlands. */
const CLIFF = 0.2;
/** Cells of water that count as a river between two landmasses, no strait. */
const RIVER = 8;

/** The ground at one stage of the work. */
interface Ground {
  w: number;
  h: number;
  /** Below 0 it is sea. */
  crust: Float32Array;
  z: Float32Array;
  rise: Float32Array;
  cut: Float32Array;
  /** 1 for cells that stay at sea level. */
  sea: Uint8Array;
}

/**
 * Lets rivers cut the plan's rising ground into ranges, valleys and plains,
 * great valleys first and then the spurs, and the sea into the valley mouths.
 */
export function carve(plan: Plan, style: Style, seed: number): Relief {
  const coarse = firstGround(plan, seed);
  new Erosion(coarse.w, coarse.h, coarse.sea).run(coarse, STEPS[0]);

  const middle = finer(coarse, style.ragged, seed, USE.middle);
  const rivers = new Erosion(middle.w, middle.h, middle.sea);
  rivers.run(middle, STEPS[1]);
  const lakes = lakeRivers(
    rivers,
    middle.z,
    middle.w,
    0.28 * plan.unit,
    style.lakes,
    new PseudoRandom(subSeed(seed, USE.lakes)),
  );

  const fine = finer(middle, 0.004, seed, USE.fine);
  new Erosion(fine.w, fine.h, fine.sea).run(fine, STEPS[2]);

  const { w, h, z } = fine;
  const height = coastOf(plan, coarse, middle, seed);
  level(height, style.land);
  shrinkLakes(height, w, h, subSeed(seed, USE.shoals));
  // Lakes that shrank left land behind.
  level(height, style.land);
  joinLands(height, w, h, plan, subSeed(seed, USE.necks));
  const cliffs = upsample2(cliffsOf(plan, seed), plan.w, plan.h, false);
  for (let y = 0, i = 0; y < h; y++) {
    const row = (y >> 1) * (w >> 1);
    for (let x = 0; x < w; x++, i++) {
      const c = height[i];
      if (c <= 0) continue;
      // Inland the ground is the rivers' work; near the sea it slopes to the
      // coast, or ends in a cliff.
      const cliff = cliffs[row + (x >> 1)];
      height[i] = clamp(z[i], 0.2 * c, 5 * c + cliff) + 0.5 * cliff;
    }
  }
  const shores = subSeed(seed, USE.shores);
  for (const lake of lakes) floodValley(height, lake, w, h, shores);
  return { w, h, height };
}

/** Puts sea level where `land` of the map is above it. */
function level(height: Float32Array, land: number): void {
  const sea = quantile(height, 1 - land);
  for (let i = 0; i < height.length; i++) height[i] -= sea;
}

const unitOf = (hash: number): number => (hash & 1023) / 1023;

function firstGround(plan: Plan, seed: number): Ground {
  const { w, h, unit, crust, uplift } = plan;
  const n = w * h;
  const hills = fbm(w, h, 0.2 * unit, 0.5, 4, 0.5, subSeed(seed, USE.hills));
  const rock = fbm(w, h, 7, 0.55, 3, 0.6, subSeed(seed, USE.rock));
  const sea = seaMask(crust, w, h);
  const z = new Float32Array(n);
  const rise = new Float32Array(n);
  const cut = new Float32Array(n);
  const grain = subSeed(seed, USE.coarse);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      const low = LOWLAND * clamp(1 + 1.2 * hills[i], 0.2, 2.2);
      rise[i] = UPLIFT * (uplift[i] + low);
      cut[i] = CUT * clamp(1 + rock[i], 0.4, 1.8);
      if (sea[i] === 1) continue;
      const old = Math.max(0, 0.05 + 0.1 * hills[i]) * (0.1 + 4 * uplift[i]);
      z[i] = old + 0.012 * unitOf(hash2(grain, x, y));
    }
  }
  return { w, h, crust, z, rise, cut, sea };
}

/** Crust below sea level, and the border. */
function seaMask(crust: Float32Array, w: number, h: number): Uint8Array {
  const sea = new Uint8Array(w * h);
  for (let y = 0, i = 0; y < h; y++) {
    const edge = y === 0 || y === h - 1;
    for (let x = 0; x < w; x++, i++) {
      sea[i] = crust[i] > 0 && !edge && x > 0 && x < w - 1 ? 0 : 1;
    }
  }
  return sea;
}

/** The same ground at twice the resolution, with new detail in the coast. */
function finer(g: Ground, detail: number, seed: number, use: number): Ground {
  const w = 2 * g.w;
  const h = 2 * g.h;
  const up = (a: Float32Array) => upsample2(a, g.w, g.h, false);
  const crust = up(g.crust);
  addNoise(crust, w, h, 10, detail, subSeed(seed, use));
  addNoise(crust, w, h, 5, detail / 2, subSeed(seed, use + 1));
  const sea = seaMask(crust, w, h);
  const z = up(g.z);
  const grain = subSeed(seed, use);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      // Rivers need some grain to choose between equal ways down.
      const low = z[i] > 0.0001 ? z[i] : 0.0001;
      const rough = 0.96 + 0.08 * unitOf(hash2(grain, x, y));
      z[i] = sea[i] === 1 ? 0 : low * rough;
    }
  }
  return { w, h, crust, z, rise: up(g.rise), cut: up(g.cut), sea };
}

/**
 * Height against the sea, on the finest grid. Smooth coasts follow the great
 * valleys only and rugged ones the small ones too; the finest are left out,
 * or every coast would be fringed with inlets all alike.
 */
function coastOf(
  plan: Plan,
  coarse: Ground,
  middle: Ground,
  seed: number,
): Float32Array {
  const { w, h } = middle;
  const { unit, sunk } = plan;
  const period = 0.3 * unit;
  const wild = fbm(
    plan.w,
    plan.h,
    period,
    1,
    3,
    0.5,
    subSeed(seed, USE.rugged),
  );
  const broad = new Float32Array(wild.length);
  const height = (g: Ground, i: number) =>
    g.sea[i] === 1 ? Math.min(0, g.crust[i]) : g.z[i];
  for (let i = 0; i < broad.length; i++) {
    broad[i] = height(coarse, i) - SINK * sunk[i];
    wild[i] = smoothstep(-0.35, 0.45, wild[i]);
  }
  const up = (a: Float32Array) => upsample2(a, plan.w, plan.h, false);
  const smooth = up(broad);
  const share = up(wild);
  const drop = up(sunk);
  for (let i = 0; i < smooth.length; i++) {
    const own = height(middle, i) - SINK * drop[i];
    smooth[i] += share[i] * (own - smooth[i]);
  }
  const coast = upsample2(smooth, w, h, false);
  addNoise(coast, 2 * w, 2 * h, 8, 0.0035, subSeed(seed, USE.finest));
  addNoise(coast, 2 * w, 2 * h, 4, 0.0015, subSeed(seed, USE.finest + 1));
  return coast;
}

/** How high the ground stands over the sea where ranges reach it. */
function cliffsOf({ w, h, unit, uplift }: Plan, seed: number): Float32Array {
  const own = subSeed(seed, USE.cliffs);
  const cliffs = fbm(w, h, 0.14 * unit, 1, 2, 0.5, own);
  for (let i = 0; i < cliffs.length; i++) {
    const range = smoothstep(0.06, 0.3, uplift[i]);
    cliffs[i] = CLIFF * range * smoothstep(-0.1, 0.25, cliffs[i]);
  }
  return cliffs;
}

/**
 * No channel as narrow as a river may part two landmasses, as armies can't
 * cross it: a neck of land makes two inlets of it. Planned straits stay open.
 */
function joinLands(
  coast: Float32Array,
  w: number,
  h: number,
  plan: Plan,
  seed: number,
): void {
  const mask = new Uint8Array(w * h);
  let land = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
      // Three cells across at least: a thread of land is no link.
      if (
        coast[i] > 0 &&
        coast[i - 1] > 0 &&
        coast[i + 1] > 0 &&
        coast[i - w] > 0 &&
        coast[i + w] > 0
      ) {
        mask[i] = 1;
        land++;
      }
    }
  }
  const bodies = findBodies(mask, w, h);
  const big = Uint8Array.from(bodies.size, (s, b) =>
    bodies.land[b] === 1 && s > 0.012 * land ? 1 : 0,
  );
  const near = nearestBodies(bodies, big, w, h);
  for (const link of near.links) {
    if (link.gap > RIVER + 2) break;
    const row = Math.floor(link.from / w) >> 2;
    const column = (link.from % w) >> 2;
    if (plan.ceiling[row * plan.w + column] < 0.004) continue;
    if (!near.join(link.a, link.b)) continue;
    eachNear(pathBack(near, link, w, 6), 16, w, h, (c, dist, along, r) => {
      const wave = 2.5 * noiseAt(seed, along / 5, dist / 5);
      coast[c] = Math.max(coast[c], 0.0025 * (r - dist + wave));
    });
  }
}
