import type { Mesh } from "./kit/Mesh";
import { broadleaf } from "./kit/Nature";
import { P, paint } from "./kit/Paint";
import { around, pad, panes } from "./kit/Parts";

const DYE = [paint("#c8643c"), paint("#4f8f8a"), paint("#d9a441")];

function fire(m: Mesh, x: number, z: number): void {
  around(5, 0.27, (a, b) => m.box(x + a, 0.05, z + b, 0.15, 0.1, 0.15, P.rock));
  m.cone(x, 0.07, z, 0.16, 0.42, P.fire, { sides: 5 });
}

function tipi(
  m: Mesh,
  x: number,
  z: number,
  r: number,
  ry: number,
  dye = DYE[0],
): void {
  m.at(x, 0.05, z, ry, () => {
    const h = r * 2.1;
    m.lathe(
      0,
      0,
      0,
      [
        [r, 0, P.cloth],
        [r * 0.76, h * 0.24, dye],
        [r * 0.62, h * 0.38, P.cloth],
        [r * 0.12, h * 0.88],
      ],
      P.cloth,
      { sides: 7 },
    );
    for (let i = 0; i < 3; i++)
      m.beam(
        [0, h * 0.8, 0],
        [Math.sin(i * 2.1) * 0.16, h * 1.08, Math.cos(i * 2.1) * 0.16],
        0.05,
        P.wood,
      );
    m.tri(
      [-r * 0.24, 0, r * 0.94],
      [r * 0.24, 0, r * 0.94],
      [0, h * 0.45, r * 0.55],
      P.timberDark,
    );
  });
}

function hut(m: Mesh, x: number, z: number, r: number, ry: number): void {
  m.at(x, 0.05, z, ry, () => {
    m.lathe(
      0,
      0,
      0,
      [
        [r * 0.85, 0],
        [r * 0.8, r * 0.75],
      ],
      P.mudLight,
      { sides: 7 },
    );
    m.lathe(
      0,
      r * 0.7,
      0,
      [
        [r * 1.15, 0],
        [r * 0.6, r * 0.6, P.thatchDark],
        [0, r * 1.2],
      ],
      P.thatch,
      { sides: 7 },
    );
    panes(m, 0, 0, r * 0.76, 0, r * 0.5, r * 0.6, 1, 1, P.door, {
      w: 1,
      h: 1,
      lit: 0,
      off: 0.05,
    });
  });
}

function stilt(m: Mesh, x: number, z: number, w: number, ry: number): void {
  m.at(x, 0, z, ry, () => {
    for (const a of [-1, 1])
      for (const b of [-1, 1])
        m.box(a * w * 0.42, -0.3, b * w * 0.36, 0.1, 0.9, 0.1, P.timber, {
          top: false,
        });
    m.box(0, 0.55, 0.05, w * 1.15, 0.1, w * 1.1, P.woodLight, { bottom: true });
    m.box(0, 0.65, -0.05, w * 0.85, 0.5, w * 0.7, P.wood, { top: false });
    m.roof(0, 1.12, -0.05, w * 0.9, 0.75, w * 0.78, P.thatch, {
      over: 0.2,
      gable: P.thatchDark,
      lip: 0.05,
    });
    panes(m, 0, 0.65, -0.05 + w * 0.35, 0, 0.35, 0.4, 1, 1, P.door, {
      w: 1,
      h: 1,
      lit: 0,
    });
    m.beam([0, 0, w * 0.95], [0, 0.6, w * 0.58], 0.16, P.wood);
  });
}

function totem(m: Mesh, x: number, z: number, h: number): void {
  const k = h / 4;
  for (let i = 0; i < 4; i++)
    m.box(
      x,
      0.05 + i * k,
      z,
      0.3,
      k,
      0.3,
      [P.wood, DYE[0], P.woodLight, DYE[1]][i],
      { taper: i === 3 ? 0.6 : 0.94 },
    );
  m.box(x, 0.05 + k * 3.1, z, 0.95, 0.16, 0.12, DYE[2], { taper: [0.8, 1] });
}

export function village(m: Mesh, variant: number): void {
  pad(m, 2.75, P.dirt, { h: 0.05, rough: 0.12, sides: 11 });
  if (variant === 0) {
    tipi(m, -1.2, -0.8, 0.8, 0.8);
    tipi(m, 1.1, -1, 0.85, -0.6, DYE[1]);
    tipi(m, 1.4, 0.9, 0.62, -1.4, DYE[2]);
    m.beam([-1.75, 0, 1], [-1.75, 0.8, 1], 0.07, P.wood);
    m.beam([-0.95, 0, 1.4], [-0.95, 0.8, 1.4], 0.07, P.wood);
    m.beam([-1.8, 0.78, 0.97], [-0.9, 0.78, 1.43], 0.06, P.wood);
    m.sheet(
      [-1.6, 0.25, 1.08],
      [-1.1, 0.25, 1.33],
      [-1.1, 0.76, 1.33],
      [-1.6, 0.76, 1.08],
      P.hide,
    );
    totem(m, 0, -1.9, 1.9);
    fire(m, 0.1, 0.5);
  } else if (variant === 1) {
    hut(m, -1.1, -0.9, 0.85, 0.6);
    hut(m, 1.05, -1.05, 0.72, -0.5);
    hut(m, 1.55, 0.6, 0.62, -1.3);
    hut(m, -1.6, 0.8, 0.6, 1.5);
    m.box(0.35, 0, 1.7, 1.3, 0.12, 0.8, P.furrow);
    for (let i = 0; i < 3; i++)
      m.box(0.35, 0.12, 1.45 + i * 0.25, 1.2, 0.18, 0.13, P.field);
    fire(m, 0, 0.35);
    broadleaf(m, 0, 0, -1.95, 1.2);
  } else {
    stilt(m, -1, -0.7, 1.35, 0.35);
    stilt(m, 1.15, -0.5, 1.15, -0.45);
    stilt(m, 0.3, 1.15, 0.95, 0.1);
    totem(m, 0.15, -1.7, 1.7);
    fire(m, -1.4, 1.2);
    broadleaf(m, -2, 0, 0.7, 1.05, P.leafDark, 1);
  }
}
