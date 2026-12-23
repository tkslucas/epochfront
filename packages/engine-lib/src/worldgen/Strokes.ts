import { PseudoRandom } from "../PseudoRandom";

export interface Spot {
  x: number;
  y: number;
}

/** A point of a line on the plan: position, half-width and strength. */
export interface Point extends Spot {
  r: number;
  v: number;
}

export interface Heading {
  x: number;
  y: number;
}

export function randomHeading(rng: PseudoRandom): Heading {
  for (;;) {
    const x = rng.nextFloat(-1, 1);
    const y = rng.nextFloat(-1, 1);
    const l = x * x + y * y;
    if (l > 1 || l < 0.01) continue;
    const n = Math.sqrt(l);
    return { x: x / n, y: y / n };
  }
}

/** `d` turned by the angle whose half has tangent `t`. */
export function turn(d: Heading, t: number): Heading {
  const c = (1 - t * t) / (1 + t * t);
  const s = (2 * t) / (1 + t * t);
  return { x: d.x * c - d.y * s, y: d.x * s + d.y * c };
}

export const normalize = (x: number, y: number): Heading => {
  const l = Math.sqrt(x * x + y * y);
  return l > 1e-9 ? { x: x / l, y: y / l } : { x: 1, y: 0 };
};

/**
 * What a line looks like from the cells near it. The callback gets, for each
 * cell within `reach` of the line, its distance to it, its distance along it
 * from the start, the line's half-width and strength there, and which side
 * of it the cell is on (1 or -1).
 */
export function eachNear(
  points: readonly Point[],
  reach: number,
  w: number,
  h: number,
  fn: (
    cell: number,
    dist: number,
    along: number,
    r: number,
    v: number,
    side: number,
  ) => void,
): void {
  if (points.length < 2) return;
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const p of points) {
    x0 = Math.min(x0, p.x);
    y0 = Math.min(y0, p.y);
    x1 = Math.max(x1, p.x);
    y1 = Math.max(y1, p.y);
  }
  const bx = Math.max(0, Math.floor(x0 - reach));
  const by = Math.max(0, Math.floor(y0 - reach));
  const ex = Math.min(w - 1, Math.ceil(x1 + reach));
  const ey = Math.min(h - 1, Math.ceil(y1 + reach));
  const bw = ex - bx + 1;
  const bh = ey - by + 1;
  if (bw <= 0 || bh <= 0) return;
  const best = new Float32Array(bw * bh).fill(reach * reach);
  const at = new Int16Array(bw * bh).fill(-1);
  const part = new Float32Array(bw * bh);
  const start: number[] = [0];
  for (let s = 0; s + 1 < points.length; s++) {
    const a = points[s];
    const b = points[s + 1];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const l2 = dx * dx + dy * dy;
    start.push(start[s] + Math.sqrt(l2));
    const sx0 = Math.max(bx, Math.floor(Math.min(a.x, b.x) - reach));
    const sx1 = Math.min(ex, Math.ceil(Math.max(a.x, b.x) + reach));
    const sy0 = Math.max(by, Math.floor(Math.min(a.y, b.y) - reach));
    const sy1 = Math.min(ey, Math.ceil(Math.max(a.y, b.y) + reach));
    for (let y = sy0; y <= sy1; y++) {
      for (let x = sx0; x <= sx1; x++) {
        const px = x + 0.5 - a.x;
        const py = y + 0.5 - a.y;
        let t = l2 > 0 ? (px * dx + py * dy) / l2 : 0;
        t = t < 0 ? 0 : t > 1 ? 1 : t;
        const qx = px - t * dx;
        const qy = py - t * dy;
        const d2 = qx * qx + qy * qy;
        const i = (y - by) * bw + (x - bx);
        if (d2 < best[i]) {
          best[i] = d2;
          at[i] = s;
          part[i] = t;
        }
      }
    }
  }
  for (let y = 0, i = 0; y < bh; y++) {
    for (let x = 0; x < bw; x++, i++) {
      const s = at[i];
      if (s < 0) continue;
      const a = points[s];
      const b = points[s + 1];
      const t = part[i];
      const cross =
        (b.x - a.x) * (y + by + 0.5 - a.y) - (b.y - a.y) * (x + bx + 0.5 - a.x);
      fn(
        (y + by) * w + x + bx,
        Math.sqrt(best[i]),
        start[s] + t * (start[s + 1] - start[s]),
        a.r + t * (b.r - a.r),
        a.v + t * (b.v - a.v),
        cross >= 0 ? 1 : -1,
      );
    }
  }
}
