import { Bodies } from "./Bodies";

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

/** Floods the water out from every body `big` accepts until they meet. */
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
  const runs = bodies.rowStart[h];
  for (let r = 0; r < runs; r++) {
    const b = bodies.body[r];
    if (big[b] !== 1) continue;
    for (let i = bodies.from[r]; i < bodies.to[r]; i++) {
      owner[i] = b;
      queue[tail++] = i;
    }
  }
  const best = new Map<number, Link>();
  const count = bodies.size.length;
  for (let head = 0; head < tail; head++) {
    const c = queue[head];
    const x = c % w;
    const o = owner[c];
    for (let side = 0; side < 4; side++) {
      let j: number;
      if (side === 0) {
        if (c < w) continue;
        j = c - w;
      } else if (side === 1) {
        if (c >= n - w) continue;
        j = c + w;
      } else if (side === 2) {
        if (x === 0) continue;
        j = c - 1;
      } else {
        if (x === w - 1) continue;
        j = c + 1;
      }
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
    }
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

/** The cells from one landmass to the other through the meeting place. */
export function pathBack(near: Nearest, link: Link): number[] {
  const out: number[] = [];
  for (let c = link.from; c >= 0; c = near.back[c]) out.push(c);
  out.reverse();
  for (let c = link.to; c >= 0; c = near.back[c]) out.push(c);
  // Every few cells is enough to draw it, and smooths the steps.
  const stride = Math.max(1, Math.min(6, Math.floor(out.length / 3)));
  return out.filter((_, i) => i % stride === 0 || i === out.length - 1);
}
