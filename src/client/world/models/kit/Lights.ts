import type { Mesh } from "./Mesh";
import { flame } from "./Motion";
import { P, type Paint } from "./Paint";

/** Lights of every age, small enough to have many; what they shine on is worked out by `Lamplight`. */

/** A torch on a stake, or on a wall if it has no height. */
export function torch(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h = 0.5,
  s = 1,
): void {
  m.aside(() => {
    if (h > 0)
      m.cylinder(x, y, z, 0.035 * s, h, P.timberDark, { sides: 3, top: false });
    m.cylinder(x, y + h, z, 0.06 * s, 0.07 * s, P.ironDark, {
      sides: 3,
      r2: 0.09 * s,
    });
    m.move(flame([x, y + h, z]), () =>
      m.cone(x, y + h + 0.06 * s, z, 0.07 * s, 0.24 * s, P.fire, { sides: 4 }),
    );
  });
}

/** A basket of coals on a foot, for gates and towers. */
export function brazier(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r = 0.14,
  h = 0.2,
): void {
  m.aside(() => {
    m.lathe(
      x,
      y,
      z,
      [
        [r * 0.5, 0],
        [r * 0.3, h * 0.6],
        [r, h, P.ember],
        [0, h * 0.95],
      ],
      P.ironDark,
      { sides: 4 },
    );
    m.move(flame([x, y + h, z]), () =>
      m.cone(x, y + h * 0.9, z, r * 0.62, r * 2.3, P.fire, { sides: 4 }),
    );
  });
}

/** A lamp under a small hood, hanging or standing with its foot at `y`. */
export function lantern(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  s = 0.1,
  hood: Paint = P.ironDark,
): void {
  m.aside(() => {
    m.box(x, y, z, s, s * 1.2, s, P.lamp, { top: false });
    m.cone(x, y + s * 1.2, z, s * 0.95, s * 0.6, hood, {
      sides: 4,
      rot: 0.785,
    });
  });
}

/** A lantern on a post. */
export function postLantern(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  h = 0.4,
  s = 0.1,
): void {
  m.aside(() => {
    m.cylinder(x, y, z, 0.03, h, P.ironDark, { sides: 3, top: false });
    lantern(m, x, y + h, z, s);
  });
}

/** A street lamp of the Modern age and after: its head leans `reach` toward `ry` over the road. */
export function streetLamp(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  h = 0.46,
  reach = 0.13,
): void {
  m.aside(() => {
    m.at(x, y, z, ry, () => {
      m.cylinder(0, 0, 0, 0.022, h, P.steelDark, { sides: 3, top: false });
      m.quad(
        [-0.03, h, -0.03],
        [0.03, h, -0.03],
        [0.045, h + 0.045, reach * 1.35],
        [-0.045, h + 0.045, reach * 1.35],
        P.steelDark,
      );
      m.quad(
        [-0.045, h - 0.005, reach * 1.3],
        [0.045, h - 0.005, reach * 1.3],
        [0.045, h + 0.045, reach * 1.35],
        [-0.045, h + 0.045, reach * 1.35],
        P.lamp,
      );
      m.shine(0, h - 0.08, reach, 0.5);
    });
  });
}

/** Two lamps on the nose of what looks toward +z, and the light on the road before them. */
export function headlights(
  m: Mesh,
  y: number,
  z: number,
  apart: number,
  s = 0.045,
): void {
  for (const q of [-1, 1])
    m.quad(
      [q * apart - s / 2, y, z],
      [q * apart + s / 2, y, z],
      [q * apart + s / 2, y + s, z],
      [q * apart - s / 2, y + s, z],
      P.lamp,
    );
}
