import type { Field } from "./Field";
import { valueNoise } from "./Noise";

/** Tiles between the points a trail is planned on. */
const STEP = 2;
/** Tiles it may swing out beyond its two ends. */
const DETOUR = 12;

const AROUND = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]] as const;

/**
 * The easiest way on foot from one place to another, as x and z by turns, or
 * null when water lies between. `worn` is 0-1: it is easier to walk where others have.
 */
export function trail(
  field: Field,
  worn: (x: number, z: number) => number,
  [ax, az]: readonly [number, number],
  [bx, bz]: readonly [number, number],
): Float32Array | null {
  const x0 = Math.max(0, Math.min(ax, bx) - DETOUR);
  const z0 = Math.max(0, Math.min(az, bz) - DETOUR);
  const cols = Math.floor((Math.min(field.width - 1, Math.max(ax, bx) + DETOUR) - x0) / STEP) + 1;
  const rows = Math.floor((Math.min(field.rows - 1, Math.max(az, bz) + DETOUR) - z0) / STEP) + 1;
  const node = (x: number, z: number) => Math.min(rows - 1, Math.round((z - z0) / STEP)) * cols + Math.min(cols - 1, Math.round((x - x0) / STEP));
  const start = node(ax, az);
  const goal = node(bx, bz);
  const gx = goal % cols;
  const gz = Math.floor(goal / cols);

  const spent = new Float32Array(cols * rows).fill(Infinity);
  const from = new Int32Array(cols * rows).fill(-1);
  const open = new Heap(cols * rows);
  spent[start] = 0;
  open.offer(start, 0);
  while (open.size > 0) {
    const here = open.take();
    if (here === goal) break;
    const cx = here % cols;
    const cz = Math.floor(here / cols);
    const high = heightAt(field, x0 + cx * STEP, z0 + cz * STEP);
    for (const [dx, dz] of AROUND) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= cols || nz >= rows) continue;
      const x = x0 + nx * STEP;
      const z = z0 + nz * STEP;
      const next = nz * cols + nx;
      const shore = field.coast[(z | 0) * field.width + (x | 0)];
      if (shore < 0.9 && next !== goal) continue;
      const h = heightAt(field, x, z);
      const long = dx !== 0 && dz !== 0 ? Math.SQRT2 : 1;
      const toil = 1 + 1.6 * Math.abs(h - high) + 1.2 * Math.max(0, h - 2.4) + 0.5 * valueNoise(x / 6, z / 6, 83) + (shore < 2.2 ? 0.8 : 0);
      const all = spent[here] + long * Math.max(0.35, toil * (1 - 0.6 * worn(x, z)));
      if (all >= spent[next]) continue;
      spent[next] = all;
      from[next] = here;
      open.offer(next, all + 0.45 * Math.hypot(gx - nx, gz - nz));
    }
  }
  if (from[goal] < 0) return null;

  const way: number[] = [];
  for (let i = from[goal]; i !== start && i >= 0; i = from[i]) way.push(x0 + (i % cols) * STEP + 0.5, z0 + Math.floor(i / cols) * STEP + 0.5);
  const points = Float32Array.from([bx + 0.5, bz + 0.5, ...way, ax + 0.5, az + 0.5]);
  // Feet cut the corners of the grid.
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 2; i < points.length - 2; i++) points[i] = 0.25 * points[i - 2] + 0.5 * points[i] + 0.25 * points[i + 2];
  }
  // Nor do they keep a straight line.
  for (let i = 2; i < points.length - 2; i += 2) {
    const sway = 1.5 * Math.min(1, i / 10, (points.length - 2 - i) / 10);
    const x = points[i] + sway * valueNoise(points[i] / 7, points[i + 1] / 7, 84);
    const z = points[i + 1] + sway * valueNoise(points[i] / 7, points[i + 1] / 7, 85);
    if (field.coast[(z | 0) * field.width + (x | 0)] < 1.2) continue;
    points[i] = x;
    points[i + 1] = z;
  }
  return points;
}

const heightAt = (field: Field, x: number, z: number): number => field.height[(z | 0) * field.width + (x | 0)];

/** Nodes in the order of what a way over them takes; offering one again moves it up. */
class Heap {
  private readonly nodes: number[] = [];
  private readonly rank: Float32Array;
  private readonly spot: Int32Array;

  constructor(n: number) {
    this.rank = new Float32Array(n);
    this.spot = new Int32Array(n).fill(-1);
  }

  get size(): number {
    return this.nodes.length;
  }

  offer(node: number, rank: number): void {
    this.rank[node] = rank;
    let i = this.spot[node] < 0 ? this.nodes.length : this.spot[node];
    while (i > 0) {
      const up = (i - 1) >> 1;
      if (this.rank[this.nodes[up]] <= rank) break;
      this.put(i, this.nodes[up]);
      i = up;
    }
    this.put(i, node);
  }

  take(): number {
    const { nodes, rank } = this;
    const first = nodes[0];
    this.spot[first] = -1;
    const last = nodes.pop()!;
    const n = nodes.length;
    if (n === 0) return first;
    let i = 0;
    for (;;) {
      let c = 2 * i + 1;
      if (c + 1 < n && rank[nodes[c + 1]] < rank[nodes[c]]) c++;
      if (c >= n || rank[nodes[c]] >= rank[last]) break;
      this.put(i, nodes[c]);
      i = c;
    }
    this.put(i, last);
    return first;
  }

  private put(i: number, node: number): void {
    this.nodes[i] = node;
    this.spot[node] = i;
  }
}
