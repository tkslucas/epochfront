import type { Mesh, V2, V3 } from "../kit/Mesh";
import { broadleaf, cypress, rock } from "../kit/Nature";
import { P, lit, shade } from "../kit/Paint";
import {
  arcade,
  around,
  band,
  banner,
  colonnade,
  domeProfile,
  flag,
  pad,
  panes,
  panesAround,
  squarePad,
  steps,
} from "../kit/Parts";
import { ring, statue } from "../kit/Props";

const TAU = Math.PI * 2;

function standingStones(m: Mesh, tier: number): void {
  pad(m, 4.2, P.grass, { rough: 0.08 });
  pad(m, 2.2, P.dirt, { h: 0.13 });
  const n = [6, 7, 9, 11][tier];
  around(
    n,
    2.9,
    (x, z, a, i) => {
      const h = m.range(1.5, 2.3);
      m.box(x, 0, z, m.range(0.62, 0.85), h, 0.42, P.stoneLight, {
        ry: a + m.range(-0.15, 0.15),
        taper: [0.72, 0.8],
        lean: [m.range(-0.08, 0.08), 0],
      });
      if (i % 2 === 0)
        m.at(x, h * 0.6, z, a, () => {
          for (const s of [1, -1])
            m.at(0, 0, 0, s > 0 ? 0 : Math.PI, () =>
              m.quad(
                [-0.24, 0, 0.23],
                [0.24, 0, 0.23],
                [0.22, 0.3, 0.21],
                [-0.22, 0.3, 0.21],
                P.owner,
              ),
            );
        });
    },
    0.25,
  );
  m.lathe(
    0,
    0.1,
    0,
    [
      [0.75, 0],
      [0.6, 0.25],
    ],
    P.stone,
    { sides: 7 },
  );
  m.cylinder(0, 0.1, 0, 0.6, 0.26, P.stone, { sides: 7 });
  m.at(0, 0.35, 0, 0, () => {
    m.box(0, 0, 0, 0.62, 1, 0.55, P.wood);
    m.box(0, 1, 0, 0.72, 0.62, 0.62, P.owner);
    m.box(0, 1.62, 0, 0.6, 0.62, 0.55, P.woodLight);
    m.box(0, 2.24, 0, 0.72, 0.5, 0.62, P.owner, { taper: 0.6 });
    for (const s of [-1, 1]) {
      m.box(s * 0.62, 1.8, 0, 0.75, 0.3, 0.14, P.owner, {
        taper: [0.8, 1],
        lean: [s * 0.1, 0],
      });
      for (const y of [0.55, 1.22, 1.9])
        m.box(s * 0.15, y, 0.29, 0.13, 0.14, 0.1, P.white);
    }
    m.cone(0, 1.72, 0.3, 0.12, 0.2, P.gold, { sides: 4 });
  });
  for (const s of [-1, 1])
    flag(m, s * 1.35, 0.1, 0.3, 2.3, {
      w: 1,
      d: 0.75,
      ry: s > 0 ? 0 : Math.PI,
    });
  m.lathe(
    0,
    0.13,
    0,
    [
      [2.05, 0.01],
      [1.75, 0.012],
    ],
    P.owner,
    { sides: 14 },
  );
  for (let i = 0; i <= tier; i++)
    rock(m, m.range(-1, 1) * 2.4, 0, 3.5 - m.random() * 0.3, 0.25);
}

function theater(m: Mesh, tier: number): void {
  pad(m, 4.8, P.dirt, { rough: 0.02, sides: 16, trim: true });
  const rows = 4 + (tier > 1 ? 1 : 0);
  const n = 12;
  m.at(0, 0.05, 0.3, 0, () => {
    const p = (r: number, i: number, y: number): V3 => {
      const a = Math.PI / 2 - 0.12 + ((Math.PI + 0.24) * i) / n;
      return [Math.sin(a) * r, y, Math.cos(a) * r];
    };
    for (let k = 0; k < rows; k++) {
      const r0 = 1.55 + k * 0.52;
      const r1 = r0 + 0.52;
      const y0 = k * 0.36;
      const y1 = y0 + 0.36;
      for (let i = 0; i < n; i++) {
        const stair = i % 4 === 0;
        const seat =
          k === rows - 1
            ? P.marbleShade
            : stair
              ? P.limestoneDark
              : (i + k) % 5 === 1
                ? P.owner
                : P.marble;
        m.quad(
          p(r0, i + 1, y0),
          p(r0, i, y0),
          p(r0, i, y1),
          p(r0, i + 1, y1),
          P.marbleShade,
          0.85,
          0.95,
        );
        m.quad(
          p(r0, i + 1, y1),
          p(r0, i, y1),
          p(r1, i, y1),
          p(r1, i + 1, y1),
          m.vary(seat),
        );
      }
    }
    const R = 1.55 + rows * 0.52;
    const H = rows * 0.36;
    for (let i = 0; i < n; i++)
      m.quad(
        p(R, i, -0.3),
        p(R, i + 1, -0.3),
        p(R, i + 1, H),
        p(R, i, H),
        P.limestone,
        0.8,
        1,
      );
    for (const i of [0, n]) {
      const s = i === 0 ? 1 : -1;
      for (let k = 0; k < rows; k++) {
        const a = p(1.55 + k * 0.52, i, -0.3);
        const b = p(1.55 + k * 0.52 + 0.52, i, -0.3);
        const y = (k + 1) * 0.36;
        const q: [V3, V3, V3, V3] = [a, b, [b[0], y, b[2]], [a[0], y, a[2]]];
        if (s > 0) m.quad(q[0], q[1], q[2], q[3], P.limestone);
        else m.quad(q[1], q[0], q[3], q[2], P.limestone);
      }
    }
    m.lathe(
      0,
      0,
      0,
      [
        [1.55, 0],
        [1.55, 0.06],
        [0, 0.06],
      ],
      P.sand,
      { sides: 14 },
    );
  });
  m.at(0, 0.05, 2.2, 0, () => {
    m.box(0, 0, 0, 4, 0.5, 1.1, P.limestone);
    colonnade(m, 0, 0.5, 0, 3.6, 0.7, 6, 2, 0.11, 1, P.marble, 5);
    m.box(0, 1.5, 0, 4, 0.16, 1.1, P.marble, { bottom: true });
    m.roof(0, 1.66, 0, 4, 0.4, 1.1, P.owner, { gable: P.marble });
    statue(m, 0, 2.05, 0, 0.75, P.gold);
  });
  if (tier >= 1)
    for (const s of [-1, 1])
      flag(m, s * 2.7, 0.05, 2.3, 2.3, {
        ry: s > 0 ? 0 : Math.PI,
        w: 0.9,
        pole: P.goldDark,
      });
  if (tier >= 2) for (const s of [-1, 1]) cypress(m, s * 3.4, 0.05, 2.4, 1.3);
}

function cathedral(m: Mesh, tier: number): void {
  pad(m, 4.6, P.paving, { sides: 14, rough: 0.01, sx: 0.92, trim: true });
  const len = 4 + tier * 0.35;
  const stone = P.stoneLight;
  m.at(0, 0.08, -0.5, 0, () => {
    const h = 2;
    m.box(0, 0, 0, 2.9, 1, len, stone, { top: false });
    for (const s of [-1, 1])
      m.quad(
        [s * 1.5, 1, s * (len / 2)],
        [s * 1.5, 1, -s * (len / 2)],
        [s * 0.7, 1.45, -s * (len / 2)],
        [s * 0.7, 1.45, s * (len / 2)],
        P.slate,
      );
    for (const s of [-1, 1])
      m.tri(
        [1.5 * s, 1, (-s * len) / 2],
        [0.7 * s, 1, (-s * len) / 2],
        [0.7 * s, 1.45, (-s * len) / 2],
        stone,
      );
    m.box(0, 0.9, 0, 1.4, h - 0.9, len, stone, { top: false });
    m.roof(0, h, 0, len, 1.05, 1.4, P.slate, {
      ry: Math.PI / 2,
      gable: stone,
      over: 0.12,
      lip: 0.06,
    });
    m.box(0, 0, -0.4, 4.2, h, 1.3, stone, { top: false });
    m.roof(0, h, -0.4, 4.2, 0.95, 1.3, P.slate, { gable: stone, over: 0.1 });
    for (const s of [-1, 1]) {
      for (let i = 0; i < 3; i++)
        m.box(
          s * 1.58,
          0,
          len / 2 - 0.8 - i * 0.62 - (i === 2 ? 1.6 : 0),
          0.34,
          1.35,
          0.2,
          P.stone,
          { taper: [0.5, 1], lean: [-s * 0.09, 0] },
        );
      panes(
        m,
        s * 0.7,
        1.45,
        0.3 + len * 0.18,
        (s * Math.PI) / 2,
        len * 0.5,
        0.5,
        3,
        1,
        P.lamp,
        { w: 0.4, h: 0.85, lit: 1 },
      );
      panes(m, s * 2.1, 0.5, -0.4, (s * Math.PI) / 2, 0.9, 1.2, 1, 1, P.lamp, {
        w: 0.6,
        h: 0.7,
        arched: true,
        lit: 1,
      });
      const tz = len / 2 + 0.2;
      const th = 3.5 + tier * 0.2;
      m.box(s * 0.98, 0, tz, 0.92, th, 0.92, stone, { taper: 0.94 });
      band(m, s * 0.98, th * 0.62, tz, 0.9, 0.09, 0.9, P.limestone, 0.03);
      panesAround(
        m,
        s * 0.98,
        th * 0.68,
        tz,
        0.88,
        th * 0.26,
        0.88,
        [1, 1],
        1,
        P.window,
        { w: 0.45, h: 0.8, arched: true, lit: 0 },
      );
      m.lathe(
        s * 0.98,
        th,
        tz,
        [
          [0.68, -0.04],
          [0.3, 0.75],
          [0, 1.9],
        ],
        P.owner,
        { sides: 4 },
      );
    }
    const f = len / 2 + 0.4;
    m.box(0, 0, f - 0.4, 1.15, 2.35, 0.7, stone);
    const rose = Array.from({ length: 10 }, (_, i): V2 => [
      Math.sin((i / 10) * TAU) * 0.4,
      Math.cos((i / 10) * TAU) * 0.4,
    ]);
    const stained = [lit(P.red, 0.5), P.lamp, lit(P.glass, 0.6)];
    for (let i = 0; i < 10; i++)
      m.tri(
        [0, 1.65, f],
        [rose[(i + 1) % 10][0], 1.65 + rose[(i + 1) % 10][1], f],
        [rose[i][0], 1.65 + rose[i][1], f],
        stained[i % 3],
      );
    panes(m, 0, 0, f - 0.05, 0, 0.6, 0.8, 1, 1, P.door, {
      w: 1,
      h: 1,
      arched: true,
      lit: 0,
      off: 0.05,
    });
    if (tier >= 1)
      m.lathe(
        0,
        h + 1,
        -0.4,
        [
          [0.3, 0],
          [0.24, 0.5, P.owner],
          [0, 1.9 + tier * 0.2],
        ],
        stone,
        { sides: 6 },
      );
    m.lathe(
      0,
      0,
      -len / 2,
      [
        [1.15, 0],
        [1.15, 1.2, P.slate],
        [0.5, 1.75, P.slate],
        [0, 1.8],
      ],
      stone,
      { sides: 10 },
    );
  });
  for (const [x, z] of [
    [-3, 1.2],
    [3, 1.4],
    [3.1, -2.2],
    [-3.1, -2],
  ].slice(0, 1 + tier))
    broadleaf(m, x, 0.08, z, 1.05, P.leaf, 1);
}

function operaHouse(m: Mesh, tier: number): void {
  squarePad(m, 4.8, P.paving, 0.1, true);
  m.at(0, 0.1, -0.5, 0, () => {
    steps(m, 0, 0, 0.3, 4.6, 4.4, 0.36, 3, P.marble, 0.2);
    m.box(0, 0.36, 0, 4.4, 1.5, 4, P.plaster, { top: P.marbleShade });
    band(m, 0, 1.76, 0, 4.4, 0.16, 4, P.marble, 0.08);
    m.box(0, 1.92, -0.7, 3, 0.9, 2.5, P.ochre, { top: false });
    m.box(0, 2.82, -0.7, 3.15, 0.7, 2.65, P.owner, {
      taper: [0.72, 0.68],
      top: P.copper,
    });
    m.lathe(
      0,
      1.92,
      0.75,
      [
        [1.15, 0],
        [1.15, 0.35, P.owner],
        [1.05, 0.75, P.owner],
        [0.72, 1.12, P.owner],
        [0.22, 1.32],
      ],
      P.marble,
      { sides: 12 },
    );
    m.lathe(
      0,
      3.24,
      0.75,
      [
        [0.2, 0],
        [0.16, 0.3],
        [0, 0.6],
      ],
      P.gold,
      { sides: 6 },
    );
    const f = 2.02;
    m.at(0, 0.36, f + 0.32, 0, () =>
      arcade(m, 3.6, 0.85, 0.2, 5, P.marble, { segments: 4, open: 0.6 }),
    );
    m.box(0, 1.21, f + 0.2, 3.7, 0.08, 0.5, P.marble);
    colonnade(m, 0, 1.29, f + 0.3, 3.4, 0, 6, 1, 0.09, 0.62, P.marble, 6);
    m.box(0, 1.9, f + 0.2, 3.8, 0.2, 0.55, P.marble);
    panes(m, 0, 1.28, f - 0.02, 0, 3.4, 0.55, 5, 1, P.lamp, {
      w: 0.55,
      h: 0.85,
      lit: 1,
    });
    for (const s of [-1, 1]) {
      statue(m, s * 1.75, 2.1, f + 0.15, 0.75, P.gold);
      panes(m, s * 2.2, 0.5, 0, (s * Math.PI) / 2, 3.6, 1.2, 5, 2, P.window, {
        w: 0.4,
        h: 0.6,
      });
      if (tier >= 1) banner(m, s * 1.9, 1.8, f, 0, 0.42, 1.1);
    }
  });
  if (tier >= 1) for (const s of [-1, 1]) cypress(m, s * 3, 0.1, 2.7, 1.2);
  if (tier >= 2)
    for (const s of [-1, 1])
      m.cylinder(s * 1.4, 0.1, 3, 0.5, 0.14, P.marble, {
        sides: 8,
        top: P.water,
      });
}

function museum(m: Mesh, tier: number): void {
  squarePad(m, 4.9, P.paving, 0.1);
  const wing = tier >= 1 ? 6.6 : 4.8;
  m.at(0, 0.1, -0.9, 0, () => {
    steps(m, 0, 0, 0.3, wing, 3, 0.45, 3, P.limestoneDark, 0.18);
    m.box(0, 0.45, 0, wing, 1.6, 2.6, P.limestone, { top: P.ownerSoft });
    band(m, 0, 1.95, 0, wing, 0.16, 2.6, P.marble, 0.08);
    panes(
      m,
      0,
      0.6,
      1.3,
      0,
      wing * 0.96,
      1.2,
      tier >= 1 ? 9 : 7,
      1,
      P.windowBlue,
      { w: 0.4, h: 0.75, arched: true },
    );
    m.box(0, 0.45, 1.1, 2.6, 1.75, 1, P.limestone, { top: false });
    colonnade(m, 0, 0.45, 1.85, 2.4, 0, 6, 1, 0.13, 1.6, P.marble, 7);
    m.box(0, 2.05, 1.5, 2.8, 0.2, 1.1, P.marble, { bottom: true });
    m.roof(0, 2.25, 1.3, 1.5, 0.62, 2.8, P.owner, {
      ry: Math.PI / 2,
      gable: P.marble,
      over: 0.06,
    });
    m.cylinder(0, 2.05, -0.2, 1.25, 0.6, P.marble, { sides: 12, top: false });
    m.lathe(
      0,
      2.65,
      -0.2,
      [
        [1.36, 0],
        [1.36, 0.1],
        ...domeProfile(1.25, 1.05, 4, 0.1).map(
          ([r, y]) => [Math.max(r, 0.18), y, P.owner] as const,
        ),
      ],
      P.marble,
      { sides: 12 },
    );
    m.lathe(
      0,
      3.78,
      -0.2,
      [
        [0.2, 0],
        [0.16, 0.25],
        [0, 0.55],
      ],
      P.gold,
      { sides: 6 },
    );
    if (tier >= 1)
      for (const s of [-1, 1]) {
        m.box((s * wing) / 2, 0.45, 0.2, 1.1, 1.85, 3.1, P.limestone, {
          top: false,
        });
        m.roof((s * wing) / 2, 2.3, 0.2, 3.1, 0.45, 1.1, P.owner, {
          ry: Math.PI / 2,
          gable: P.marble,
          lip: 0.08,
        });
        banner(m, (s * wing) / 2, 2.05, 1.75, 0, 0.5, 1.3);
      }
  });
  for (let i = 0; i < 4; i++)
    m.box(0, 0.1, 1.85 - i * 0.2 - 0.3, 2.6, 0.12 * (i + 1), 0.22, P.marble);
  if (tier >= 2)
    for (const s of [-1, 1]) {
      m.box(s * 2, 0.1, 2.5, 0.6, 0.5, 0.9, P.marbleShade);
      m.blob(s * 2, 0.85, 2.5, [0.22, 0.28, 0.42], P.goldDark, {
        ry: 0,
        rough: 0.05,
      });
      m.blob(s * 2, 1.12, 2.8, 0.2, P.goldDark, { rough: 0.08 });
    }
  for (const s of [-1, 1]) broadleaf(m, s * 3.1, 0.1, 2.5, 1, P.leaf, 1);
}

function broadcastHall(m: Mesh, tier: number): void {
  squarePad(m, 4.8, P.paving, 0.1);
  m.at(0, 0.1, -0.6, 0, () => {
    m.box(0, 0, -0.5, 5, 1.7, 2.8, P.deco, { top: P.owner });
    m.box(0, 1.7, -0.5, 4, 0.5, 2.2, P.deco, { top: P.owner });
    m.cylinder(0, 0, 0.9, 1.5, 2.6, P.limestone, { sides: 14, top: P.owner });
    m.lathe(
      0,
      0.95,
      0.9,
      [
        [1.53, 0],
        [1.53, 1.35],
      ],
      P.windowBlue,
      { sides: 14 },
    );
    around(
      7,
      1.5,
      (x, z, a) => m.box(x, 0.9, z + 0.9, 0.16, 1.9, 0.16, P.gold, { ry: a }),
      -1.35,
      1.35,
    );
    m.lathe(
      0,
      0.62,
      0.9,
      [
        [2.1, 0],
        [2.1, 0.06, P.lamp],
        [2.1, 0.24],
        [1.4, 0.26],
      ],
      P.owner,
      { sides: 14 },
    );
    panes(m, 0, 0, 2.36, 0, 1.4, 0.55, 3, 1, P.lamp, {
      w: 0.7,
      h: 0.9,
      lit: 1,
      off: 0.02,
    });
    for (const s of [-1, 1]) {
      panes(m, s * 2, 0.2, 0.9, 0, 0.9, 1.4, 2, 1, P.windowBlue, {
        w: 0.5,
        h: 0.95,
      });
      m.box(s * 2.5, 0, 0.75, 0.24, 2.3, 0.4, P.gold);
    }
    const h = 3.4 + tier * 0.45;
    m.box(0, 2.2, -0.7, 1, 0.5, 1, P.limestone);
    m.box(0, 2.7, -0.7, 0.5, h, 0.5, P.red, { taper: 0.12 });
    for (let i = 0; i < 2 + (tier > 1 ? 1 : 0); i++)
      m.at(0, 3.5 + i * 0.85, -0.7, 0, () =>
        ring(m, 0, 0.92 - i * 0.22, 0.13, lit(P.gold, 0.45), 14),
      );
  });
  if (tier >= 1)
    for (const s of [-1, 1]) broadleaf(m, s * 2.8, 0.1, 2.6, 1, P.leaf, 1);
}

function artsCenter(m: Mesh, tier: number): void {
  pad(m, 4.8, P.concrete, { sides: 18, rough: 0, trim: true });
  m.at(-0.9, 0.1, -0.6, 0, () => {
    const profile: [number, number, typeof P.white?][] = [];
    const levels = 4 + (tier > 2 ? 1 : 0);
    for (let i = 0; i < levels; i++) {
      const r = 1.45 + i * 0.24;
      profile.push(
        [r, i * 0.62, P.windowBlue],
        [r + 0.02, i * 0.62 + 0.18, i % 2 ? P.white : P.owner],
        [r + 0.14, i * 0.62 + 0.22, i % 2 ? P.white : P.owner],
        [r + 0.2, i * 0.62 + 0.6, P.white],
      );
    }
    const H = levels * 0.62;
    const R = 1.45 + levels * 0.24;
    profile.push(
      [R, H, P.shellShade],
      [R - 0.25, H, P.owner],
      [R * 0.52, H + 0.12, P.white],
      [R * 0.5, H + 0.3, P.glass],
      [0, H + 0.75],
    );
    m.lathe(0, 0, 0, profile, P.white, { sides: 16 });
  });
  m.at(2.1, 0.1, -0.4, 0.2, () => {
    for (let i = 0; i < 3; i++) {
      const k = 1 - i * 0.2;
      m.pose({ z: -1 + i * 0.95, x: 0.1 * i }, () => {
        const n = 6;
        const at = (j: number, z: number): V3 => {
          const a = (j / n) * Math.PI;
          return [
            Math.cos(a) * 1.25 * k,
            Math.sin(a) ** 0.8 * 2.1 * k,
            z + Math.sin(a) * 0.5 * k,
          ];
        };
        for (let j = 0; j < n; j++) {
          m.quad(
            at(j, 0.3),
            at(j, -0.4),
            at(j + 1, -0.4),
            at(j + 1, 0.3),
            i === 1 ? P.white : P.owner,
          );
          m.tri([0, 0, 0.25], at(j, 0.3), at(j + 1, 0.3), P.glassDark);
        }
      });
    }
  });
  m.at(1.1, 0.1, 2.9, 0.5, () => {
    m.tube(
      [
        [-0.7, 0, 0],
        [-0.75, 0.9, 0],
        [0, 1.35, 0.1],
        [0.55, 0.8, 0],
        [0.3, 0.3, -0.1],
        [0.75, 0, 0],
      ],
      0.13,
      P.red,
      6,
    );
  });
  if (tier >= 1) {
    m.box(-2.1, 0.1, 2.6, 1.7, 0.05, 1, P.water);
    for (const s of [0, 1])
      broadleaf(m, -3.4 + s * 0.7, 0.1, 2 + s * 0.9, 0.95, P.leaf, 1);
  }
  if (tier >= 2)
    for (let i = 0; i < 3; i++)
      flag(m, 2.6 + i * 0.5, 0.1, 2.6 - i * 0.6, 1.9, {
        w: 0.55,
        pole: P.steel,
      });
}

function holoTheater(m: Mesh, tier: number): void {
  pad(m, 4.8, P.shell, { sides: 20, rough: 0, h: 0.12, trim: true });
  m.lathe(
    0,
    0.1,
    0,
    [
      [3.1, 0],
      [3.45, 0.75, P.owner],
      [3.55, 0.85, P.owner],
      [3.2, 0.9, P.shellShade],
      [2.7, 0.6, P.shell],
      [2.65, 0.45, P.shellShade],
      [2.1, 0.32, P.shell],
      [2.05, 0.18, P.carbon],
      [0, 0.16],
    ],
    P.shell,
    { sides: 18 },
  );
  m.lathe(
    0,
    0.26,
    0,
    [
      [1.3, 0],
      [1.25, 0.12, P.neon],
      [1, 0.14, P.carbon],
      [0, 0.14],
    ],
    P.shell,
    { sides: 14 },
  );
  m.at(0, 0, 0, 0.3, () => {
    m.blob(0, 2.75, 0, 1.05, P.violet, { detail: 1, rough: 0, facets: 0.12 });
    m.pose({ y: 2.75, rx: 0.35, rz: 0.3 }, () =>
      m.lathe(
        0,
        0,
        0,
        [
          [1.4, 0],
          [2, 0.02],
          [2, 0.06],
          [1.4, 0.04],
          [1.4, 0],
        ],
        P.neon,
        { sides: 18 },
      ),
    );
    m.lathe(
      0,
      0.4,
      0,
      [
        [0.9, 0],
        [0.1, 1.2],
      ],
      lit(P.neon, 0.5),
      { sides: 8 },
    );
  });
  const petals = 5 + (tier > 1 ? 2 : 0);
  around(
    petals,
    3.35,
    (x, z, a) =>
      m.at(x, 0.1, z, a, () => {
        const pts: V3[] = [
          [0, 0.3, 0],
          [0, 1.5, 0.55],
          [0, 2.7, 0.35],
          [0, 3.5 + tier * 0.12, -0.35],
        ];
        const w = [0.62, 0.72, 0.42, 0];
        for (let i = 0; i < 3; i++) {
          const [, y0, z0] = pts[i];
          const [, y1, z1] = pts[i + 1];
          m.quad(
            [-w[i], y0, z0],
            [w[i], y0, z0],
            [w[i + 1], y1, z1],
            [-w[i + 1], y1, z1],
            P.owner,
            0.9,
            1,
          );
          m.quad(
            [w[i], y0, z0 - 0.06],
            [-w[i], y0, z0 - 0.06],
            [-w[i + 1], y1, z1 - 0.06],
            [w[i + 1], y1, z1 - 0.06],
            P.shell,
            0.9,
            1,
          );
        }
      }),
    0.75,
    TAU - 0.75,
  );
  if (tier >= 1)
    for (const s of [-1, 1])
      m.lathe(
        s * 1.6,
        0.1,
        3.9,
        [
          [0.14, 0],
          [0.06, 1, P.neon],
          [0.12, 1.05, P.neon],
          [0, 1.2],
        ],
        shade(P.shell, 0.95),
        { sides: 5 },
      );
}

const BUILD = [
  standingStones,
  theater,
  cathedral,
  operaHouse,
  museum,
  broadcastHall,
  artsCenter,
  holoTheater,
];

export function monument(m: Mesh, age: number, tier: number): void {
  m.at(0, 0, 0, 0, () => BUILD[age](m, tier), [0.76, 0.84, 0.92, 1][tier]);
}
