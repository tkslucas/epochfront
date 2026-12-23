import type { WorldKind } from "@openfront/engine-api/Schemas";
import { PseudoRandom } from "../PseudoRandom";
import { clamp } from "./Grids";
import { fbm, noiseAt, subSeed } from "./Noise";
import {
  eachNear,
  type Heading,
  normalize,
  type Point,
  randomHeading,
  type Spot,
  turn,
} from "./Strokes";

/** An ellipse of land: center, long axis, half-lengths, all in units. */
export interface Oval extends Spot {
  d: Heading;
  long: number;
  wide: number;
  /** Ovals of one landmass share it; between others there is sea. */
  of: number;
}

/** How deep inside the oval a place is, in units. */
export function depthIn(o: Oval, x: number, y: number): number {
  const dx = x - o.x;
  const dy = y - o.y;
  const u = (dx * o.d.x + dy * o.d.y) / o.long;
  const v = (dy * o.d.x - dx * o.d.y) / o.wide;
  return (1 - Math.sqrt(u * u + v * v)) * 0.5 * (o.wide + o.long);
}

export interface Outline {
  /** About the distance to the coast in units, positive on land. */
  crust: Float32Array;
  /** The crust is never above this: below 0 there is sea by design. */
  ceiling: Float32Array;
}

const USE = {
  layout: 101,
  margins: 102,
  straits: 103,
  warpX: 110,
  warpY: 111,
  bays: 112,
  channel: 113,
  rim: 114,
  grain: 115,
  narrows: 116,
};

/** Two to four continents: center as shares of the map, half-lengths. */
const CONTINENTS: [number, number, number, number][][] = [
  [
    [0.26, 0.48, 0.4, 0.25],
    [0.76, 0.52, 0.38, 0.24],
  ],
  [
    [0.26, 0.5, 0.38, 0.24],
    [0.74, 0.25, 0.3, 0.19],
    [0.73, 0.77, 0.29, 0.18],
  ],
  [
    [0.24, 0.27, 0.28, 0.18],
    [0.74, 0.26, 0.32, 0.18],
    [0.27, 0.77, 0.3, 0.17],
    [0.76, 0.76, 0.26, 0.17],
  ],
];

/**
 * The landmasses of a world before gulfs and peninsulas, on a w x h grid.
 * A unit is the side of a square as large as the map: `unit` cells.
 */
export function drawOutline(
  kind: WorldKind,
  w: number,
  h: number,
  unit: number,
  seed: number,
): Outline {
  const W = w / unit;
  const H = h / unit;
  const isles = kind === "archipelago";
  const noise = (use: number, period: number, size: number, octaves: number) =>
    fbm(w, h, period * unit, size, octaves, 0.5, subSeed(seed, use));
  const wave = isles ? 0.3 : 0.62;
  const bend = isles ? 0.062 : 0.1;
  const warpX = noise(USE.warpX, wave, bend, 5);
  const warpY = noise(USE.warpY, wave, bend, 5);
  const bays = isles
    ? noise(USE.bays, 0.26, 0.075, 6)
    : noise(USE.bays, 0.5, 0.15, 6);
  const channel = noise(USE.channel, 0.4, isles ? 0.045 : 0.075, 3);
  const rim = noise(USE.rim, 0.36, 0.045, 4);

  const edge = edgeDistance(W, H, new PseudoRandom(subSeed(seed, USE.margins)));
  const rng = new PseudoRandom(subSeed(seed, USE.layout));
  const ovals = isles
    ? archipelago(rng, W, H, subSeed(seed, USE.grain))
    : kind === "continents"
      ? continents(rng, W, H)
      : [];
  const sea = kind === "inland_sea" ? inlandSea(rng, W, H) : null;
  const straits = sea === null ? null : straitDistance(w, h, unit, seed);
  // Half the width of the sea between landmasses, usually and at least; the
  // latter partly in cells, or small maps would lose their straits.
  const between = isles ? 0.02 : 0.05;
  const atLeast = isles ? 0.005 + 1.3 / unit : 0.012 + 2 / unit;

  const crust = new Float32Array(w * h);
  const ceiling = new Float32Array(w * h);
  for (let y = 0, i = 0; y < h; y++) {
    for (let x = 0; x < w; x++, i++) {
      const X = (x + 0.5) / unit;
      const Y = (y + 0.5) / unit;
      const px = X + warpX[i];
      const py = Y + warpY[i];
      // Bays and headlands even where the map's edge bounds the land.
      const guard = edge(X, Y) + rim[i];
      let top = Math.min(guard, Math.min(X, Y, W - X, H - Y) - 0.022);
      let own = Math.min(edge(px, py) - 0.02, 0.2);
      if (sea !== null && straits !== null) {
        own = Math.min(own, -depthIn(sea, px, py), straits[i] - 0.01);
        top = Math.min(top, straits[i]);
      } else if (ovals.length > 0) {
        const { depth, lead } = deepest(ovals, px, py);
        // Halfway between two landmasses there is always open sea.
        const apart = 0.6 * lead;
        const extra = Math.max(channel[i], -0.6 * between);
        own = Math.min(own, depth, apart - between - extra);
        top = Math.min(top, apart - atLeast - 0.6 * Math.max(0, extra));
      }
      ceiling[i] = top;
      crust[i] = own + bays[i];
      // The coast bends away from the edge of the map before it gets there.
      if (guard < 0.06) {
        crust[i] -= 0.015 * (0.06 / Math.max(guard, 0.004) - 1);
      }
    }
  }
  return { crust, ceiling };
}

/** Depth in the deepest oval, and its lead over any other landmass's. */
function deepest(
  ovals: readonly Oval[],
  x: number,
  y: number,
): { depth: number; lead: number } {
  let first = -Infinity;
  let second = -Infinity;
  let of = -1;
  for (const o of ovals) {
    const d = depthIn(o, x, y);
    if (o.of === of) {
      if (d > first) first = d;
    } else if (d > first) {
      second = first;
      first = d;
      of = o.of;
    } else if (d > second) second = d;
  }
  return { depth: first, lead: first - second };
}

/** Distance from the open sea along the map's edges, corners rounded. */
function edgeDistance(
  W: number,
  H: number,
  rng: PseudoRandom,
): (x: number, y: number) => number {
  const [left, top, right, bottom] = [0, 0, 0, 0].map(() =>
    rng.nextFloat(0.02, 0.07),
  );
  const ROUND = 0.26;
  return (x, y) => {
    const ex = Math.min(x - left, W - right - x);
    const ey = Math.min(y - top, H - bottom - y);
    const cx = Math.max(0, ROUND - ex);
    const cy = Math.max(0, ROUND - ey);
    if (cx === 0 && cy === 0) return Math.min(ex, ey);
    return ROUND - Math.sqrt(cx * cx + cy * cy);
  };
}

function continents(rng: PseudoRandom, W: number, H: number): Oval[] {
  const layout = CONTINENTS[rng.nextInt(0, CONTINENTS.length)];
  const flipX = rng.chance(2);
  const flipY = rng.chance(2);
  return layout.flatMap(([x, y, long, wide], of) => {
    const size = rng.nextFloat(1, 1.3);
    const main: Oval = {
      x: (flipX ? 1 - x : x) * W + rng.nextFloat(-0.06, 0.06),
      y: (flipY ? 1 - y : y) * H + rng.nextFloat(-0.05, 0.05),
      d: randomHeading(rng),
      long: long * size,
      wide: wide * size,
      of,
    };
    return [main, lobe(main, rng)];
  });
}

/** A smaller oval that sticks out of one, so that no coast is an ellipse. */
function lobe(o: Oval, rng: PseudoRandom): Oval {
  const out = randomHeading(rng);
  const size = 0.5 * (o.long + o.wide);
  const far = size * rng.nextFloat(0.55, 0.95);
  const long = size * rng.nextFloat(0.5, 0.85);
  return {
    x: o.x + out.x * far,
    y: o.y + out.y * far,
    d: turn(out, rng.nextFloat(-0.5, 0.5)),
    long,
    wide: long * rng.nextFloat(0.45, 0.8),
    of: o.of,
  };
}

/** Islands of many sizes, their long axes turning slowly across the map. */
function archipelago(
  rng: PseudoRandom,
  W: number,
  H: number,
  grain: number,
): Oval[] {
  const mains: Oval[] = [];
  const out: Oval[] = [];
  const along = randomHeading(rng);
  for (let tries = 0; tries < 1500 && mains.length < 38; tries++) {
    const n = mains.length;
    const size =
      n < 4
        ? rng.nextFloat(0.095, 0.13)
        : n < 14
          ? rng.nextFloat(0.06, 0.095)
          : rng.nextFloat(0.022, 0.048);
    const stretch = Math.sqrt(rng.nextFloat(1.1, 2.6));
    const x = rng.nextFloat(0.08, W - 0.08);
    const y = rng.nextFloat(0.08, H - 0.08);
    const clear = mains.every((o) => {
      const dx = x - o.x;
      const dy = y - o.y;
      const room = size + 0.5 * (o.long + o.wide) + 0.045;
      return dx * dx + dy * dy >= room * room;
    });
    if (!clear) continue;
    const bend = 0.6 * noiseAt(grain, 1.3 * x, 1.3 * y);
    const main: Oval = {
      x,
      y,
      d: turn(along, clamp(bend + rng.nextFloat(-0.2, 0.2), -0.9, 0.9)),
      long: size * stretch,
      wide: size / stretch,
      of: n,
    };
    mains.push(main);
    out.push(main);
    if (n < 14) out.push(lobe(main, rng));
    if (n < 6) out.push(lobe(main, rng));
  }
  return out;
}

function inlandSea(rng: PseudoRandom, W: number, H: number): Oval {
  return {
    x: W / 2 + rng.nextFloat(-0.05, 0.05),
    y: H / 2 + rng.nextFloat(-0.04, 0.04),
    d: normalize(1, rng.nextFloat(-0.35, 0.35)),
    long: rng.nextFloat(0.26, 0.32),
    wide: rng.nextFloat(0.12, 0.15),
    of: 0,
  };
}

/**
 * Distance in units from the two or three straits that join the inland sea to
 * the ocean, well apart from each other.
 */
function straitDistance(
  w: number,
  h: number,
  unit: number,
  seed: number,
): Float32Array {
  const rng = new PseudoRandom(subSeed(seed, USE.straits));
  const out = new Float32Array(w * h).fill(1);
  const count = rng.nextInt(2, 4);
  let d = randomHeading(rng);
  for (let s = 0; s < count; s++) {
    const points: Point[] = [];
    let x = w / 2;
    let y = h / 2;
    let curve = 0;
    let head = d;
    while (x > 0 && y > 0 && x < w && y < h) {
      const wave = noiseAt(subSeed(seed, USE.narrows), points.length / 8, s);
      const wide = 0.017 + 0.03 * Math.max(0, wave);
      points.push({ x, y, r: wide * unit, v: 1 });
      curve = 0.8 * curve + rng.nextFloat(-0.05, 0.05);
      head = turn(head, curve);
      x += 2 * head.x;
      y += 2 * head.y;
    }
    eachNear(points, 0.3 * unit, w, h, (c, dist, _along, r) => {
      out[c] = Math.min(out[c], (dist - r) / unit);
    });
    // A half or a third of the way round, give or take.
    d = turn(d, count === 2 ? 2.4 : 1.73);
    d = turn(d, rng.nextFloat(-0.25, 0.25));
  }
  return out;
}
