import { type Mesh, SKIRT, type V2, type V3 } from "../kit/Mesh";
import { Grain, P, type Paint, grained } from "../kit/Paint";

/** Height of the land in a plaza and of the curb around it. */
const LAND = 0.05;
const CURB = 0.14;
const WIDTH = 0.22;

const inset = (outline: readonly V2[], by: number, y: number): V3[] =>
  outline.map(([x, z]) => {
    const k = 1 - by / Math.hypot(x, z);
    return [x * k, y, z * k];
  });

/** The curb around every wonder: the owner's color, like the rim under a board game piece. */
export function curb(
  m: Mesh,
  outline: readonly V2[],
  p: Paint = P.owner,
): void {
  const mosaic = grained(p, Grain.Flags);
  const rings = [
    inset(outline, 0, -SKIRT),
    inset(outline, 0.04, CURB),
    inset(outline, WIDTH, CURB),
    inset(outline, WIDTH + 0.02, LAND),
  ];
  for (let i = 0; i + 1 < rings.length; i++)
    for (let j = 0; j < outline.length; j++) {
      const k = (j + 1) % outline.length;
      m.quad(
        rings[i][j],
        rings[i][k],
        rings[i + 1][k],
        rings[i + 1][j],
        i === 1 ? mosaic : p,
        i === 0 ? 0.86 : 1,
        1,
      );
    }
}

/** Level land inside such a curb; the outline runs counterclockwise from above. */
export function plaza(m: Mesh, outline: readonly V2[], top: Paint): void {
  curb(m, outline, m.vary(P.owner));
  const p = m.vary(top);
  const edge = inset(outline, WIDTH + 0.02, LAND);
  edge.forEach((q, i) =>
    m.tri([0, LAND, 0], q, edge[(i + 1) % edge.length], p),
  );
}
