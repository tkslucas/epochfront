import type { WorldKind } from "@openfront/engine-api/Schemas";
import { PseudoRandom } from "../PseudoRandom";
import { findBodies } from "./Bodies";
import { nearestBodies, pathBack } from "./Bridges";
import { blur, clamp, distanceTo, quantile, sample, smoothstep } from "./Grids";
import { fbm, noiseAt, subSeed } from "./Noise";
import { depthIn, drawOutline, type Oval } from "./Outline";
import {
  eachNear,
  type Heading,
  normalize,
  type Point,
  randomHeading,
  type Spot,
  turn,
} from "./Strokes";
import { STYLE, type Style } from "./Style";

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
  /** Below 0 there is sea by design: straits, and the map's edge. */
  ceiling: Float32Array;
}

const USE = {
  plan: 1,
  gulfs: 2,
  capes: 3,
  isles: 4,
  necks: 5,
  crest: 6,
  folds: 7,
  massifs: 8,
  sunk: 9,
};

/** Land before the sea rises over the valley mouths, against after. */
const DROWNED = 1.08;
/** Cells between the points of a line. */
const STEP = 2;

export function planWorld(
  kind: WorldKind,
  w: number,
  h: number,
  seed: number,
): Plan {
  return new Planner(kind, w, h, seed).plan();
}

/** A line of mountains yet to rise. */
interface Range {
  line: Spot[];
  /** Against a great range's 1. */
  height: number;
  wide: number;
}

class Planner {
  private readonly rng: PseudoRandom;
  private readonly style: Style;
  private readonly unit: number;
  private readonly crust: Float32Array;
  private readonly ceiling: Float32Array;
  private readonly uplift: Float32Array;
  /** Distance to the smoothed coast in cells, positive inland. */
  private inland: Float32Array;
  /** Ranges that came with a peninsula or an island. */
  private readonly spines: Range[] = [];

  constructor(
    private readonly kind: WorldKind,
    private readonly w: number,
    private readonly h: number,
    private readonly seed: number,
  ) {
    this.rng = new PseudoRandom(subSeed(seed, USE.plan));
    this.style = STYLE[kind];
    this.unit = Math.sqrt(w * h);
    const { crust, ceiling } = drawOutline(kind, w, h, this.unit, seed);
    this.crust = crust;
    this.ceiling = ceiling;
    this.uplift = new Float32Array(w * h);
  }

  plan(): Plan {
    const { w, h, unit, crust, uplift, ceiling } = this;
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
    this.raiseMassifs();
    const sunk = this.noise(USE.sunk, 0.4, 1, 3);
    return { w, h, unit, crust, uplift, sunk, ceiling };
  }

  /** Octaves of noise with a wavelength in units. */
  private noise(
    use: number,
    period: number,
    amplitude: number,
    octaves: number,
  ): Float32Array {
    const { w, h, unit, seed } = this;
    const own = subSeed(seed, use);
    return fbm(w, h, period * unit, amplitude, octaves, 0.5, own);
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

  private at(g: Float32Array, p: Spot): number {
    return sample(g, this.w, this.h, p.x - 0.5, p.y - 0.5);
  }

  /** Points inland. */
  private slope({ x, y }: Spot): Heading {
    const g = this.inland;
    return normalize(
      this.at(g, { x: x + 2, y }) - this.at(g, { x: x - 2, y }),
      this.at(g, { x, y: y + 2 }) - this.at(g, { x, y: y - 2 }),
    );
  }

  private inMap(p: Spot): boolean {
    const m = 0.06 * this.unit;
    return p.x > m && p.y > m && p.x < this.w - m && p.y < this.h - m;
  }

  /** A random place at least `depth` units inland (or, negative, at sea). */
  private place(depth: number): Spot | null {
    const { rng, unit, w, h } = this;
    const edge = 0.09 * unit;
    for (let tries = 0; tries < 40; tries++) {
      const p = {
        x: rng.nextFloat(edge, w - edge),
        y: rng.nextFloat(edge, h - edge),
      };
      const d = this.at(this.inland, p) / unit;
      if (depth >= 0 ? d >= depth : d <= depth) return p;
    }
    return null;
  }

  /** From a place along `d`, the first one `depth` units from the coast. */
  private towardsCoast(from: Spot, d: Heading, depth: number): Spot | null {
    let { x, y } = from;
    for (let s = 0; s < 2 * this.unit; s++) {
      if (x < 2 || y < 2 || x > this.w - 2 || y > this.h - 2) return null;
      if (this.at(this.inland, { x, y }) < depth * this.unit) return { x, y };
      x += d.x;
      y += d.y;
    }
    return null;
  }

  /** A line that keeps `depth` units from the coast. */
  private alongCoast(from: Spot, depth: number, length: number): Spot[] {
    const { unit } = this;
    const half = (side: number) => {
      const out: Spot[] = [];
      let p = from;
      const s = this.slope(p);
      const first: Heading = { x: -s.y * side, y: s.x * side };
      let head = first;
      for (let done = 0; done < (length * unit) / 2; done += STEP) {
        const g = this.slope(p);
        const along = -g.y * head.x + g.x * head.y >= 0 ? 1 : -1;
        const off = (depth * unit - this.at(this.inland, p)) / 6;
        const back = clamp(off, -0.8, 0.8);
        head = normalize(
          head.x * 5 - g.y * along + g.x * back,
          head.y * 5 + g.x * along + g.y * back,
        );
        // A range doesn't curl up around a bay or an island.
        if (head.x * first.x + head.y * first.y < -0.1) break;
        p = { x: p.x + head.x * STEP, y: p.y + head.y * STEP };
        if (!this.inMap(p)) break;
        out.push(p);
      }
      return out;
    };
    return [...half(-1).reverse(), from, ...half(1)];
  }

  /** A line that wanders off from a place, starting towards `d`. */
  private wander(from: Spot, d: Heading, length: number, bend: number): Spot[] {
    const out = [from];
    const first = d;
    let p = from;
    let curve = 0;
    for (let done = 0; done < length * this.unit; done += STEP) {
      curve = 0.85 * curve + this.rng.nextFloat(-bend, bend);
      d = turn(d, curve);
      if (d.x * first.x + d.y * first.y < 0.2) break;
      p = { x: p.x + d.x * STEP, y: p.y + d.y * STEP };
      if (!this.inMap(p)) break;
      out.push(p);
    }
    return out;
  }

  private cutGulfs(): void {
    const { rng, unit, w, h, crust } = this;
    const shoals = subSeed(this.seed, USE.gulfs);
    for (let g = 0; g < this.style.gulfs; g++) {
      const p = this.place(0.03);
      if (p === null) continue;
      const d = randomHeading(rng);
      const mouth = this.towardsCoast(p, d, -0.012);
      if (mouth === null) continue;
      const length = rng.nextFloat(0.14, 0.34);
      const width = rng.nextFloat(0.02, 0.055) * unit;
      const back = turn({ x: -d.x, y: -d.y }, rng.nextFloat(-0.35, 0.35));
      const line = this.wander(mouth, back, length, 0.05);
      const points: Point[] = line.map((q, i) => ({
        ...q,
        r: width * (1 - (0.85 * i) / line.length),
        v: 1,
      }));
      eachNear(points, 0.14 * unit, w, h, (c, dist, along, r) => {
        const wave = 0.02 * noiseAt(shoals, 50 * g + along / 7, dist / 7);
        crust[c] = Math.min(crust[c], (dist - r) / unit + wave);
      });
    }
  }

  /** Peninsulas, some running on as a chain of islands. */
  private growCapes(): void {
    const { rng, unit, w, h, crust } = this;
    const waves = subSeed(this.seed, USE.capes);
    for (let g = 0; g < this.style.capes; g++) {
      const p = this.place(0.02);
      if (p === null) continue;
      const root = this.towardsCoast(p, randomHeading(rng), 0.02);
      if (root === null) continue;
      const s = this.slope(root);
      const out = turn({ x: -s.x, y: -s.y }, rng.nextFloat(-0.4, 0.4));
      const width = rng.nextFloat(0.022, 0.045) * unit;
      const line = this.wander(root, out, rng.nextFloat(0.12, 0.3), 0.06);
      const chain = rng.chance(2);
      const points: Point[] = line.map((q, i) => ({
        ...q,
        r: width * (1 - (0.55 * i) / line.length),
        v: i / line.length,
      }));
      eachNear(points, 0.1 * unit, w, h, (c, dist, along, r, v) => {
        const wave = noiseAt(waves, 50 * g + along / 6, 0.5);
        const cut = chain && v > 0.45 ? 0.05 * wave - 0.012 : 0.012 * wave;
        crust[c] = Math.max(crust[c], (r - dist) / unit + cut);
      });
      if (rng.chance(2)) {
        const height = rng.nextFloat(0.35, 0.65);
        this.spines.push({ line, height, wide: 0.45 });
      }
    }
  }

  /** Islands on their own and in arcs. */
  private scatterIsles(): void {
    const { rng, unit } = this;
    for (let g = 0; g < this.style.isles; g++) {
      const p = this.place(-0.045);
      if (p === null) continue;
      const arc = rng.chance(2);
      const count = arc ? rng.nextInt(3, 7) : rng.nextInt(1, 3);
      const line = this.wander(p, randomHeading(rng), 0.07 * count, 0.05);
      const stride = Math.max(1, Math.floor(line.length / count));
      for (let k = 0; k < count && k * stride < line.length; k++) {
        const q = line[k * stride];
        if (this.at(this.inland, q) > -0.03 * unit) continue;
        const next = line[Math.min(line.length - 1, k * stride + 2)];
        const wide = rng.nextFloat(0.012, 0.028) * (arc ? 0.9 : 1.4);
        const isle: Oval = {
          x: q.x / unit + rng.nextFloat(-0.012, 0.012),
          y: q.y / unit + rng.nextFloat(-0.012, 0.012),
          d: normalize(next.x - q.x + 0.001, next.y - q.y),
          long: wide * rng.nextFloat(1.2, 2.2),
          wide,
          of: 0,
        };
        this.addIsle(isle);
        // The islands of an arc are the tops of a range.
        if (arc && rng.chance(2)) this.spines.push(this.crestOf(isle));
      }
    }
  }

  private addIsle(o: Oval): void {
    const { w, h, unit, crust } = this;
    const waves = subSeed(this.seed, USE.isles);
    const reach = o.long * 2;
    const x0 = Math.max(0, Math.floor((o.x - reach) * unit));
    const y0 = Math.max(0, Math.floor((o.y - reach) * unit));
    const x1 = Math.min(w, (o.x + reach) * unit);
    const y1 = Math.min(h, (o.y + reach) * unit);
    for (let y = y0; y < y1; y++) {
      for (let x = x0; x < x1; x++) {
        const c = y * w + x;
        const wave = 0.014 * noiseAt(waves, x / 5, y / 5);
        const e = depthIn(o, (x + 0.5) / unit, (y + 0.5) / unit) + wave;
        crust[c] = Math.max(crust[c], e);
      }
    }
  }

  private crestOf(o: Oval): Range {
    const { unit } = this;
    const line: Spot[] = [];
    for (let t = -0.6; t <= 0.61; t += 0.2) {
      const along = t * o.long;
      line.push({
        x: (o.x + o.d.x * along) * unit,
        y: (o.y + o.d.y * along) * unit,
      });
    }
    return { line, height: 0.6, wide: 0.3 };
  }

  /** Broad necks of land to every landmass that isn't just an island. */
  private join(): void {
    const { w, h, unit, crust, ceiling } = this;
    const mask = new Uint8Array(w * h);
    let land = 0;
    for (let i = 0; i < w * h; i++) {
      if (crust[i] <= 0) continue;
      mask[i] = 1;
      land++;
    }
    const bodies = findBodies(mask, w, h);
    const big = Uint8Array.from(bodies.size, (s, b) =>
      bodies.land[b] === 1 && s > 0.015 * land ? 1 : 0,
    );
    const near = nearestBodies(bodies, big, w, h);
    const waves = subSeed(this.seed, USE.necks);
    for (const link of near.links) {
      if (!near.join(link.a, link.b)) continue;
      const points = pathBack(near, link, w, 0.032 * unit);
      eachNear(points, 0.1 * unit, w, h, (c, dist, along, r) => {
        const wave = 0.012 * noiseAt(waves, along / 6, dist / 6);
        const e = Math.min((r - dist) / unit + wave, ceiling[c]);
        crust[c] = Math.max(crust[c], e);
      });
    }
  }

  private raiseRanges(): void {
    const { rng, style, uplift, kind } = this;
    const crest = this.noise(USE.crest, 0.16, 0.6, 3);
    let id = 0;
    const free = (p: Spot | null): p is Spot =>
      p !== null && this.at(uplift, p) <= 0.05;
    // Along the coasts, as where one plate dives under another.
    for (let k = 0; k < style.coastRanges; k++) {
      for (let tries = 0; tries < 30; tries++) {
        const p = this.place(0.06);
        if (p === null) break;
        const depth = rng.nextFloat(0.045, 0.085);
        const from = this.towardsCoast(p, randomHeading(rng), depth);
        if (!free(from)) continue;
        const line = this.alongCoast(from, depth, rng.nextFloat(0.3, 0.6));
        const height = rng.nextFloat(0.75, 1);
        const wide = rng.nextFloat(0.8, 1.25);
        this.raise({ line, height, wide }, crest, id++);
        break;
      }
    }
    // Across the interior, as where two plates met long ago.
    const small = kind === "archipelago";
    for (let k = 0; k < style.innerRanges; k++) {
      for (let tries = 0; tries < 30; tries++) {
        const p = this.place(small ? 0.03 : 0.08);
        if (!free(p)) continue;
        const d = randomHeading(rng);
        const half = small
          ? rng.nextFloat(0.03, 0.08)
          : rng.nextFloat(0.1, 0.21);
        const back = this.wander(p, { x: -d.x, y: -d.y }, half, 0.05);
        const line = [
          ...back.reverse(),
          ...this.wander(p, d, half, 0.05).slice(1),
        ];
        const height = rng.nextFloat(0.5, 0.95);
        const wide = rng.nextFloat(0.6, 1) * (small ? 0.6 : 1);
        this.raise({ line, height, wide }, crest, id++);
        break;
      }
    }
    for (const spine of this.spines) this.raise(spine, crest, id++);
  }

  private raise(range: Range, crest: Float32Array, id: number): void {
    const { w, h, unit, uplift } = this;
    const { line, height, wide } = range;
    const n = line.length;
    if (n < 4) return;
    const core = 3 + 0.035 * unit;
    const folds = subSeed(this.seed, USE.folds);
    const points: Point[] = line.map((p, i) => {
      const end = Math.min(i, n - 1 - i) / Math.min(n / 2, 0.1 * unit);
      const taper = smoothstep(0, 1, end);
      return {
        ...p,
        r: core * wide * (0.45 + 0.55 * taper),
        v: height * (0.35 + 0.65 * taper),
      };
    });
    const reach = 2.2 * core * wide;
    eachNear(points, reach, w, h, (c, dist, along, r, v, side) => {
      const d = dist / (r * clamp(1 + 0.7 * crest[c], 0.5, 1.6));
      const body = 1 - smoothstep(0.45, 1.05, d);
      const slope = Math.max(0, 1 - d / 2.2);
      // Crests side by side along the range, with high valleys between.
      const fold = noiseAt(
        folds,
        37 * id + along / (3.2 * core),
        (side * dist) / (0.62 * core),
      );
      const ridged = body * clamp(0.62 + 0.75 * fold, 0.12, 1.25);
      uplift[c] = Math.max(uplift[c], v * (ridged + 0.22 * slope * slope));
    });
  }

  /** Old, worn uplands. */
  private raiseMassifs(): void {
    const { uplift, crust, ceiling, style } = this;
    const massif = this.noise(USE.massifs, 0.3, 1, 4);
    for (let i = 0; i < uplift.length; i++) {
      const m = smoothstep(0.5 - style.massifs, 1 - style.massifs, massif[i]);
      uplift[i] = Math.max(uplift[i], 0.16 * m);
      // Ranges stand up out of shallow seas as islands.
      crust[i] = Math.min(crust[i] + 0.03 * uplift[i], ceiling[i]);
    }
  }
}
