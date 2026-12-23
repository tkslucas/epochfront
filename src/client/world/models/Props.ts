import type { Mesh } from "./kit/Mesh";
import { P } from "./kit/Paint";
import { flag } from "./kit/Parts";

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
