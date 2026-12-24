import * as THREE from "three";
import type { Joint } from "./Joints";
import { Lamplight, Lamps, shines } from "./Lamplight";
import { type Motion, Move, phaseAt } from "./Motion";
import { CELLS, Grain, type Paint, fitted } from "./Paint";
import { twinOf } from "./Twins";

export type V2 = readonly [number, number];
export type V3 = readonly [number, number, number];

/** How far pads and walls reach under the ground, so slopes show no gap. */
export const SKIRT = 0.35;

export interface BoxOptions {
  ry?: number;
  /** Scale of the top against the base; one number or [x, z]. */
  taper?: number | V2;
  /** Horizontal offset of the top. */
  lean?: V2;
  top?: Paint | false;
  bottom?: boolean;
}

export interface RoofOptions {
  ry?: number;
  over?: number;
  /** 0 is a gable, 1 a pyramid (or the shortest ridge a long roof can have). */
  hip?: number;
  gable?: Paint;
  /** Thickness of the covering; 0 for cloth. */
  lip?: number;
  /** Boards along the eaves and gable ends. */
  edge?: Paint;
}

/** [radius, y, paint of the band above]. */
export type ProfilePoint = readonly [number, number, Paint?];

export interface LatheOptions {
  sides?: number;
  /** Extra rotation; by default a flat side faces +z. */
  rot?: number;
  sx?: number;
  sz?: number;
  /** Rotation added at each profile step. */
  twist?: number;
  /** Brightness at the foot and at the top. */
  shade?: V2;
}

export interface BlobOptions {
  detail?: number;
  rough?: number;
  ry?: number;
  facets?: number;
  /** Leave out faces that look down. */
  open?: boolean;
  /** Brightness at the foot and at the top. */
  shade?: V2;
}

export interface Pose {
  x?: number;
  y?: number;
  z?: number;
  rx?: number;
  ry?: number;
  rz?: number;
  s?: number | V3;
}

function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Motions whose amount is a length. */
const SIZED: ReadonlySet<Move> = new Set([
  Move.Slide,
  Move.Walk,
  Move.Ride,
  Move.Bob,
  Move.Cheer,
  Move.Arc,
]);
/** Motions that are out of step with their like by where they are. */
const SCATTERED: ReadonlySet<Move> = new Set([
  Move.Cloth,
  Move.Flame,
  Move.Bob,
  Move.Sway,
]);
const BASE_SHADE = 0.9;
/** Corners there is room for at first. */
const ROOM = 3 * 1024;
interface Ball {
  points: ArrayLike<number>;
  /** For each corner of a face, the first one in the same place. */
  same: Uint16Array;
}
const BALLS = new Map<number, Ball>();

function icosphere(detail: number): Ball {
  let ball = BALLS.get(detail);
  if (ball === undefined) {
    const g = new THREE.IcosahedronGeometry(1, detail);
    const points = (g.index ? g.toNonIndexed() : g).attributes.position.array;
    const seen = new Map<string, number>();
    const same = Uint16Array.from({ length: points.length / 3 }, (_, i) => {
      const at = [0, 1, 2].map((k) => points[i * 3 + k].toFixed(3)).join();
      if (!seen.has(at)) seen.set(at, i);
      return seen.get(at)!;
    });
    BALLS.set(detail, (ball = { points, same }));
  }
  return ball;
}

/** A place on a model that the renderer brings to life with a few particles. */
export interface Source {
  /** Smoke of a house, embers of a fire, sparks of work, mist of falling water, steam, incense. */
  readonly what: "hearth" | "fire" | "forge" | "mist" | "steam" | "incense";
  readonly at: V3;
}

/** Scratch for `pose`. */
const LOCAL = new THREE.Matrix4();
const PLACE = new THREE.Vector3();
const TURN = new THREE.Quaternion();
const ANGLES = new THREE.Euler();
const SIZE = new THREE.Vector3();

/** Collects painted triangles in a local frame, then bakes one geometry. */
export class Mesh {
  random: () => number;
  /** Dice for what is added to a finished drawing, so that the rest of it stays as it was. */
  private readonly spare: () => number;
  /** Brightness variation between parts. */
  jitter = 0.06;
  /** Corners so far, three to a triangle; the arrays have room for more. */
  private corners = 0;
  private position = new Float64Array(ROOM * 3);
  private color = new Float32Array(ROOM * 3);
  private tint = new Float32Array(ROOM);
  private glow = new Float32Array(ROOM);
  private gloss = new Float32Array(ROOM);
  private grain = new Uint8Array(ROOM);
  /** Where a corner is among the cells of its grain. */
  private cell = new Float32Array(ROOM * 2);
  /** Number of the joint each corner hangs on, from 1. */
  private joint = new Uint16Array(ROOM);
  private readonly joints: Joint[] = [];
  private on = 0;
  private matrix = new THREE.Matrix4();
  private mirrored = false;
  private readonly v = new THREE.Vector3();

  constructor(seed: number) {
    this.random = mulberry(seed * 7919 + 13);
    this.spare = mulberry(seed * 104729 + 7);
  }

  private readonly lamps = new Lamps();
  private readonly smoke: [number, number, number][] = [];
  private readonly sources: Source[] = [];

  /** Marks a stack top; the renderer reads `geometry.userData.smoke`. */
  smokeAt(x: number, y: number, z: number): void {
    this.v.set(x, y, z).applyMatrix4(this.matrix);
    this.smoke.push([this.v.x, this.v.y, this.v.z]);
  }

  /** What `draw` adds moves; within another motion it is carried along. */
  move(o: Motion, draw: () => void): void {
    const before = this.on;
    const { v, matrix } = this;
    const place = (a: V3): V3 => {
      const [x, y, z] = v
        .set(...a)
        .applyMatrix4(matrix)
        .toArray();
      return [x, y, z];
    };
    const toward = (a: V3): V3 => {
      const [x, y, z] = v
        .set(...a)
        .transformDirection(matrix)
        .toArray();
      return [x, y, z];
    };
    const size = Math.cbrt(Math.abs(matrix.determinant()));
    // A turn seen in a mirror goes the other way.
    const turns = o.move === Move.Spin || o.move === Move.Swing;
    const [x, y, z] = o.axis;
    const path = o.path?.map(place);
    const at = place(o.at);
    this.joints.push({
      ...o,
      at,
      phase: SCATTERED.has(o.move) ? o.phase + phaseAt(at[0], at[2]) : o.phase,
      axis:
        o.move === Move.Swell
          ? o.axis
          : toward(this.mirrored && turns ? [-x, -y, -z] : o.axis),
      way: o.move === Move.Ride ? place(o.way) : toward(o.way),
      path,
      amount: path
        ? path.reduce(
            (sum, p, i) =>
              i === 0
                ? 0
                : sum + Math.hypot(...p.map((q, k) => q - path[i - 1][k])),
            0,
          )
        : SIZED.has(o.move)
          ? o.amount * size
          : o.amount,
      more:
        o.move === Move.Cloth || o.move === Move.Glow
          ? o.more / size
          : o.move === Move.Arc
            ? o.more * size
            : o.more,
      legs: o.legs * size,
      loose: o.loose || (before > 0 && this.joints[before - 1].loose),
      small: o.small || (before > 0 && this.joints[before - 1].small),
      on: before,
    });
    this.on = this.joints.length;
    draw();
    this.on = before;
  }

  /** A steady phase from where a point of the present frame is. */
  phase(x = 0, z = 0): number {
    this.v.set(x, 0, z).applyMatrix4(this.matrix);
    return phaseAt(this.v.x, this.v.z);
  }

  /** Draws something more with dice of its own. */
  aside(draw: () => void): void {
    const before = this.random;
    this.random = this.spare;
    draw();
    this.random = before;
  }

  /** Tops of what stands still, seen from above in cells of `size`; NaN over water, -Infinity where nothing is. */
  tops(size: number, side: number): Float32Array {
    const top = new Float32Array(side * side).fill(-Infinity);
    const { position: q, joint, joints, grain } = this;
    const half = side / 2 - 0.5;
    for (let c = 0; c < this.corners; c += 3) {
      if (joint[c] > 0 && joints[joint[c] - 1].loose) continue;
      const i = c * 3;
      const ax = q[i] / size + half;
      const az = q[i + 2] / size + half;
      const bx = q[i + 3] / size + half;
      const bz = q[i + 5] / size + half;
      const cx = q[i + 6] / size + half;
      const cz = q[i + 8] / size + half;
      const high = Math.max(q[c * 3 + 1], q[c * 3 + 4], q[c * 3 + 7]);
      const wet = grain[c] === Grain.Water;
      const z1 = Math.min(side - 1, Math.floor(Math.max(az, bz, cz) + 0.5));
      const x1 = Math.min(side - 1, Math.floor(Math.max(ax, bx, cx) + 0.5));
      const turn = Math.sign((bx - ax) * (cz - az) - (bz - az) * (cx - ax));
      if (turn === 0) continue;
      for (
        let z = Math.max(0, Math.ceil(Math.min(az, bz, cz) - 0.5));
        z <= z1;
        z++
      )
        for (
          let x = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5));
          x <= x1;
          x++
        ) {
          const u = ((cx - bx) * (z - bz) - (cz - bz) * (x - bx)) * turn;
          const v = ((ax - cx) * (z - cz) - (az - cz) * (x - cx)) * turn;
          const w = ((bx - ax) * (z - az) - (bz - az) * (x - ax)) * turn;
          if (u < 0 || v < 0 || w < 0) continue;
          const o = z * side + x;
          const now = Number.isNaN(top[o]) ? 0.02 : top[o];
          if (high > now) top[o] = wet ? NaN : high;
        }
    }
    return top;
  }

  /** A light with nothing to see of the lamp itself: an open door, a lit stall. */
  shine(x: number, y: number, z: number, size = 0.5): void {
    this.v.set(x, y, z).applyMatrix4(this.matrix);
    this.lamps.add(this.v.x, this.v.y, this.v.z, size * size * 0.5);
  }

  /** A floodlight out of sight, for walls and statues that are lit from below. */
  flood(x: number, y: number, z: number, reach: number): void {
    this.v.set(x, y, z).applyMatrix4(this.matrix);
    this.lamps.flood(this.v.x, this.v.y, this.v.z, reach);
  }

  /** Marks where something rises or flies off; the renderer reads `geometry.userData.sources`. */
  source(what: Source["what"], x: number, y: number, z: number): void {
    this.v.set(x, y, z).applyMatrix4(this.matrix);
    this.sources.push({ what, at: [this.v.x, this.v.y, this.v.z] });
  }

  get triangles(): number {
    return this.corners / 3;
  }

  private grow(): void {
    const more = <
      T extends Float64Array | Float32Array | Uint8Array | Uint16Array,
    >(
      a: T,
    ): T => {
      const b = new (a.constructor as new (n: number) => T)(a.length * 2);
      b.set(a);
      return b;
    };
    this.position = more(this.position);
    this.color = more(this.color);
    this.tint = more(this.tint);
    this.glow = more(this.glow);
    this.gloss = more(this.gloss);
    this.grain = more(this.grain);
    this.cell = more(this.cell);
    this.joint = more(this.joint);
  }

  range(lo: number, hi: number): number {
    return lo + (hi - lo) * this.random();
  }
  chance(p: number): boolean {
    return this.random() < p;
  }
  pick<T>(list: readonly T[]): T {
    return list[Math.floor(this.random() * list.length)];
  }

  vary(p: Paint, amount = this.jitter): Paint {
    if (p.glow > 0 || amount === 0) return p;
    const { tint, glow, gloss, grain, cell } = p;
    const k = 1 + (this.random() * 2 - 1) * amount;
    // Brighter parts are a little warmer.
    const w = (k - 1) * 0.5;
    const [r, g, b] = [p.r * (k + w), p.g * k, p.b * (k - w)];
    return { r, g, b, tint, glow, gloss, grain, cell };
  }

  /** Runs `draw` in a moved, turned and scaled frame. */
  pose(o: Pose, draw: () => void): void {
    const before = this.matrix;
    const wasMirrored = this.mirrored;
    const s: V3 =
      typeof o.s === "object" ? o.s : [o.s ?? 1, o.s ?? 1, o.s ?? 1];
    LOCAL.compose(
      PLACE.set(o.x ?? 0, o.y ?? 0, o.z ?? 0),
      TURN.setFromEuler(ANGLES.set(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0, "YXZ")),
      SIZE.set(s[0], s[1], s[2]),
    );
    this.matrix = new THREE.Matrix4().multiplyMatrices(before, LOCAL);
    this.mirrored = wasMirrored !== s[0] * s[1] * s[2] < 0;
    draw();
    this.matrix = before;
    this.mirrored = wasMirrored;
  }

  at(
    x: number,
    y: number,
    z: number,
    ry: number,
    draw: () => void,
    s?: number | V3,
  ): void {
    this.pose({ x, y, z, ry, s }, draw);
  }

  tri(a: V3, b: V3, c: V3, p: Paint, ka = 1, kb = 1, kc = 1): void {
    if (this.corners + 3 > this.tint.length) this.grow();
    if (this.mirrored) {
      this.vertex(a, p, ka);
      this.vertex(c, p, kc);
      this.vertex(b, p, kb);
    } else {
      this.vertex(a, p, ka);
      this.vertex(b, p, kb);
      this.vertex(c, p, kc);
    }
    const q = this.position;
    const n = this.corners * 3;
    const ux = q[n - 6] - q[n - 9];
    const uy = q[n - 5] - q[n - 8];
    const uz = q[n - 4] - q[n - 7];
    const vx = q[n - 3] - q[n - 9];
    const vy = q[n - 2] - q[n - 8];
    const vz = q[n - 1] - q[n - 7];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    if (nx ** 2 + ny ** 2 + nz ** 2 < 1e-12) {
      this.corners -= 3;
      return;
    }
    if (shines(p) && !(this.on > 0 && this.joints[this.on - 1].loose))
      this.lamps.add(
        (q[n - 9] + q[n - 6] + q[n - 3]) / 3,
        (q[n - 8] + q[n - 5] + q[n - 2]) / 3,
        (q[n - 7] + q[n - 4] + q[n - 1]) / 3,
        Math.sqrt(nx * nx + ny * ny + nz * nz) / 2,
      );
    const grain = p.grain ?? Grain.Plain;
    // Windows don't fit into a corner; the wall goes on without.
    if (fitted(grain) && grain !== Grain.Panes) {
      const bare = grain === Grain.BrickWindows ? Grain.Bricks : Grain.Plain;
      this.grain.fill(bare, this.corners - 3, this.corners);
      this.lay(CELLS[bare], nx, ny, nz);
    } else this.lay(p.cell ?? CELLS[grain], nx, ny, nz);
  }

  /** Rows run level across the last triangle, or along x if it lies flat. */
  private lay(size: V2, nx: number, ny: number, nz: number): void {
    const { position: q, cell } = this;
    const [across, up] = size;
    const flat = Math.sqrt(nx * nx + nz * nz);
    const lies = flat < 0.4 * Math.abs(ny);
    const len = Math.sqrt(flat * flat + ny * ny);
    const ax = nz / flat;
    const az = -nx / flat;
    for (let i = this.corners - 3; i < this.corners; i++) {
      const x = q[i * 3];
      const y = q[i * 3 + 1];
      const z = q[i * 3 + 2];
      cell[i * 2] = lies ? x / across : (x * ax + z * az) / across;
      cell[i * 2 + 1] = lies
        ? z / up
        : ((ny / len) * az * x +
            ((nz * ax - nx * az) / len) * y -
            (ny / len) * ax * z) /
          up;
    }
  }

  private vertex(a: V3, p: Paint, k: number): void {
    const { color, position } = this;
    const e = this.matrix.elements;
    const i = this.corners++;
    const x = a[0];
    const y = a[1];
    const z = a[2];
    position[i * 3] = e[0] * x + e[4] * y + e[8] * z + e[12];
    position[i * 3 + 1] = e[1] * x + e[5] * y + e[9] * z + e[13];
    position[i * 3 + 2] = e[2] * x + e[6] * y + e[10] * z + e[14];
    color[i * 3] = p.r * k;
    color[i * 3 + 1] = p.g * k;
    color[i * 3 + 2] = p.b * k;
    this.tint[i] = p.tint;
    this.glow[i] = p.glow;
    this.gloss[i] = p.gloss ?? 0;
    this.grain[i] = p.grain ?? 0;
    this.joint[i] = this.on;
  }

  /** Counterclockwise from outside; `lo` shades the first edge, `hi` the second. */
  quad(a: V3, b: V3, c: V3, d: V3, p: Paint, lo = 1, hi = 1): void {
    const from = this.corners;
    this.tri(a, b, c, p, lo, lo, hi);
    this.tri(a, c, d, p, lo, hi, hi);
    const grain = p.grain ?? Grain.Plain;
    if (!fitted(grain) || this.corners !== from + 6) return;
    // A flat top has no windows.
    if (grain !== Grain.Panes && this.level(from)) return;
    this.fit(from, p.cell ?? CELLS[grain], grain);
  }

  private level(from: number): boolean {
    const [a, b, c] = [0, 1, 2].map((i) => [
      ...this.position.subarray((from + i) * 3, (from + i) * 3 + 3),
    ]);
    const u = b.map((q, k) => q - a[k]);
    const v = c.map((q, k) => q - a[k]);
    return (
      Math.abs(u[2] * v[0] - u[0] * v[2]) >
      2 * Math.hypot(u[1] * v[2] - u[2] * v[1], u[0] * v[1] - u[1] * v[0])
    );
  }

  /** Whole cells across a side, starting anywhere among them so that no two sides look the same. */
  private fit(from: number, [across, up]: V2, grain: Grain): void {
    const q = this.position;
    const order = this.mirrored ? [0, 2, 1, 0, 2, 1] : [0, 1, 2, 0, 1, 2];
    const at = (i: number): number => (from + i) * 3;
    const far = (i: number, j: number) =>
      Math.hypot(
        q[at(i)] - q[at(j)],
        q[at(i) + 1] - q[at(j) + 1],
        q[at(i) + 2] - q[at(j) + 2],
      );
    // Corners in the order they were given: a, b, c, a, c, d.
    const [a, b, d] = [0, order.indexOf(1), 3 + order.indexOf(2)];
    const cols = Math.max(1, Math.round(far(a, b) / across));
    const rows = Math.max(1, Math.round(far(a, d) / up));
    const [u, v] = [
      Math.floor(this.random() * 16) - 16,
      Math.floor(this.random() * 16) - 16,
    ];
    const spots: V2[] = [
      [0, 0],
      [cols, 0],
      [cols, rows],
      [0, 0],
      [cols, rows],
      [0, rows],
    ];
    for (let i = 0; i < 6; i++) {
      const [x, y] = spots[i < 3 ? order[i] : 3 + order[i]];
      this.cell[(from + i) * 2] = u + x;
      this.cell[(from + i) * 2 + 1] = v + y;
      this.grain[from + i] = grain;
    }
  }

  sheet(a: V3, b: V3, c: V3, d: V3, p: Paint, lo = 1, hi = 1): void {
    this.quad(a, b, c, d, p, lo, hi);
    this.quad(b, a, d, c, p, lo * 0.92, hi * 0.92);
  }

  /** A box standing on (x, y, z). */
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    paint: Paint,
    o: BoxOptions = {},
  ): void {
    const p = this.vary(paint);
    const [tx, tz] =
      typeof o.taper === "object" ? o.taper : [o.taper ?? 1, o.taper ?? 1];
    const [lx, lz] = o.lean ?? [0, 0];
    const a = w / 2;
    const b = d / 2;
    const draw = () => {
      const lo: V3[] = [
        [-a, 0, b],
        [a, 0, b],
        [a, 0, -b],
        [-a, 0, -b],
      ];
      const hi = lo.map((q): V3 => [q[0] * tx + lx, h, q[2] * tz + lz]);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        this.quad(lo[i], lo[j], hi[j], hi[i], p, BASE_SHADE, 1);
      }
      if (o.top !== false)
        this.quad(
          hi[0],
          hi[1],
          hi[2],
          hi[3],
          o.top ? this.vary(o.top) : p,
          1.03,
          1.03,
        );
      if (o.bottom) this.quad(lo[3], lo[2], lo[1], lo[0], p, 0.7, 0.7);
    };
    this.at(x, y, z, o.ry ?? 0, draw);
  }

  /** Ridge along x. Stands on the wall top at (x, y, z). */
  roof(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    paint: Paint,
    o: RoofOptions = {},
  ): void {
    const p = this.vary(paint);
    const edge = { ...(o.edge ? this.vary(o.edge) : p), grain: Grain.Plain };
    const over = o.over ?? 0.12;
    const hip = o.hip ?? 0;
    const lip = o.lip ?? 0.06;
    const a = w / 2 + (hip > 0 ? over : over * 0.7);
    const b = d / 2 + over;
    const r = hip > 0 ? Math.max(0, a - hip * Math.min(a, b)) : a;
    this.at(x, y, z, o.ry ?? 0, () => {
      const top: V3[] = [
        [-a, lip, b],
        [a, lip, b],
        [a, lip, -b],
        [-a, lip, -b],
      ];
      const foot = top.map((q): V3 => [q[0], 0, q[2]]);
      const l: V3 = [-r, h + lip, 0];
      const e: V3 = [r, h + lip, 0];
      this.quad(top[0], top[1], e, l, p, 0.88, 1.1);
      this.quad(top[2], top[3], l, e, p, 0.88, 1.1);
      if (hip > 0) {
        this.tri(top[1], top[2], e, p, 0.88, 0.88, 1.1);
        this.tri(top[3], top[0], l, p, 0.88, 0.88, 1.1);
      }
      if (lip > 0)
        for (let i = 0; i < 4; i++) {
          const j = (i + 1) % 4;
          if (hip > 0 || i % 2 === 0)
            this.quad(foot[i], foot[j], top[j], top[i], edge, 0.7, 0.86);
        }
      if (hip > 0) return;
      const g = o.gable ?? p;
      for (const s of [1, -1]) {
        if (lip > 0) {
          const low: V3 = [s * a, h, 0];
          const high: V3 = [s * a, h + lip, 0];
          for (const t of [1, -1]) {
            const f: V3 = [s * a, 0, t * b];
            const c: V3 = [s * a, lip, t * b];
            if (s === t) this.quad(f, low, high, c, edge, 0.92, 0.92);
            else this.quad(low, f, c, high, edge, 0.92, 0.92);
          }
        }
        const q = lip > 0 ? w / 2 : a;
        this.tri(
          [s * q, 0, s * b],
          [s * q, 0, -s * b],
          [s * q, h, 0],
          g,
          0.96,
          0.96,
          0.9,
        );
      }
    });
  }

  /** A solid of revolution (or a prism with few sides), from the bottom up. */
  lathe(
    x: number,
    y: number,
    z: number,
    profile: readonly ProfilePoint[],
    paint: Paint,
    o: LatheOptions = {},
  ): void {
    const n = o.sides ?? 8;
    const base = this.vary(paint);
    const rot = (o.rot ?? 0) - Math.PI / n;
    const top = Math.max(...profile.map((q) => q[1]));
    const bottom = Math.min(...profile.map((q) => q[1]));
    const [dark, bright] = o.shade ?? [BASE_SHADE, 1.02];
    const k = (h: number) =>
      dark +
      (bright - dark) *
        Math.min(1, (h - bottom) / Math.max(0.001, (top - bottom) * 0.8));
    const rings = profile.map(([r, h], i) =>
      Array.from({ length: n + 1 }, (_, j): V3 => {
        const a = rot + (o.twist ?? 0) * i + (j / n) * Math.PI * 2;
        return [
          x + Math.sin(a) * r * (o.sx ?? 1),
          y + h,
          z + Math.cos(a) * r * (o.sz ?? 1),
        ];
      }),
    );
    for (let i = 0; i + 1 < profile.length; i++) {
      const own = profile[i][2];
      const p = own ? this.vary(own) : base;
      const [low, high] = [rings[i], rings[i + 1]];
      const [lo, hi] = [k(profile[i][1]), k(profile[i + 1][1])];
      for (let j = 0; j < n; j++)
        this.quad(low[j], low[j + 1], high[j + 1], high[j], p, lo, hi);
    }
  }

  cylinder(
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    p: Paint,
    o: LatheOptions & { r2?: number; top?: Paint | false } = {},
  ): void {
    const r2 = o.r2 ?? r;
    const profile: ProfilePoint[] = [
      [r, 0],
      [r2, h, o.top === false ? undefined : o.top],
    ];
    if (o.top !== false && r2 > 0) profile.push([0, h]);
    this.lathe(x, y, z, profile, p, o);
  }

  cone(
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    p: Paint,
    o: LatheOptions = {},
  ): void {
    this.lathe(
      x,
      y,
      z,
      [
        [r, 0],
        [0, h],
      ],
      p,
      o,
    );
  }

  /** An upright prism over a polygon of [x, z]. */
  prism(
    outline: readonly V2[],
    y: number,
    h: number,
    paint: Paint,
    o: { top?: Paint | false; taper?: number } = {},
  ): void {
    const p = this.vary(paint);
    const pts = signedArea(outline) > 0 ? [...outline].reverse() : outline;
    const cx = pts.reduce((s, q) => s + q[0], 0) / pts.length;
    const cz = pts.reduce((s, q) => s + q[1], 0) / pts.length;
    const t = o.taper ?? 1;
    const lo = pts.map((q): V3 => [q[0], y, q[1]]);
    const hi = pts.map((q): V3 => [
      cx + (q[0] - cx) * t,
      y + h,
      cz + (q[1] - cz) * t,
    ]);
    for (let i = 0; i < pts.length; i++) {
      const j = (i + 1) % pts.length;
      this.quad(lo[i], lo[j], hi[j], hi[i], p, BASE_SHADE, 1);
    }
    if (o.top === false) return;
    const top = o.top ? this.vary(o.top) : p;
    for (const [a, b, c] of triangulate(pts, [])) {
      const up = cross2(pts[a], pts[b], pts[c]) < 0;
      this.tri(hi[a], up ? hi[b] : hi[c], up ? hi[c] : hi[b], top);
    }
  }

  /** A shape in the x-y plane, `depth` thick around z = 0. */
  slab(
    outline: readonly V2[],
    depth: number,
    paint: Paint,
    o: {
      holes?: readonly (readonly V2[])[];
      side?: Paint;
      back?: boolean;
    } = {},
  ): void {
    const p = this.vary(paint);
    const side = o.side ? this.vary(o.side) : p;
    const ccw = (q: readonly V2[]) =>
      signedArea(q) < 0 ? [...q].reverse() : [...q];
    const outer = ccw(outline);
    const holes = (o.holes ?? []).map((h) => ccw(h).reverse());
    const all = [...outer, ...holes.flat()];
    const f = depth / 2;
    for (const [a, b, c] of triangulate(outer, holes)) {
      const up = cross2(all[a], all[b], all[c]) > 0;
      const [i, j, k] = up ? [a, b, c] : [a, c, b];
      const at = (q: V2, z: number): V3 => [q[0], q[1], z];
      this.tri(at(all[i], f), at(all[j], f), at(all[k], f), p);
      if (o.back !== false)
        this.tri(at(all[i], -f), at(all[k], -f), at(all[j], -f), p);
    }
    for (const ring of [outer, ...holes])
      ring.forEach((q, i) => {
        const r = ring[(i + 1) % ring.length];
        this.quad(
          [q[0], q[1], -f],
          [r[0], r[1], -f],
          [r[0], r[1], f],
          [q[0], q[1], f],
          side,
          0.95,
          0.95,
        );
      });
  }

  /** A square bar between two points. */
  beam(a: V3, b: V3, t: number, paint: Paint, t2 = t, caps = false): void {
    this.tube([a, b], [t * 0.7071, t2 * 0.7071], paint, 4, Math.PI / 4, caps);
  }

  /** A tube along a path; radius may change along it. */
  tube(
    path: readonly V3[],
    radius: number | readonly number[],
    paint: Paint,
    sides = 5,
    rot = 0,
    caps = false,
  ): void {
    const p = this.vary(paint);
    const pts = path.map((q) => new THREE.Vector3(...q));
    const up = new THREE.Vector3(0, 1, 0);
    let side: THREE.Vector3 | null = null;
    const rings = pts.map((q, i) => {
      const dir = new THREE.Vector3()
        .subVectors(
          pts[Math.min(i + 1, pts.length - 1)],
          pts[Math.max(i - 1, 0)],
        )
        .normalize();
      const s: THREE.Vector3 =
        side === null
          ? new THREE.Vector3().crossVectors(
              Math.abs(dir.y) > 0.99 ? new THREE.Vector3(0, 0, 1) : up,
              dir,
            )
          : (side as THREE.Vector3)
              .clone()
              .addScaledVector(dir, -(side as THREE.Vector3).dot(dir));
      s.normalize();
      side = s;
      const t = new THREE.Vector3().crossVectors(dir, s);
      const r =
        typeof radius === "number"
          ? radius
          : radius[Math.min(i, radius.length - 1)];
      return Array.from({ length: sides }, (_, j): V3 => {
        const a = rot + (j / sides) * Math.PI * 2;
        const u = Math.cos(a) * r;
        const v = Math.sin(a) * r;
        return [
          q.x + s.x * u + t.x * v,
          q.y + s.y * u + t.y * v,
          q.z + s.z * u + t.z * v,
        ];
      });
    });
    for (let i = 0; i + 1 < rings.length; i++)
      for (let j = 0; j < sides; j++) {
        const k = (j + 1) % sides;
        this.quad(
          rings[i][j],
          rings[i][k],
          rings[i + 1][k],
          rings[i + 1][j],
          p,
        );
      }
    if (caps) {
      const first = rings[0];
      const last = rings[rings.length - 1];
      for (let j = 1; j + 1 < sides; j++) {
        this.tri(first[0], first[j + 1], first[j], p);
        this.tri(last[0], last[j], last[j + 1], p);
      }
    }
  }

  /** A roughened ellipsoid centered on (x, y, z). */
  blob(
    x: number,
    y: number,
    z: number,
    r: number | V3,
    paint: Paint,
    o: BlobOptions = {},
  ): void {
    const [rx, ry, rz] = typeof r === "number" ? [r, r, r] : r;
    const { points, same } = icosphere(o.detail ?? 0);
    const rough = o.rough ?? 0.15;
    const facets = o.facets ?? 0.05;
    const made: V3[] = [];
    const point = (i: number): V3 => {
      const first = same[i];
      if (first === i) {
        const k = 1 + (this.random() * 2 - 1) * rough;
        const [px, py, pz] = [
          points[i * 3],
          points[i * 3 + 1],
          points[i * 3 + 2],
        ];
        made[i] = [px * rx * k, py * ry * k, pz * rz * k];
      }
      return made[first];
    };
    this.at(x, y, z, o.ry ?? this.random() * 6.28, () => {
      for (let i = 0; i < same.length; i += 3) {
        const a = point(i);
        const b = point(i + 1);
        const c = point(i + 2);
        const ny =
          (b[2] - a[2]) * (c[0] - a[0]) - (b[0] - a[0]) * (c[2] - a[2]);
        const flat =
          Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]) *
          Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
        if (o.open && ny < -0.25 * flat) continue;
        const [dark, bright] = o.shade ?? [0.8, 1.04];
        const k = (h: number) => dark + (bright - dark) * (0.5 + h / (2 * ry));
        this.tri(a, b, c, this.vary(paint, facets), k(a[1]), k(b[1]), k(c[1]));
      }
    });
  }

  /** Lets the lamps shine on all that is matte and stays in place. */
  private light(normal: ArrayLike<number>): Float32Array {
    const lamps = this.lamps.list();
    const { position: q, joint, joints, glow, gloss, grain } = this;
    const light = new Lamplight(lamps);
    const given = new Uint8Array(this.corners);
    for (let i = 0; lamps.length > 0 && i < this.corners; i++) {
      if (glow[i] > 0 || gloss[i] < 0 || gloss[i] > 0.15) continue;
      if (
        grain[i] === Grain.Water ||
        (joint[i] > 0 && joints[joint[i] - 1].loose)
      )
        continue;
      const o = i * 3;
      const twin = twinOf(q, normal, i);
      if (twin >= 0 && given[twin] === 1) glow[i] = glow[twin];
      else
        glow[i] = light.at(
          q[o],
          q[o + 1],
          q[o + 2],
          normal[o],
          normal[o + 1],
          normal[o + 2],
        );
      given[i] = 1;
    }
    return lamps;
  }

  build(): THREE.BufferGeometry {
    const geometry = new THREE.BufferGeometry();
    const n = this.corners;
    const give = (
      name: string,
      a: Float32Array | Uint8Array | Uint16Array,
      size: number,
    ) => geometry.setAttribute(name, new THREE.BufferAttribute(a, size));
    give("position", new Float32Array(this.position.subarray(0, n * 3)), 3);
    give("color", this.color.slice(0, n * 3), 3);
    give("tint", this.tint.slice(0, n), 1);
    give("gloss", this.gloss.slice(0, n), 1);
    give("grain", this.grain.slice(0, n), 1);
    give("cell", this.cell.slice(0, n * 2), 2);
    geometry.computeVertexNormals();
    const lamps = this.light(geometry.attributes.normal.array);
    if (lamps.length > 0) geometry.userData.lamps = lamps;
    give("glow", this.glow.slice(0, n), 1);
    // Its size is that of what stays in place.
    const box = (geometry.boundingBox = new THREE.Box3());
    for (let i = 0; i < n; i++) {
      const j = this.joint[i];
      if (j === 0 || !this.joints[j - 1].loose)
        box.expandByPoint(this.v.fromArray(this.position, i * 3));
    }
    if (this.joints.length > 0) {
      give("joint", this.joint.slice(0, n), 1);
      geometry.userData.joints = this.joints;
    }
    geometry.computeBoundingSphere();
    if (this.smoke.length > 0) geometry.userData.smoke = this.smoke;
    if (this.sources.length > 0) geometry.userData.sources = this.sources;
    return geometry;
  }
}

function signedArea(q: readonly V2[]): number {
  let s = 0;
  q.forEach((a, i) => {
    const b = q[(i + 1) % q.length];
    s += a[0] * b[1] - b[0] * a[1];
  });
  return s / 2;
}

const cross2 = (a: V2, b: V2, c: V2): number =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

function triangulate(
  outer: readonly V2[],
  holes: readonly (readonly V2[])[],
): number[][] {
  const v = (q: V2) => new THREE.Vector2(q[0], q[1]);
  return THREE.ShapeUtils.triangulateShape(
    outer.map(v),
    holes.map((h) => h.map(v)),
  );
}
