/** Normals nearer than this are of one flat side. */
const FLAT = 1e-3;

/** The corner of the face before that lies at the same place on the same side, or -1: halves of a square share two. */
export function twinOf(
  p: ArrayLike<number>,
  normal: ArrayLike<number>,
  i: number,
): number {
  const twin = i % 3 === 0 ? i - 3 : i % 3 === 1 ? i - 2 : -1;
  if (twin < 0) return -1;
  const o = i * 3;
  const t = twin * 3;
  return p[o] === p[t] &&
    p[o + 1] === p[t + 1] &&
    p[o + 2] === p[t + 2] &&
    Math.abs(normal[o] - normal[t]) < FLAT &&
    Math.abs(normal[o + 1] - normal[t + 1]) < FLAT &&
    Math.abs(normal[o + 2] - normal[t + 2]) < FLAT
    ? twin
    : -1;
}
