import type { BufferGeometry } from "three";
import { figure, worker } from "../../models/kit/Life";
import { Mesh } from "../../models/kit/Mesh";
import { Beat, slide, swing } from "../../models/kit/Motion";
import { P } from "../../models/kit/Paint";

const made = new Map<string, BufferGeometry>();

/** The age from which steel does the work. */
const STEEL = 3;

/** Poles, planks, a crane at work and the people who build. */
export function scaffold(radius: number, height: number, age: number): BufferGeometry {
  const r = Math.round(radius * 2) / 2;
  const h = Math.max(1, Math.round(Math.min(height, 14)));
  const steel = age >= STEEL;
  const key = `${r}/${h}/${steel}`;
  let g = made.get(key);
  if (g !== undefined) return g;
  const m = new Mesh(r * 10 + h);
  const k = r * 0.86;
  const levels = Math.max(1, Math.round(h / 1.6));
  const [pole, brace] = steel ? [P.steel, P.steelDark] : [P.timber, P.wood];
  for (let s = 0; s < 4; s++) {
    m.pose({ ry: (s / 4) * Math.PI * 2 }, () => {
      const posts = Math.max(2, Math.round(k / 1.1));
      for (let i = 0; i <= posts; i++) {
        const x = -k + (2 * k * i) / posts;
        m.beam([x, -0.3, k], [x, h * m.range(0.92, 1.06), k], steel ? 0.07 : 0.1, pole);
      }
      for (let l = 1; l <= levels; l++) {
        const y = (h * l) / levels - 0.25;
        m.box(0, y, k, 2 * k + 0.3, 0.07, 0.42, l % 2 ? P.woodLight : P.wood, { bottom: true });
        // Someone hammers on every floor that is seen, toward the wall.
        if (s === 0 || s === 3) worker(m, k * m.range(-0.7, 0.7), y + 0.07, k + 0.06, Math.PI + m.range(-0.3, 0.3), { h: 0.36, paint: l % 2 ? P.owner : P.ochre, speed: m.range(2.6, 4) });
      }
      m.beam([-k, 0.1, k + 0.04], [k, h * 0.8, k + 0.04], 0.07, brace);
      // The owner's cloth hangs over a corner of it.
      if (s === 0) m.box(k * 0.55, h * 0.5, k + 0.24, k * 0.5, h * 0.36, 0.04, P.owner, { bottom: true });
    });
  }
  for (const [x, z, ry] of [[-k * 0.4, k + 0.75, 0.4], [k * 0.5, k + 0.9, -2.2]] as const) m.at(x, 0.02, z, ry, () => figure(m, 0.36, steel ? P.ochre : P.owner));
  // The crane turns over the site while its load goes up and down.
  const [x, z] = [k, -k];
  const reach = k * (steel ? 1.45 : 1.15);
  const top = h + (steel ? 2.2 : 1.6);
  if (steel) {
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) m.beam([x + a * 0.16, 0, z + b * 0.16], [x + a * 0.16, top, z + b * 0.16], 0.06, P.gold);
    for (let y = 0.4, i = 0; y < top; y += 0.6, i++) m.beam([x - 0.16, y, z + 0.16], [x + 0.16, y + (i % 2 ? -0.4 : 0.4), z + 0.16], 0.04, P.gold);
  } else m.beam([x, 0, z], [x, top, z], 0.16, P.timberDark);
  m.move(swing([x, top, z], [0, 1, 0], 0.55, 0.5, Beat.Rest), () =>
    m.at(x, top, z, -Math.PI / 4, () => {
      if (steel) {
        m.box(0, 0, reach * 0.34, 0.16, 0.14, reach * 1.4, P.gold, { bottom: true });
        m.box(0, -0.1, -reach * 0.32, 0.34, 0.34, 0.36, P.concreteDark, { bottom: true });
        m.beam([0, 0.6, 0], [0, 0.1, reach], 0.04, P.steelDark);
        m.beam([0, 0, 0], [0, 0.6, 0], 0.1, P.gold);
        m.box(0.2, -0.3, 0.1, 0.24, 0.3, 0.3, P.owner, { bottom: true });
      } else {
        m.beam([0, -0.2, 0], [0, 0.3, reach], 0.12, P.timber);
        m.beam([0, -0.7, 0], [0, 0, reach * 0.5], 0.08, P.wood);
      }
      const drop = Math.min(h * 0.7, 3);
      m.move(slide([0, drop / 2, 0], 0.9, Beat.Rest, 1), () => {
        m.beam([0, 0.1 - drop / 2, reach * 0.94], [0, -drop / 2 - 0.4, reach * 0.94], 0.035, P.cloth);
        m.box(0, -drop / 2 - 0.75, reach * 0.94, 0.46, 0.36, 0.46, steel ? P.steel : P.stoneLight, { bottom: true });
      });
    }),
  );
  g = m.build();
  made.set(key, g);
  return g;
}
