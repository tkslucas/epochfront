import { BufferAttribute, BufferGeometry } from "three";
import { type Baking, bake, baking, finish } from "../../models/kit/Bake";
import type { Joint } from "../../models/kit/Joints";
import { footprintOf } from "../../models/kit/Footprint";

/** Below this many pixels a unit, each coarser version stands in. */
const STEPS = [
  { pixels: 6.5, cell: 0.36 },
  { pixels: 3.4, cell: 0.62 },
] as const;
/** Milliseconds a frame may spend on making versions that can wait. */
export const HASTE = 4;
/** Milliseconds a frame that has made nothing spends on what may be needed later. */
const SPARE = 2;

/** Smaller models are drawn as they are at any distance. */
const levels = (g: BufferGeometry): number => (g.attributes.position.count < 900 ? 1 : STEPS.length + 1);

/** 0 is the model itself. */
function levelOf(g: BufferGeometry, pixels: number): number {
  if (pixels >= STEPS[0].pixels || levels(g) === 1) return 0;
  return pixels >= STEPS[1].pixels ? 1 : 2;
}

const version = (g: BufferGeometry, level: number): BufferGeometry => (level === 0 ? g : simplify(g, STEPS[level - 1].cell));

/** The version of a model that is enough at `pixels` a unit. */
export function lodOf(g: BufferGeometry, pixels: number): BufferGeometry {
  return version(g, levelOf(g, pixels));
}

/** Kept from game to game, as models are. */
const made = new WeakMap<BufferGeometry, (BufferGeometry | undefined)[]>();

/** Lets go of a model's own corners once all of its versions are there. */
function empty(g: BufferGeometry): void {
  footprintOf(g);
  for (const a of Object.values(g.attributes)) (a as BufferAttribute).array = new Float32Array(0);
}

/** Versions of models as the GPU draws them. Making one takes a while, so frames share the work. */
export class Versions {
  /** Models that may still lack some of their versions. */
  private readonly due: BufferGeometry[] = [];
  /** Models that may be needed some day. */
  private readonly plans: (() => BufferGeometry)[] = [];
  /** The version in work. */
  private job: { model: BufferGeometry; level: number; steps: Baking } | null = null;
  private spent = 0;

  /** Call before each frame. After one that made nothing, some time goes to what may be needed later. */
  begin(): void {
    const quiet = this.spent === 0;
    this.spent = 0;
    if (!quiet) return;
    const end = performance.now() + SPARE;
    while (this.work() && performance.now() < end);
  }

  /** Does a little of what can wait; false when there is nothing left to do. */
  private work(): boolean {
    const { job, due } = this;
    if (job !== null) {
      const step = job.steps.next();
      if (step.done !== true) return true;
      this.listOf(job.model)[job.level] ??= step.value;
      this.job = null;
      return true;
    }
    const model = due[due.length - 1];
    if (model === undefined) {
      const make = this.plans.shift();
      if (make !== undefined) this.expect(make());
      return make !== undefined;
    }
    const list = this.listOf(model);
    const level = Array.from({ length: levels(model) }, (_, i) => list[i]).indexOf(undefined);
    if (level < 0) {
      due.pop();
      empty(model);
    } else this.job = { model, level, steps: baking(version(model, level), level === 0) };
    return true;
  }

  /** The version that is enough at `pixels` a unit, or one that is there while the frame has made enough. */
  of(g: BufferGeometry, pixels: number): BufferGeometry {
    const level = levelOf(g, pixels);
    const list = this.listOf(g);
    return list[level] ?? (this.spent > HASTE ? list.find((v) => v !== undefined) : undefined) ?? this.make(g, level);
  }

  /** For what may soon come into view. */
  expect(g: BufferGeometry): void {
    this.listOf(g);
  }

  /** For what isn't even drawn yet. */
  plan(make: () => BufferGeometry): void {
    this.plans.push(make);
  }

  private listOf(g: BufferGeometry): (BufferGeometry | undefined)[] {
    let list = made.get(g);
    if (list === undefined) {
      made.set(g, (list = []));
      this.due.push(g);
    }
    return list;
  }

  private make(g: BufferGeometry, level: number): BufferGeometry {
    const start = performance.now();
    const { job } = this;
    const begun = job !== null && job.model === g && job.level === level;
    if (begun) this.job = null;
    const baked = begun ? finish(job.steps) : bake(version(g, level), level === 0);
    // Never nothing, however coarse the clock.
    this.spent += Math.max(0.01, performance.now() - start);
    return (this.listOf(g)[level] = baked);
  }
}

/** Moves corners to a grid and leaves out what falls flat; colors stay. */
function simplify(g: BufferGeometry, cell: number): BufferGeometry {
  const p = g.attributes.position.array;
  const n = g.attributes.normal.array;
  const names = ["color", "tint", "glow", "gloss", "grain", "cell"] as const;
  const kept = new Uint32Array(p.length / 9);
  const position = new Float32Array(p.length);
  const normal = new Float32Array(p.length);
  const numbers = new Map<number, number>();
  const seen = new Set<number>();
  const q = new Int16Array(9);
  /** A small number for each place on the grid. */
  const number = (k: number): number => {
    const key = ((q[k] + 512) * 1024 + q[k + 1] + 512) * 1024 + q[k + 2] + 512;
    let i = numbers.get(key);
    if (i === undefined) numbers.set(key, (i = numbers.size));
    return i;
  };
  // Far ones stand still, without people and birds.
  const hangs = g.userData.joints as readonly Joint[] | undefined;
  const hung = g.attributes.joint?.array;
  let count = 0;
  for (let i = 0; i < p.length; i += 9) {
    if (hangs?.[hung[i / 3] - 1]?.small === true) continue;
    for (let k = 0; k < 9; k++) q[k] = Math.round(p[i + k] / cell);
    const ux = q[3] - q[0];
    const uy = q[4] - q[1];
    const uz = q[5] - q[2];
    const vx = q[6] - q[0];
    const vy = q[7] - q[1];
    const vz = q[8] - q[2];
    const x = uy * vz - uz * vy;
    const y = uz * vx - ux * vz;
    const z = ux * vy - uy * vx;
    const l = Math.hypot(x, y, z);
    if (l === 0) continue;
    // Turned over by the snapping: seen from the wrong side.
    if (x * n[i] + y * n[i + 1] + z * n[i + 2] <= 0) continue;
    const a = number(0);
    const b = number(3);
    const c = number(6);
    const least = Math.min(a, b, c);
    const [d, e, f] = least === a ? [a, b, c] : least === b ? [b, c, a] : [c, a, b];
    const key = (d * 65536 + e) * 65536 + f;
    if (seen.has(key)) continue;
    seen.add(key);
    const o = count * 9;
    for (let k = 0; k < 9; k++) position[o + k] = q[k] * cell;
    for (let k = 0; k < 9; k += 3) {
      normal[o + k] = x / l;
      normal[o + k + 1] = y / l;
      normal[o + k + 2] = z / l;
    }
    kept[count++] = i / 9;
  }
  const out = new BufferGeometry();
  out.name = `${g.name}~${cell}`;
  out.setAttribute("position", new BufferAttribute(position.slice(0, count * 9), 3));
  out.setAttribute("normal", new BufferAttribute(normal.slice(0, count * 9), 3));
  for (const name of names) {
    const { array, itemSize } = g.attributes[name];
    const width = itemSize * 3;
    const to = new (array.constructor as new (n: number) => Float32Array | Uint8Array)(count * width);
    for (let i = 0; i < count; i++) for (let k = 0; k < width; k++) to[i * width + k] = array[kept[i] * width + k];
    out.setAttribute(name, new BufferAttribute(to, itemSize));
  }
  out.userData.aloft = g.userData.aloft;
  return out;
}
