import { BufferAttribute, BufferGeometry } from "three";

/** Below this many pixels a unit, each coarser version stands in. */
const STEPS = [
  { pixels: 6.5, cell: 0.36 },
  { pixels: 3.4, cell: 0.62 },
] as const;
const made = new WeakMap<BufferGeometry, (BufferGeometry | undefined)[]>();

/** The version of a model that is enough at `pixels` a unit. */
export function lodOf(g: BufferGeometry, pixels: number): BufferGeometry {
  if (pixels >= STEPS[0].pixels || g.attributes.position.count < 900) return g;
  const level = pixels >= STEPS[1].pixels ? 0 : 1;
  let list = made.get(g);
  if (list === undefined) made.set(g, (list = []));
  return (list[level] ??= simplify(g, STEPS[level].cell));
}

/** Moves corners to a grid and leaves out what falls flat; colors stay. */
function simplify(g: BufferGeometry, cell: number): BufferGeometry {
  const p = g.attributes.position.array;
  const n = g.attributes.normal.array;
  const c = g.attributes.color.array;
  const t = g.attributes.tint.array;
  const w = g.attributes.glow.array;
  const seen = new Set<string>();
  const position: number[] = [];
  const normal: number[] = [];
  const color: number[] = [];
  const tint: number[] = [];
  const glow: number[] = [];
  const q = new Int16Array(9);
  for (let i = 0; i < p.length; i += 9) {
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
    const a = `${q[0]},${q[1]},${q[2]}`;
    const b = `${q[3]},${q[4]},${q[5]}`;
    const d = `${q[6]},${q[7]},${q[8]}`;
    const key = a < b ? (a < d ? `${a};${b};${d}` : `${d};${a};${b}`) : b < d ? `${b};${d};${a}` : `${d};${a};${b}`;
    if (seen.has(key)) continue;
    seen.add(key);
    for (let k = 0; k < 9; k++) {
      position.push(q[k] * cell);
      color.push(c[i + k]);
    }
    for (let k = 0; k < 3; k++) {
      normal.push(x / l, y / l, z / l);
      tint.push(t[i / 3 + k]);
      glow.push(w[i / 3 + k]);
    }
  }
  const out = new BufferGeometry();
  out.name = `${g.name}~${cell}`;
  out.setAttribute("position", new BufferAttribute(new Float32Array(position), 3));
  out.setAttribute("normal", new BufferAttribute(new Float32Array(normal), 3));
  out.setAttribute("color", new BufferAttribute(new Float32Array(color), 3));
  out.setAttribute("tint", new BufferAttribute(new Float32Array(tint), 1));
  out.setAttribute("glow", new BufferAttribute(new Float32Array(glow), 1));
  return out;
}
