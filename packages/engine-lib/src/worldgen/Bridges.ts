import type { Bodies } from "./Bodies";
import type { Point } from "./Strokes";

/** Where the waters nearest two landmasses meet. */
export interface Link {
  a: number;
  b: number;
  /** Cells of water between them. */
  gap: number;
  /** A cell on each side of the meeting line. */
  from: number;
  to: number;
}

export interface Nearest {
  /** The closest meeting of every two landmasses, nearest first. */
  links: Link[];
  /** The step back towards the landmass a water cell is nearest to. */
  back: Int32Array;
  /** Marks two landmasses as one. False if they already were. */
  join(a: number, b: number): boolean;
}

/** Floods the water out from every body `big` marks until the floods meet. */
export function nearestBodies(
  bodies: Bodies,
  big: Uint8Array,
  w: number,
  h: number,
): Nearest {
  const n = w * h;
  const owner = new Int32Array(n).fill(-1);
  const steps = new Int32Array(n);
  const back = new Int32Array(n).fill(-1);
  const queue = new Int32Array(n);
  let tail = 0;
  for (let r = 0; r < bodies.body.length; r++) {
    const b = bodies.body[r];
    if (big[b] !== 1) continue;
    for (let i = bodies.from[r]; i < bodies.to[r]; i++) {
      owner[i] = b;
      queue[tail++] = i;
    }
  }
  const best = new Map<number, Link>();
  const count = bodies.size.length;
  const step = (c: number, j: number) => {
    const o = owner[c];
    if (owner[j] < 0) {
      owner[j] = o;
      steps[j] = steps[c] + 1;
      back[j] = c;
      queue[tail++] = j;
    } else if (owner[j] !== o) {
      const a = Math.min(o, owner[j]);
      const b = Math.max(o, owner[j]);
      const gap = steps[c] + steps[j];
      const link = best.get(a * count + b);
      if (link === undefined || gap < link.gap) {
        best.set(a * count + b, { a, b, gap, from: c, to: j });
      }
    }
  };
  for (let head = 0; head < tail; head++) {
    const c = queue[head];
    const x = c % w;
    if (c >= w) step(c, c - w);
    if (c < n - w) step(c, c + w);
    if (x > 0) step(c, c - 1);
    if (x < w - 1) step(c, c + 1);
  }
  const links = [...best.values()].sort(
    (p, q) => p.gap - q.gap || p.a - q.a || p.b - q.b,
  );
  const root = Int32Array.from(bodies.size, (_, b) => b);
  const find = (b: number) => {
    while (root[b] !== b) b = root[b];
    return b;
  };
  return {
    links,
    back,
    join(a, b) {
      const p = find(a);
      const q = find(b);
      if (p === q) return false;
      root[Math.max(p, q)] = Math.min(p, q);
      return true;
    },
  };
}

/** A line of half-width `r` from one landmass to the other. */
export function pathBack(
  near: Nearest,
  link: Link,
  w: number,
  r: number,
): Point[] {
  const cells: number[] = [];
  for (let c = link.from; c >= 0; c = near.back[c]) cells.push(c);
  cells.reverse();
  for (let c = link.to; c >= 0; c = near.back[c]) cells.push(c);
  // A point every few cells smooths the steps out.
  const stride = Math.max(1, Math.min(6, Math.floor(cells.length / 3)));
  return cells
    .filter((_, i) => i % stride === 0 || i === cells.length - 1)
    .map((c) => ({
      x: (c % w) + 0.5,
      y: Math.floor(c / w) + 0.5,
      r,
      v: 1,
    }));
}
