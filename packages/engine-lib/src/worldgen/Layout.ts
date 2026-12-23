import { WorldKind } from "@openfront/engine-api/Schemas";
import { PseudoRandom } from "../PseudoRandom";
import { findBodies } from "./Bodies";
import { nearestBodies, pathBack } from "./Bridges";
import {
  blur,
  clamp,
  distanceTo,
  quantile,
  sample,
  smoothstep,
} from "./Grids";
import { fbm, noiseAt, subSeed } from "./Noise";
import {
  eachNear,
  Heading,
  normalize,
  Point,
  randomHeading,
  Spot,
  turn,
} from "./Strokes";

/** The world before its rivers, one cell per 8 x 8 tiles. */
export interface Plan {
  w: number;
  h: number;
  /** Cells to the side of a square as large as the map. */
  unit: number;
  /** About the distance to the coast in units, positive on land. */
  crust: Float32Array;
  /** How fast the ground rises, 1 on the crest of a great range. */
  uplift: Float32Array;
  /** Where the coast has sunk (positive) or risen from the sea. */
  sunk: Float32Array;
  /** The crust is never above this: below 0 there is sea by design. */
  ceiling: Float32Array;
}

export interface Style {
  /** Share of the map that ends up land. */
  land: number;
  gulfs: number;
  capes: number;
  /** Groups of islands off the coasts. */
  isles: number;
  coastRanges: number;
  innerRanges: number;
  /** How much of the land is worn upland, 0 to 1. */
  massifs: number;
  /** Lakes in river valleys, besides those the sea leaves behind. */
  lakes: number;
  /** Shares of the land below the highlands, and below the mountains. */
  plains: number;
  hills: number;
}

export const STYLE: Record<WorldKind, Style> = {
  continents: {
    land: 0.435,
    gulfs: 5,
    capes: 5,
    isles: 6,
    coastRanges: 4,
    innerRanges: 3,
    massifs: 0.45,
    lakes: 5,
    plains: 0.65,
    hills: 0.89,
  },
  pangaea: {
    land: 0.43,
    gulfs: 7,
    capes: 5,
    isles: 6,
    coastRanges: 3,
    innerRanges: 4,
    massifs: 0.45,
    lakes: 6,
    plains: 0.65,
    hills: 0.89,
  },
  archipelago: {
    land: 0.305,
    gulfs: 0,
    capes: 0,
    isles: 7,
    coastRanges: 0,
    innerRanges: 16,
    massifs: 0.4,
    lakes: 3,
    plains: 0.65,
    hills: 0.89,
  },
  inland_sea: {
    land: 0.44,
    gulfs: 3,
    capes: 3,
    isles: 5,
    coastRanges: 4,
    innerRanges: 2,
    massifs: 0.45,
    lakes: 4,
    plains: 0.65,
    hills: 0.89,
  },
  highlands: {
    land: 0.53,
    gulfs: 7,
    capes: 2,
    isles: 4,
    coastRanges: 4,
    innerRanges: 8,
    massifs: 0.7,
    lakes: 12,
    plains: 0.5,
    hills: 0.84,
  },
};

/** Noise uses, so each draws from its own part of the seed. */
const USE = {
  warpX: 1,
  warpY: 2,
  coast: 3,
  massif: 4,
  crest: 5,
  fold: 6,
  sunk: 7,
  gap: 8,
  rim: 9,
  shape: 10,
  sides: 11,
};

/** Land before the sea rises over the valley mouths, against after. */
const DROWNED = 1.08;

export function planWorld(
  kind: WorldKind,
  w: number,
  h: number,
  seed: number,
): Plan {
  return new Planner(kind, w, h, seed).plan();
}

/** An ellipse of land: center, long axis, half-lengths, all in units. */
interface Oval extends Spot {
  d: Heading;
  long: number;
  wide: number;
  /** Ovals of one landmass share it; between others there is sea. */
  of: number;
}

/** How deep inside the oval a place is, in units. */
function depthIn(o: Oval, x: number, y: number): number {
  const dx = x - o.x;
  const dy = y - o.y;
  const u = (dx * o.d.x + dy * o.d.y) / o.long;
  const v = (dy * o.d.x - dx * o.d.y) / o.wide;
  return (1 - Math.sqrt(u * u + v * v)) * 0.5 * (o.wide + o.long);
}

class Planner {
  private readonly rng: PseudoRandom;
  private readonly style: Style;
  private readonly unit: number;
  /** The map's size in units. */
  private readonly W: number;
  private readonly H: number;
  private readonly crust: Float32Array;
  private readonly uplift: Float32Array;
  /** Straits, and the sea along the map's edge. */
  private readonly ceiling: Float32Array;
  /** Distance to the smoothed coast in cells, positive inland. */
  private inland: Float32Array;
  /** Open sea along the left, top, right and bottom edges, in units. */
  private readonly margins: number[];

  constructor(
    private readonly kind: WorldKind,
    private readonly w: number,
    private readonly h: number,
    private readonly seed: number,
  ) {
    this.rng = new PseudoRandom(subSeed(seed, 100));
    this.style = STYLE[kind];
    this.unit = Math.sqrt(w * h);
    this.W = w / this.unit;
    this.H = h / this.unit;
    this.crust = new Float32Array(w * h);
    this.uplift = new Float32Array(w * h);
    this.ceiling = new Float32Array(w * h);
    const sides = new PseudoRandom(subSeed(seed, USE.sides));
    this.margins = [0, 0, 0, 0].map(() => sides.nextFloat(0.03, 0.085));
  }

  plan(): Plan {
    const { w, h, unit, seed, crust, uplift, style } = this;
    this.shape();
    this.level();
    this.measure();
    this.cutGulfs();
    this.growCapes();
    this.scatterIsles();
    this.level();
    if (this.kind === "pangaea" || this.kind === "highlands") {
      this.join();
      this.level();
    }
    this.measure();
    this.raiseRanges();
    this.raiseMassifs(style.massifs);
    const sunk = fbm(w, h, 0.4 * unit, 1, 3, 0.5, subSeed(seed, USE.sunk));
    return { w, h, unit, crust, uplift, sunk, ceiling: this.ceiling };
  }

  /** Distance in units from the sea along the map's edge, corners rounded. */
  private edge(x: number, y: number): number {
    const [left, top, right, bottom] = this.margins;
    const ex = Math.min(x - left, this.W - right - x);
    const ey = Math.min(y - top, this.H - bottom - y);
    const round = 0.26;
    const cx = Math.max(0, round - ex);
    const cy = Math.max(0, round - ey);
    if (cx === 0 && cy === 0) return Math.min(ex, ey);
    return round - Math.sqrt(cx * cx + cy * cy);
  }

  /** The outline of the continents, before gulfs and peninsulas. */
  private shape(): void {
    const { w, h, unit, seed, crust, ceiling, kind } = this;
    const isles = kind === "archipelago";
    const wave = (isles ? 0.3 : 0.62) * unit;
    const warp = isles ? 0.062 : 0.1;
    const warpX = fbm(w, h, wave, warp, 5, 0.5, subSeed(seed, USE.warpX));
    const warpY = fbm(w, h, wave, warp, 5, 0.5, subSeed(seed, USE.warpY));
    const bays = (isles ? 0.26 : 0.5) * unit;
    const deep = isles ? 0.075 : 0.15;
    const coast = fbm(w, h, bays, deep, 6, 0.5, subSeed(seed, USE.coast));
    const gap = fbm(w, h, 0.4 * unit, 0.045, 3, 0.5, subSeed(seed, USE.gap));
    const rim = fbm(w, h, 0.36 * unit, 0.045, 4, 0.5, subSeed(seed, USE.rim));
    const ovals = this.ovals();
    const sea = kind === "inland_sea" ? ovals[0] : null;
    const straits = sea === null ? null : this.straits();
    // Half the width of the sea between landmasses, usually and at least. A
    // strait needs some width in tiles too, or small maps would lose theirs.
    const between = isles ? 0.022 : 0.055;
    const atLeast = isles ? 0.005 + 1.3 / unit : 0.012 + 2 / unit;
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        const X = (x + 0.5) / unit;
        const Y = (y + 0.5) / unit;
        const px = X + warpX[i];
        const py = Y + warpY[i];
        // Bays and headlands even where the map's edge bounds the land.
        const guard = this.edge(X, Y) + rim[i];
        const frame = Math.min(X, Y, this.W - X, this.H - Y) - 0.022;
        let top = Math.min(guard, frame);
        let own = Math.min(this.edge(px, py) - 0.02, 0.2);
        if (sea !== null && straits !== null) {
          own = Math.min(own, -depthIn(sea, px, py), straits[i] - 0.01);
          top = Math.min(top, straits[i]);
        } else if (ovals.length > 0) {
          let d1 = -Infinity;
          let d2 = -Infinity;
          let of = -1;
          for (const o of ovals) {
            const d = depthIn(o, px, py);
            if (o.of === of) {
              if (d > d1) d1 = d;
            } else if (d > d1) {
              d2 = d1;
              d1 = d;
              of = o.of;
            } else if (d > d2) d2 = d;
          }
          // Halfway between two landmasses there is always open sea.
          const apart = 0.6 * (d1 - d2);
          const wide = Math.max(gap[i], -between * 0.6);
          own = Math.min(own, d1, apart - between - wide);
          top = Math.min(top, apart - atLeast - 0.6 * Math.max(0, wide));
        }
        ceiling[i] = top;
        crust[i] = own + coast[i];
        // The coast bends away from the edge of the map before it gets there.
        if (guard < 0.06) {
          crust[i] -= 0.015 * (0.06 / Math.max(guard, 0.004) - 1);
        }
      }
    }
  }

  private ovals(): Oval[] {
    const { W, H, kind } = this;
    const rng = new PseudoRandom(subSeed(this.seed, USE.shape));
    if (kind === "continents") {
      const layouts: [number, number, number, number][][] = [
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
      const layout = layouts[rng.nextInt(0, layouts.length)];
      const flipX = rng.chance(2);
      const flipY = rng.chance(2);
      return layout.flatMap(([x, y, long, wide], of) => {
        const size = rng.nextFloat(0.85, 1.15);
        const main: Oval = {
          x: (flipX ? 1 - x : x) * W + rng.nextFloat(-0.06, 0.06),
          y: (flipY ? 1 - y : y) * H + rng.nextFloat(-0.05, 0.05),
          d: randomHeading(rng),
          long: long * size,
          wide: wide * size,
          of,
        };
        return [main, this.lobe(main, rng)];
      });
    }
    if (kind === "inland_sea") {
      return [
        {
          x: W / 2 + rng.nextFloat(-0.05, 0.05),
          y: H / 2 + rng.nextFloat(-0.04, 0.04),
          d: normalize(1, rng.nextFloat(-0.35, 0.35)),
          long: rng.nextFloat(0.28, 0.34),
          wide: rng.nextFloat(0.13, 0.165),
          of: 0,
        },
      ];
    }
    if (kind === "archipelago") return this.archipelago(rng);
    return [];
  }

  /** A smaller oval that sticks out of one, so that no coast is an ellipse. */
  private lobe(o: Oval, rng: PseudoRandom): Oval {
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
  private archipelago(rng: PseudoRandom): Oval[] {
    const { W, H } = this;
    const mains: Oval[] = [];
    const out: Oval[] = [];
    const grain = randomHeading(rng);
    for (let tries = 0; tries < 1500 && mains.length < 38; tries++) {
      const n = mains.length;
      const size =
        n < 4
          ? rng.nextFloat(0.085, 0.115)
          : n < 14
            ? rng.nextFloat(0.05, 0.08)
            : rng.nextFloat(0.018, 0.042);
      const stretch = rng.nextFloat(1.1, 2.6);
      const wide = size / Math.sqrt(stretch);
      const long = size * Math.sqrt(stretch);
      const x = rng.nextFloat(0.08, W - 0.08);
      const y = rng.nextFloat(0.08, H - 0.08);
      const clear = mains.every((o) => {
        const dx = x - o.x;
        const dy = y - o.y;
        const room = size + 0.5 * (o.long + o.wide) + 0.06;
        return dx * dx + dy * dy >= room * room;
      });
      if (!clear) continue;
      const bend = 0.6 * noiseAt(this.seed + 11, 1.3 * x, 1.3 * y);
      const d = turn(grain, clamp(bend + rng.nextFloat(-0.2, 0.2), -0.9, 0.9));
      const main: Oval = { x, y, d, long, wide, of: n };
      mains.push(main);
      out.push(main);
      if (n < 14) out.push(this.lobe(main, rng));
      if (n < 6) out.push(this.lobe(main, rng));
    }
    return out;
  }

  /** Shifts the crust so the right share of the map is above 0. */
  private level(): void {
    const { crust, ceiling } = this;
    for (let i = 0; i < crust.length; i++) {
      if (crust[i] > ceiling[i]) crust[i] = ceiling[i];
    }
    const sea = quantile(crust, 1 - this.style.land * DROWNED);
    for (let i = 0; i < crust.length; i++) {
      crust[i] = Math.min(crust[i] - sea, ceiling[i]);
    }
  }

  private measure(): void {
    const { w, h, unit, crust } = this;
    const n = w * h;
    const soft = new Float32Array(n);
    for (let i = 0; i < n; i++) soft[i] = crust[i] > 0 ? 1 : 0;
    const r = (this.kind === "archipelago" ? 0.01 : 0.022) * unit;
    blur(soft, w, h, Math.max(1, Math.round(r)), 2);
    const mask = new Uint8Array(n);
    for (let i = 0; i < n; i++) mask[i] = soft[i] > 0.5 ? 1 : 0;
    const inside = distanceTo(mask, 0, w, h);
    const outside = distanceTo(mask, 1, w, h);
    for (let i = 0; i < n; i++) inside[i] -= outside[i];
    blur(inside, w, h, 1, 2);
    this.inland = inside;
  }

  private at(g: Float32Array, x: number, y: number): number {
    return sample(g, this.w, this.h, x - 0.5, y - 0.5);
  }

  /** Points inland. */
  private slope(x: number, y: number): Heading {
    const g = this.inland;
    return normalize(
      this.at(g, x + 2, y) - this.at(g, x - 2, y),
      this.at(g, x, y + 2) - this.at(g, x, y - 2),
    );
  }

  private inMap(p: Spot): boolean {
    const m = 0.06 * this.unit;
    return p.x > m && p.y > m && p.x < this.w - m && p.y < this.h - m;
  }

  /** From `x, y` along `d`, the first place `depth` cells from the coast. */
  private shoreAlong(p: Spot, d: Heading, depth: number): Spot | null {
    let { x, y } = p;
    for (let s = 0; s < 2 * this.unit; s++) {
      if (x < 2 || y < 2 || x > this.w - 2 || y > this.h - 2) return null;
      if (this.at(this.inland, x, y) < depth) return { x, y };
      x += d.x;
      y += d.y;
    }
    return null;
  }

  /** A line that keeps `depth` cells from the coast, `length` cells long. */
  private alongCoast(from: Spot, depth: number, length: number): Spot[] {
    const STEP = 2;
    const half = (side: number) => {
      const out: Spot[] = [];
      let { x, y } = from;
      const s = this.slope(x, y);
      let head: Heading = { x: -s.y * side, y: s.x * side };
      const first = head;
      for (let done = 0; done < length / 2; done += STEP) {
        const g = this.slope(x, y);
        const along = -g.y * head.x + g.x * head.y >= 0 ? 1 : -1;
        const off = clamp((depth - this.at(this.inland, x, y)) / 6, -0.8, 0.8);
        head = normalize(
          head.x * 5 - g.y * along + g.x * off,
          head.y * 5 + g.x * along + g.y * off,
        );
        // A range doesn't curl up around a bay or an island.
        if (head.x * first.x + head.y * first.y < -0.1) break;
        x += head.x * STEP;
        y += head.y * STEP;
        if (!this.inMap({ x, y })) break;
        out.push({ x, y });
      }
      return out;
    };
    return [...half(-1).reverse(), from, ...half(1)];
  }

  /** A line that wanders from a place, starting towards `d`. */
  private wander(p: Spot, d: Heading, length: number, bend: number): Spot[] {
    const STEP = 2;
    const out = [p];
    const first = d;
    let { x, y } = p;
    let curve = 0;
    for (let done = 0; done < length; done += STEP) {
      curve = 0.85 * curve + this.rng.nextFloat(-bend, bend);
      d = turn(d, curve);
      if (d.x * first.x + d.y * first.y < 0.2) break;
      x += d.x * STEP;
      y += d.y * STEP;
      if (!this.inMap({ x, y })) break;
      out.push({ x, y });
    }
    return out;
  }

  /** A random place at least `depth` units inland (or, negative, at sea). */
  private place(depth: number): Spot | null {
    const { rng, unit, W, H } = this;
    for (let tries = 0; tries < 40; tries++) {
      const x = rng.nextFloat(0.09, W - 0.09) * unit;
      const y = rng.nextFloat(0.09, H - 0.09) * unit;
      const d = this.at(this.inland, x, y) / unit;
      if (depth >= 0 ? d >= depth : d <= depth) return { x, y };
    }
    return null;
  }

  /**
   * Distance in units to the nearest of the two or three straits between the
   * inland sea and the ocean.
   */
  private straits(): Float32Array {
    const { rng, w, h, unit } = this;
    const out = new Float32Array(w * h).fill(1);
    const count = rng.nextInt(2, 4);
    let d = randomHeading(rng);
    for (let s = 0; s < count; s++) {
      const pts: Point[] = [];
      let x = w / 2;
      let y = h / 2;
      let curve = 0;
      let head = d;
      while (x > 0 && y > 0 && x < w && y < h) {
        const wave = noiseAt(this.seed + s, pts.length / 8, 0.5);
        const wide = 0.017 + 0.03 * Math.max(0, wave);
        pts.push({ x, y, r: wide * unit, v: 1 });
        curve = 0.8 * curve + rng.nextFloat(-0.05, 0.05);
        head = turn(head, curve);
        x += 2 * head.x;
        y += 2 * head.y;
      }
      eachNear(pts, 0.3 * unit, w, h, (c, dist, _along, r) => {
        out[c] = Math.min(out[c], (dist - r) / unit);
      });
      // Thirds or halves of a turn, give or take.
      d = turn(d, count === 2 ? 2.4 : 1.73);
      d = turn(d, rng.nextFloat(-0.25, 0.25));
    }
    return out;
  }

  private cutGulfs(): void {
    const { rng, unit, w, h, crust } = this;
    for (let g = 0; g < this.style.gulfs; g++) {
      const p = this.place(0.03);
      if (p === null) continue;
      const d = randomHeading(rng);
      const mouth = this.shoreAlong(p, d, -0.012 * unit);
      if (mouth === null) continue;
      const length = rng.nextFloat(0.14, 0.34) * unit;
      const width = rng.nextFloat(0.02, 0.055) * unit;
      const back = turn({ x: -d.x, y: -d.y }, rng.nextFloat(-0.35, 0.35));
      const line = this.wander(mouth, back, length, 0.05);
      const pts = line.map((q, i) => ({
        x: q.x,
        y: q.y,
        r: width * (1 - (0.85 * i) / line.length),
        v: 1,
      }));
      eachNear(pts, 0.14 * unit, w, h, (c, dist, along, r) => {
        const wave = 0.02 * noiseAt(this.seed + g, along / 7, dist / 7);
        const e = (dist - r) / unit + wave;
        if (e < crust[c]) crust[c] = e;
      });
    }
  }

  /** Peninsulas, some running on as a chain of islands. */
  private growCapes(): void {
    const { rng, unit, w, h, crust } = this;
    for (let g = 0; g < this.style.capes; g++) {
      const p = this.place(0.02);
      if (p === null) continue;
      const root = this.shoreAlong(p, randomHeading(rng), 0.02 * unit);
      if (root === null) continue;
      const s = this.slope(root.x, root.y);
      const out = turn({ x: -s.x, y: -s.y }, rng.nextFloat(-0.4, 0.4));
      const length = rng.nextFloat(0.12, 0.3) * unit;
      const width = rng.nextFloat(0.022, 0.045) * unit;
      const line = this.wander(root, out, length, 0.06);
      const chain = rng.chance(2);
      const pts = line.map((q, i) => ({
        x: q.x,
        y: q.y,
        r: width * (1 - (0.55 * i) / line.length),
        v: i / line.length,
      }));
      eachNear(pts, 0.1 * unit, w, h, (c, dist, along, r, v) => {
        const wave = noiseAt(this.seed + 90 + g, along / 6, 0.5);
        const cut = chain && v > 0.45 ? 0.05 * wave - 0.012 : 0.012 * wave;
        const e = (r - dist) / unit + cut;
        if (e > crust[c]) crust[c] = e;
      });
    }
  }

  /** Islands on their own and in arcs. */
  private scatterIsles(): void {
    const { rng, unit, w, h, crust } = this;
    for (let g = 0; g < this.style.isles; g++) {
      const p = this.place(-0.045);
      if (p === null) continue;
      const arc = rng.chance(2);
      const count = arc ? rng.nextInt(3, 7) : rng.nextInt(1, 3);
      const line = this.wander(p, randomHeading(rng), count * 0.07 * unit, 0.05);
      const stride = Math.max(1, Math.floor(line.length / count));
      for (let k = 0; k * stride < line.length && k < count; k++) {
        const q = line[k * stride];
        if (this.at(this.inland, q.x, q.y) > -0.03 * unit) continue;
        const wide = rng.nextFloat(0.012, 0.028) * (arc ? 0.9 : 1.4);
        const next = line[Math.min(line.length - 1, k * stride + 2)];
        const o: Oval = {
          x: q.x / unit + rng.nextFloat(-0.012, 0.012),
          y: q.y / unit + rng.nextFloat(-0.012, 0.012),
          d: normalize(next.x - q.x + 0.001, next.y - q.y),
          long: wide * rng.nextFloat(1.2, 2.2),
          wide,
          of: 0,
        };
        const reach = o.long * 2;
        const x1 = Math.min(w, (o.x + reach) * unit);
        const y1 = Math.min(h, (o.y + reach) * unit);
        for (let y = Math.max(0, Math.floor((o.y - reach) * unit)); y < y1; y++) {
          for (let x = Math.max(0, Math.floor((o.x - reach) * unit)); x < x1; x++) {
            const c = y * w + x;
            const wave = 0.014 * noiseAt(this.seed + 40, x / 5, y / 5);
            const e = depthIn(o, (x + 0.5) / unit, (y + 0.5) / unit) + wave;
            if (e > crust[c]) crust[c] = e;
          }
        }
      }
    }
  }

  /** Broad necks of land to every landmass that isn't just an island. */
  private join(): void {
    const { w, h, unit, crust, ceiling } = this;
    const n = w * h;
    const mask = new Uint8Array(n);
    let land = 0;
    for (let i = 0; i < n; i++) {
      if (crust[i] > 0) {
        mask[i] = 1;
        land++;
      }
    }
    const bodies = findBodies(mask, w, h);
    const big = Uint8Array.from(bodies.size, (s, b) =>
      bodies.land[b] === 1 && s > 0.015 * land ? 1 : 0,
    );
    const near = nearestBodies(bodies, big, w, h);
    for (const link of near.links) {
      if (!near.join(link.a, link.b)) continue;
      const path = pathBack(near, link);
      const pts: Point[] = path.map((c) => ({
        x: (c % w) + 0.5,
        y: Math.floor(c / w) + 0.5,
        r: 0.032 * unit,
        v: 1,
      }));
      eachNear(pts, 0.1 * unit, w, h, (c, dist, along, r) => {
        const wave = 0.012 * noiseAt(this.seed + 70, along / 6, dist / 6);
        const e = Math.min((r - dist) / unit + wave, ceiling[c]);
        if (e > crust[c]) crust[c] = e;
      });
    }
  }

  private raiseRanges(): void {
    const { w, h, unit, seed, uplift, rng, kind, style } = this;
    const core = 3 + 0.035 * unit;
    const crest = fbm(w, h, 0.16 * unit, 0.6, 3, 0.5, subSeed(seed, USE.crest));
    const fold = subSeed(seed, USE.fold);
    let ranges = 0;
    const raise = (line: Spot[], height: number, wide: number) => {
      const n = line.length;
      if (n < 4) return;
      const id = ranges++ * 37;
      const pts: Point[] = line.map((p, i) => {
        const t = Math.min(i, n - 1 - i) / Math.min(n / 2, 0.1 * unit);
        const taper = smoothstep(0, 1, t);
        return {
          x: p.x,
          y: p.y,
          r: core * wide * (0.45 + 0.55 * taper),
          v: height * (0.35 + 0.65 * taper),
        };
      });
      const reach = core * wide * 2.2;
      eachNear(pts, reach, w, h, (c, dist, along, r, v, side) => {
        const d = dist / (r * clamp(1 + 0.7 * crest[c], 0.5, 1.6));
        const body = 1 - smoothstep(0.45, 1.05, d);
        const s = 1 - d / 2.2;
        const skirt = s > 0 ? 0.22 * s * s : 0;
        // Folds: crests side by side along the range, high valleys between.
        const f = noiseAt(
          fold,
          id + along / (3.2 * core),
          (side * dist) / (0.62 * core),
        );
        const u = v * (body * clamp(0.62 + 0.75 * f, 0.12, 1.25) + skirt);
        if (u > uplift[c]) uplift[c] = u;
      });
    };
    for (let k = 0; k < style.coastRanges; k++) {
      for (let tries = 0; tries < 30; tries++) {
        const p = this.place(0.06);
        if (p === null) break;
        const depth = rng.nextFloat(0.045, 0.085) * unit;
        const from = this.shoreAlong(p, randomHeading(rng), depth);
        if (from === null || this.at(uplift, from.x, from.y) > 0.05) continue;
        raise(
          this.alongCoast(from, depth, rng.nextFloat(0.3, 0.6) * unit),
          rng.nextFloat(0.75, 1),
          rng.nextFloat(0.8, 1.25),
        );
        break;
      }
    }
    const small = kind === "archipelago";
    for (let k = 0; k < style.innerRanges; k++) {
      for (let tries = 0; tries < 30; tries++) {
        const p = this.place(small ? 0.03 : 0.08);
        if (p === null) break;
        if (this.at(uplift, p.x, p.y) > 0.05) continue;
        const d = randomHeading(rng);
        const length = small
          ? rng.nextFloat(0.06, 0.16)
          : rng.nextFloat(0.2, 0.42);
        const a = this.wander(p, d, (length * unit) / 2, 0.05);
        const b = this.wander(
          p,
          { x: -d.x, y: -d.y },
          (length * unit) / 2,
          0.05,
        );
        raise(
          [...b.reverse(), ...a.slice(1)],
          rng.nextFloat(0.5, 0.95),
          rng.nextFloat(0.6, 1) * (small ? 0.6 : 1),
        );
        break;
      }
    }
  }

  /** Old, worn uplands over `share` of the land. */
  private raiseMassifs(share: number): void {
    const { w, h, unit, seed, uplift, crust, ceiling } = this;
    const massif = fbm(w, h, 0.3 * unit, 1, 4, 0.5, subSeed(seed, USE.massif));
    for (let i = 0; i < w * h; i++) {
      const m = smoothstep(0.5 - share, 1 - share, massif[i]);
      uplift[i] = Math.max(uplift[i], 0.16 * m);
      // Ranges stand up out of shallow seas as islands.
      crust[i] = Math.min(crust[i] + 0.03 * uplift[i], ceiling[i]);
    }
  }
}
