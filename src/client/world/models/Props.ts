import type { Mesh } from "./kit/Mesh";
import {
  type TreeKind,
  broadleaf,
  deadTree,
  palm,
  pine,
  rock as boulder,
} from "./kit/Nature";
import { P, mix } from "./kit/Paint";
import { flag } from "./kit/Parts";

export function tree(m: Mesh, kind: TreeKind, variant: number): void {
  const k = (variant % 4) / 3;
  if (kind === "pine")
    pine(m, 0, 0, 0, 1 + k * 0.4, mix(P.leafDark, P.leaf, k * 0.6));
  else if (kind === "broadleaf")
    broadleaf(m, 0, 0, 0, 0.85 + k * 0.4, mix(P.leaf, P.leafLight, k), 2);
  else if (kind === "palm") palm(m, 0, 0, 0, 1.05 + k * 0.35);
  else deadTree(m, 0, 0, 0, 0.7 + k * 0.35);
}

export function rockPile(m: Mesh, variant: number): void {
  const big = variant % 3;
  boulder(m, 0, 0, 0, 0.42 + big * 0.12, P.rock, 0.7 + big * 0.25);
  boulder(m, 0.45, 0, 0.18, 0.22, P.rockLight, 0.8);
  if (variant % 2) boulder(m, -0.38, 0, 0.26, 0.17, P.rockDark, 0.8);
}

export function banner(m: Mesh): void {
  m.lathe(
    0,
    0,
    0,
    [
      [0.28, 0],
      [0.18, 0.14],
      [0.1, 0.16],
    ],
    P.stone,
    { sides: 6 },
  );
  flag(m, 0, 0.1, 0, 2.5, { w: 1.35, d: 0.85, t: 0.06 });
  m.blob(0, 2.68, 0, 0.1, P.gold, { rough: 0 });
}
