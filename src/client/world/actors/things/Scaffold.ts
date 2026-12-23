import type { BufferGeometry } from "three";
import { Mesh } from "../../models/kit/Mesh";
import { P } from "../../models/kit/Paint";

const made = new Map<string, BufferGeometry>();

/** Poles, planks and a crane around something being built. */
export function scaffold(radius: number, height: number): BufferGeometry {
  const r = Math.round(radius * 2) / 2;
  const h = Math.max(1, Math.round(Math.min(height, 14)));
  const key = `${r}/${h}`;
  let g = made.get(key);
  if (g !== undefined) return g;
  const m = new Mesh(r * 10 + h);
  const k = r * 0.86;
  const levels = Math.max(1, Math.round(h / 1.6));
  const sides = 4;
  for (let s = 0; s < sides; s++) {
    m.pose({ ry: (s / sides) * Math.PI * 2 }, () => {
      const posts = Math.max(2, Math.round(k / 1.1));
      for (let i = 0; i <= posts; i++) {
        const x = -k + (2 * k * i) / posts;
        m.beam([x, -0.3, k], [x, h * m.range(0.92, 1.06), k], 0.1, P.timber);
      }
      for (let l = 1; l <= levels; l++) {
        const y = (h * l) / levels - 0.25;
        m.box(0, y, k, 2 * k + 0.3, 0.07, 0.42, l % 2 ? P.woodLight : P.wood, { bottom: true });
      }
      m.beam([-k, 0.1, k + 0.04], [k, h * 0.8, k + 0.04], 0.07, P.wood);
    });
  }
  m.pose({ x: k, z: -k, ry: 0.7 }, () => {
    m.beam([0, 0, 0], [0, h + 1.6, 0], 0.16, P.timberDark);
    m.beam([0, h + 1.4, 0], [0, h + 1.9, k * 0.9], 0.12, P.timber);
    m.beam([0, h + 1.9, k * 0.85], [0, h + 0.6, k * 0.85], 0.04, P.cloth);
    m.box(0, h + 0.2, k * 0.85, 0.5, 0.4, 0.5, P.stoneLight);
  });
  g = m.build();
  made.set(key, g);
  return g;
}
