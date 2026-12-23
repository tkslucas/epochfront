import { PseudoRandom } from "../PseudoRandom";
import { eachRun, findBodies } from "./Bodies";
import { nearestBodies, pathBack } from "./Bridges";
import { Erosion } from "./Erosion";
import { clamp, quantile, smoothstep, upsample2 } from "./Grids";
import { Plan, Style } from "./Layout";
import { addNoise, fbm, hash2, noiseAt, subSeed } from "./Noise";
import { eachNear, Point } from "./Strokes";

/** Heights over a grid of 2 x 2 tile cells: water below 0. */
export interface Relief {
  w: number;
  h: number;
  height: Float32Array;
}

const USE = {
  rough: 50,
  rock: 51,
  rugged: 52,
  cliff: 53,
  lakes: 54,
  neck: 55,
  shoals: 56,
  crust: 60,
  fine: 70,
};

/** Rise per step on the crest of a great range, and in the lowlands. */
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
/** The largest lake, as a share of the map, and the smallest, in cells. */
const LAKE = 0.012;
const PUDDLE = 70;

const unitOf = (h: number): number => (h & 1023) / 1023;

/** The cells that stay at sea level: crust below it, and the border. */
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

/**
 * Lets rivers cut the plan's rising ground into ranges, valleys and plains,
 * then lets the sea into the valley mouths. The work goes from coarse to
 * fine: the great valleys first, then the spurs between them.
 */
export function carve(plan: Plan, style: Style, seed: number): Relief {
  let { w, h } = plan;
  let crust: Float32Array = plan.crust;
  const { unit, uplift } = plan;
  const rough = fbm(w, h, 0.2 * unit, 0.5, 4, 0.5, subSeed(seed, USE.rough));
  const rock = fbm(w, h, 7, 0.55, 3, 0.6, subSeed(seed, USE.rock));
  let rise: Float32Array = new Float32Array(w * h);
  let cut: Float32Array = new Float32Array(w * h);
  let z: Float32Array = new Float32Array(w * h);
  let sea = seaMask(crust, w, h);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      const hills = LOWLAND * clamp(1 + 1.2 * rough[i], 0.2, 2.2);
      rise[i] = UPLIFT * (uplift[i] + hills);
      cut[i] = CUT * clamp(1 + rock[i], 0.4, 1.8);
      if (sea[i] === 1) continue;
      const old = Math.max(0, 0.05 + 0.1 * rough[i]) * (0.1 + 4 * uplift[i]);
      z[i] = old + 0.012 * unitOf(hash2(seed, x, y));
    }
  }
  new Erosion(w, h, sea).run(z, rise, cut, STEPS[0]);

  // The coast is where the ground, as each level left it, meets the sea:
  // the finest valleys would fringe it with inlets all alike.
  const rugged = fbm(w, h, 0.3 * unit, 1, 3, 0.5, subSeed(seed, USE.rugged));
  const cliff = fbm(w, h, 0.14 * unit, 1, 2, 0.5, subSeed(seed, USE.cliff));
  const broad = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) {
    broad[i] =
      (sea[i] === 1 ? Math.min(0, crust[i]) : z[i]) - SINK * plan.sunk[i];
    rugged[i] = smoothstep(-0.35, 0.45, rugged[i]);
    cliff[i] =
      CLIFF * smoothstep(0.06, 0.3, uplift[i]) * smoothstep(-0.1, 0.25, cliff[i]);
  }
  const finer = (period: number, amplitude: number, use: number) => {
    crust = upsample2(crust, w, h, false);
    z = upsample2(z, w, h, false);
    rise = upsample2(rise, w, h, false);
    cut = upsample2(cut, w, h, false);
    w *= 2;
    h *= 2;
    addNoise(crust, w, h, period, amplitude, subSeed(seed, use));
    addNoise(crust, w, h, period / 2, amplitude / 2, subSeed(seed, use + 1));
    sea = seaMask(crust, w, h);
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        const v = z[i] > 0.0001 ? z[i] : 0.0001;
        z[i] = sea[i] === 1 ? 0 : v * (0.96 + 0.08 * unitOf(hash2(seed, x, y)));
      }
    }
  };
  finer(10, 0.012, USE.crust);
  const erosion = new Erosion(w, h, sea);
  erosion.run(z, rise, cut, STEPS[1]);

  const n4 = w * h;
  const sunk = upsample2(plan.sunk, plan.w, plan.h, false);
  const coarse = upsample2(broad, plan.w, plan.h, false);
  const wild = upsample2(rugged, plan.w, plan.h, false);
  let coast: Float32Array = new Float32Array(n4);
  for (let i = 0; i < n4; i++) {
    const own = (sea[i] === 1 ? Math.min(0, crust[i]) : z[i]) - SINK * sunk[i];
    coast[i] = coarse[i] + wild[i] * (own - coarse[i]);
  }
  const rivers = lakeRivers(erosion, z, sea, w, h, unit * 2, style.lakes, seed);
  finer(10, 0.004, USE.crust + 2);
  new Erosion(w, h, sea).run(z, rise, cut, STEPS[2]);

  coast = upsample2(coast, w / 2, h / 2, false);
  addNoise(coast, w, h, 8, 0.0035, subSeed(seed, USE.fine));
  addNoise(coast, w, h, 4, 0.0015, subSeed(seed, USE.fine + 1));
  const level = quantile(coast, 1 - style.land);
  for (let i = 0; i < w * h; i++) coast[i] -= level;
  shrinkLakes(coast, w, h, subSeed(seed, USE.shoals));
  joinLands(coast, w, h, plan, subSeed(seed, USE.neck));
  const steep = upsample2(cliff, plan.w, plan.h, false);
  for (let y = 0, i = 0; y < h; y++) {
    const row = (y >> 1) * (w >> 1);
    for (let x = 0; x < w; x++, i++) {
      const c = coast[i];
      // Inland the ground is the rivers' work; near the sea it falls to the
      // coast, or ends in a cliff.
      if (c <= 0) continue;
      const edge = steep[row + (x >> 1)];
      coast[i] = clamp(z[i], 0.2 * c, 5 * c + edge) + 0.5 * edge;
    }
  }
  for (const river of rivers) floodValley(coast, river, w, h, seed);
  return { w, h, height: coast };
}

/**
 * Stretches of the larger rivers, well inland and apart, to widen into lakes.
 * Cells of the quarter grid.
 */
function lakeRivers(
  erosion: Erosion,
  z: Float32Array,
  sea: Uint8Array,
  w: number,
  h: number,
  unit: number,
  count: number,
  seed: number,
): Point[][] {
  const rng = new PseudoRandom(subSeed(seed, USE.lakes));
  const out: Point[][] = [];
  for (let tries = 0; tries < 60 * count && out.length < count; tries++) {
    const x = rng.nextInt(2, w - 2);
    const y = rng.nextInt(2, h - 2);
    const c = y * w + x;
    if (sea[c] === 1 || erosion.area[c] < 25 || erosion.area[c] > 900) continue;
    if (z[c] < 0.03) continue;
    const length = rng.nextInt(14, 30);
    // The river has to run on for a while: the lake stays off the coast.
    const river = erosion.downstream(c, length + 14);
    if (river.length < length + 14) continue;
    const far = 0.14 * unit;
    const close = (o: Point[]) => {
      const dx = o[0].x - x;
      const dy = o[0].y - y;
      return dx * dx + dy * dy < far * far;
    };
    if (out.some(close)) continue;
    const wide = rng.nextFloat(1.6, 3.4);
    const pts: Point[] = [];
    for (let k = 0; k < length; k += 3) {
      const t = (2 * k) / length - 1;
      pts.push({
        x: (river[k] % w) + 0.5,
        y: Math.floor(river[k] / w) + 0.5,
        r: wide * (1 - t * t) + 0.3,
        v: 1,
      });
    }
    out.push(pts);
  }
  return out;
}

/** Fills a valley floor. Points are in cells of the quarter grid. */
function floodValley(
  height: Float32Array,
  river: Point[],
  w: number,
  h: number,
  seed: number,
): void {
  const pts = river.map((p) => ({
    x: 2 * p.x,
    y: 2 * p.y,
    r: 2 * p.r,
    // The water's level.
    v: height[Math.floor(2 * p.y) * w + Math.floor(2 * p.x)] + 0.05,
  }));
  const reach = Math.max(...pts.map((p) => p.r)) + 4;
  const depth = new Map<number, number>();
  eachNear(pts, reach, w, h, (c, dist, along, r, level) => {
    const wave = 2.5 * noiseAt(seed + 5, along / 7, dist / 6);
    const deep = Math.min(r + wave - dist, (level - height[c]) * 60);
    if (deep > 0 && height[c] > 0) depth.set(c, deep);
  });
  // The floor may rise above the water here and there: keep the lakes this
  // leaves, not the puddles.
  const seen = new Set<number>();
  for (const start of depth.keys()) {
    if (seen.has(start)) continue;
    seen.add(start);
    const lake = [start];
    for (let k = 0; k < lake.length; k++) {
      for (const c of [lake[k] - 1, lake[k] + 1, lake[k] - w, lake[k] + w]) {
        if (!depth.has(c) || seen.has(c)) continue;
        seen.add(c);
        lake.push(c);
      }
    }
    if (lake.length < PUDDLE) continue;
    for (const c of lake) height[c] = -0.004 * depth.get(c)! - 0.0001;
  }
}

/** Lowers the water of lakes that would rather be seas. */
function shrinkLakes(
  coast: Float32Array,
  w: number,
  h: number,
  seed: number,
): void {
  const mask = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) mask[i] = coast[i] > 0 ? 1 : 0;
  const bodies = findBodies(mask, w, h);
  const limit = Math.floor(LAKE * w * h);
  for (let b = 0; b < bodies.size.length; b++) {
    if (bodies.land[b] === 1 || b === bodies.ocean) continue;
    if (bodies.size[b] <= limit) continue;
    const mine = (body: number) => body === b;
    let deepest = 0;
    eachRun(bodies, mine, (from, to) => {
      for (let i = from; i < to; i++) deepest = Math.min(deepest, coast[i]);
    });
    // A seabed is smooth: without shoals and hollows the shore would be too.
    const beds = new Float32Array(bodies.size[b]);
    let k = 0;
    eachRun(bodies, mine, (from, to) => {
      const y = Math.floor(from / w);
      for (let i = from; i < to; i++) {
        const x = i - y * w;
        const shoal =
          noiseAt(seed, x / 34, y / 34) + 0.5 * noiseAt(seed + 1, x / 13, y / 13);
        beds[k++] = coast[i] - 0.45 * deepest * shoal;
      }
    });
    const fall = quantile(beds, limit / beds.length);
    k = 0;
    eachRun(bodies, mine, (from, to) => {
      for (let i = from; i < to; i++) coast[i] = beds[k++] - fall;
    });
  }
}

/** Cells of water that count as a river between two landmasses, not a strait. */
const RIVER = 8;

/**
 * No channel as narrow as a river may part two landmasses, since armies
 * can't cross it: a neck of land turns it into two inlets. The straits of the
 * plan stay open.
 */
function joinLands(
  coast: Float32Array,
  w: number,
  h: number,
  plan: Plan,
  seed: number,
): void {
  const n = w * h;
  const mask = new Uint8Array(n);
  let land = 0;
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1, i = y * w + 1; x < w - 1; x++, i++) {
      // Three cells across at least, so that a thread of land is no link.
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
    const at = Math.floor(link.from / w) >> 2;
    if (plan.ceiling[at * plan.w + ((link.from % w) >> 2)] < 0.004) continue;
    if (!near.join(link.a, link.b)) continue;
    const pts: Point[] = pathBack(near, link).map((c) => ({
      x: (c % w) + 0.5,
      y: Math.floor(c / w) + 0.5,
      r: 6,
      v: 1,
    }));
    eachNear(pts, 16, w, h, (c, dist, along, r) => {
      const wave = 2.5 * noiseAt(seed, along / 5, dist / 5);
      const e = 0.0025 * (r - dist + wave);
      if (e > coast[c]) coast[c] = e;
    });
  }
}
