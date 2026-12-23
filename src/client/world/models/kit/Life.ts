import { SKIRT, type Mesh, type V2, type V3 } from "./Mesh";
import {
  arc,
  Beat,
  glow,
  loose,
  ride,
  Run,
  slide,
  spin,
  swing,
  track,
  walk,
} from "./Motion";
import { lit, P, type Paint, plain } from "./Paint";

const TAU = Math.PI * 2;
const WARN = lit(P.red, 1);

/** What people wear, by age. */
const DRESS: readonly (readonly Paint[])[] = [
  [P.hide, P.cloth, P.owner, P.terracottaDark],
  [P.owner, P.ochre, P.cloth, P.timber, P.terracottaDark],
  [P.owner, P.white, P.rose, P.black, P.ochre],
  [P.black, P.slateDark, P.owner, P.cloth, P.timber],
  [P.white, P.owner, P.slate, P.black, P.ochre],
];

export const dressOf = (m: Mesh, age: number): Paint =>
  m.pick(DRESS[Math.min(DRESS.length - 1, age)]);

/** Someone on two legs at the origin who looks toward +z, for `walk` and `track` to move. */
export function figure(m: Mesh, h: number, p: Paint): void {
  const coat = plain(p);
  for (const s of [-1, 1])
    m.box(s * h * 0.09, 0, 0, h * 0.12, h * 0.44, h * 0.14, P.timberDark, {
      top: false,
    });
  m.lathe(
    0,
    h * 0.36,
    0,
    [
      [h * 0.2, 0],
      [h * 0.09, h * 0.42],
    ],
    coat,
    { sides: 4, sz: 0.75 },
  );
  m.box(0, h * 0.74, 0, h * 0.2, h * 0.22, h * 0.2, P.rose, {
    top: P.timberDark,
  });
}

/** How high a person's hips are, as a share of their height. */
const HIP = 0.44;

/** Where a way is `s` units from its start, and which way it leads there. */
function along(path: readonly V3[], s: number): { at: V3; ry: number } {
  let left = s;
  for (let i = 1; ; i++) {
    const [a, b] = [path[i - 1], path[i]];
    const far = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    if (left <= far || i === path.length - 1) {
      const k = Math.min(1, left / far);
      return {
        at: [
          a[0] + (b[0] - a[0]) * k,
          a[1] + (b[1] - a[1]) * k,
          a[2] + (b[2] - a[2]) * k,
        ],
        ry: Math.atan2(b[0] - a[0], b[2] - a[2]),
      };
    }
    left -= far;
  }
}

const lengthOf = (path: readonly V3[]): number =>
  path.reduce(
    (sum, p, i) =>
      i === 0
        ? 0
        : sum +
          Math.hypot(
            p[0] - path[i - 1][0],
            p[1] - path[i - 1][1],
            p[2] - path[i - 1][2],
          ),
    0,
  );

/** What `draw` makes at the origin, looking toward +z, goes along a way. */
export function follow(
  m: Mesh,
  path: readonly V3[],
  o: { speed: number; run?: Run; phase?: number; legs?: number },
  draw: () => void,
): void {
  const { speed, run = Run.Through, phase = 0, legs = 0 } = o;
  const u = phase - Math.floor(phase);
  // Drawn where it is when the clock stands at 0, which is where it stays from afar.
  const { at, ry } = along(
    path,
    lengthOf(path) * (run === Run.Shuttle ? Math.min(1, u * 2) : u),
  );
  m.move(
    track(at, [Math.sin(ry), 0, Math.cos(ry)], path, speed, run, u, legs),
    () => m.at(at[0], at[1], at[2], ry, draw),
  );
}

/** Someone who walks from place to place, turns around and walks back. */
export function stroller(
  m: Mesh,
  path: readonly V3[],
  o: { h?: number; paint?: Paint; age?: number; speed?: number } = {},
): void {
  const h = o.h ?? 0.3;
  const speed = o.speed ?? h * m.range(0.85, 1.25);
  const p = o.paint ?? dressOf(m, o.age ?? 1);
  const phase = m.random();
  if (path.length > 2) {
    follow(m, path, { speed, run: Run.Shuttle, phase, legs: h * HIP }, () =>
      figure(m, h, p),
    );
    return;
  }
  const [a, b] = path;
  const far = lengthOf(path);
  const flat = Math.hypot(b[0] - a[0], b[2] - a[2]);
  m.at(
    (a[0] + b[0]) / 2,
    (a[1] + b[1]) / 2,
    (a[2] + b[2]) / 2,
    Math.atan2(b[0] - a[0], b[2] - a[2]),
    () =>
      m.move(
        walk(
          [0, 0, 0],
          [0, (b[1] - a[1]) / far, flat / far],
          far / 2,
          speed,
          h * HIP,
          phase,
        ),
        () => figure(m, h, p),
      ),
  );
}

/** People who go one behind the other along a closed way. */
export function procession(
  m: Mesh,
  path: readonly V3[],
  count: number,
  o: {
    h?: number;
    paint?: Paint;
    age?: number;
    speed?: number;
    gap?: number;
  } = {},
): void {
  const h = o.h ?? 0.3;
  for (let i = 0; i < count; i++)
    follow(
      m,
      path,
      {
        speed: o.speed ?? h * 0.8,
        run: Run.Round,
        phase: i * (o.gap ?? 1 / count),
        legs: h * HIP,
      },
      () => figure(m, h, o.paint ?? dressOf(m, o.age ?? 1)),
    );
}

/** A horse that trots on the spot, looking toward +z; `follow` moves it on. */
export function pony(m: Mesh, x: number, z: number, p: Paint): void {
  m.at(x, 0, z, 0, () => {
    for (const q of [-0.09, 0.09])
      m.move(swing([0, 0.16, q], [1, 0, 0], 0.7, 9, 0, q * 20 + x * 9), () =>
        m.box(0, 0, q, 0.09, 0.17, 0.035, p, { top: false }),
      );
    m.box(0, 0.15, 0, 0.11, 0.12, 0.3, p, { taper: [0.8, 0.94] });
    m.box(0, 0.22, 0.15, 0.06, 0.18, 0.08, p, { lean: [0, 0.06] });
    m.box(0, 0.36, 0.24, 0.06, 0.07, 0.14, p);
  });
}

/** A loaded wagon behind its horse, its driver on the front. */
export function wagon(m: Mesh, load: Paint, coat: Paint = P.timber): void {
  pony(m, 0, 0.36, coat);
  for (const s of [-1, 1]) {
    m.beam([s * 0.09, 0.17, 0], [s * 0.07, 0.24, 0.42], 0.025, P.wood);
    m.move(spin([s * 0.17, 0.1, -0.2], [1, 0, 0], 4), () =>
      m.at(s * 0.17, 0.1, -0.2, Math.PI / 2, () => {
        for (const a of [0, Math.PI / 4])
          m.pose({ rz: a }, () =>
            m.box(0, -0.1, 0, 0.2, 0.2, 0.035, P.timberDark, { bottom: true }),
          );
      }),
    );
  }
  m.box(0, 0.12, -0.2, 0.27, 0.11, 0.5, P.woodLight, {
    taper: [1.12, 1.06],
    bottom: true,
  });
  m.blob(0, 0.24, -0.26, [0.14, 0.11, 0.18], load, { rough: 0.15 });
  m.at(0, 0.22, 0.02, 0, () => figure(m, 0.24, P.owner));
}

/** Soldiers in twos, spears up, who march along a way. */
export function squad(
  m: Mesh,
  path: readonly V3[],
  rows: number,
  o: {
    h?: number;
    speed?: number;
    run?: Run;
    phase?: number;
    wide?: number;
    paint?: Paint;
  } = {},
): void {
  const h = o.h ?? 0.3;
  const far = lengthOf(path);
  m.aside(() => {
    for (let i = 0; i < rows; i++)
      for (const s of [-1, 1])
        follow(
          m,
          beside(path, s * (o.wide ?? 0.1)),
          {
            speed: o.speed ?? h * 0.85,
            run: o.run ?? Run.Through,
            phase: ((o.phase ?? 0.5) - (i * h * 0.95) / far + 2) % 1,
            legs: h * HIP,
          },
          () => {
            figure(m, h, o.paint ?? P.owner);
            m.box(
              s * h * 0.26,
              h * 0.2,
              h * 0.1,
              0.03,
              h * 1.4,
              0.03,
              P.timberDark,
              {
                top: P.steel,
              },
            );
          },
        );
  });
}

/** Someone at work toward `ry`, who raises a tool and lets it fall. */
export function worker(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  ry: number,
  o: { h?: number; paint?: Paint; speed?: number; tool?: Paint } = {},
): void {
  const h = o.h ?? 0.3;
  m.at(x, y, z, ry, () => {
    figure(m, h, o.paint ?? P.owner);
    m.move(
      swing(
        [0, h * 0.68, 0],
        [1, 0, 0],
        -1.7,
        o.speed ?? 3.6,
        Beat.Stroke,
        m.phase(),
      ),
      () => {
        const hand: V3 = [0, h * 0.5, h * 0.62];
        m.beam([0, h * 0.66, 0], hand, h * 0.1, P.rose);
        m.beam(hand, [0, h * 0.42, h * 1.0], h * 0.07, P.timber);
        m.box(
          0,
          h * 0.32,
          h * 1.02,
          h * 0.12,
          h * 0.2,
          h * 0.12,
          o.tool ?? P.ironDark,
          {
            bottom: true,
          },
        );
      },
    );
  });
}

/** A closed way around a middle, for `procession` and `Run.Round`. */
export const ringPath = (
  x: number,
  y: number,
  z: number,
  r: number,
  n = 16,
  sz = 1,
): V3[] =>
  Array.from({ length: n + 1 }, (_, i): V3 => [
    x + Math.sin((i / n) * TAU) * r,
    y,
    z + Math.cos((i / n) * TAU) * r * sz,
  ]);

const CELL = 0.14;
const SIDE = 104;

/**
 * People who walk wherever a finished model leaves level room for it. `high` is
 * the highest floor they take, `keep` how far from the middle they stay.
 */
export function folk(
  m: Mesh,
  age: number,
  count: number,
  o: { h?: number; high?: number; low?: number; reach?: number } = {},
): void {
  if (count <= 0) return;
  const tops = m.tops(CELL, SIDE);
  const at = (x: number, z: number): number => {
    const i = Math.round(x / CELL + SIDE / 2 - 0.5);
    const j = Math.round(z / CELL + SIDE / 2 - 0.5);
    return i < 0 || j < 0 || i >= SIDE || j >= SIDE
      ? -Infinity
      : tops[j * SIDE + i];
  };
  const high = o.high ?? 0.34;
  const low = o.low ?? -SKIRT;
  /** Whether someone fits there on a floor of that height. */
  const free = (x: number, z: number, y: number): boolean =>
    [0, 1, 2, 3, 4].every((k) => {
      const r = k === 0 ? 0 : 0.15;
      const top = at(x + Math.sin(k * 1.571) * r, z + Math.cos(k * 1.571) * r);
      return Math.abs(top - y) < 0.045;
    });
  m.aside(() => {
    const ways: { a: V3; b: V3; far: number }[] = [];
    for (let t = 0; t < 320; t++) {
      const r = Math.sqrt(m.random()) * (o.reach ?? 6.8);
      const q = m.random() * TAU;
      const [x, z] = [Math.sin(q) * r, Math.cos(q) * r];
      const y = at(x, z);
      if (!(y > low && y <= high) || !free(x, z, y)) continue;
      const turn = m.random() * TAU;
      const [dx, dz] = [Math.sin(turn), Math.cos(turn)];
      const go = (s: number): number => {
        let d = 0;
        while (
          d < 2.2 &&
          free(x + dx * s * (d + CELL), z + dz * s * (d + CELL), y)
        )
          d += CELL;
        return d;
      };
      const [f, b] = [go(1), go(-1)];
      if (f + b < 0.7) continue;
      ways.push({
        a: [x - dx * b, y, z - dz * b],
        b: [x + dx * f, y, z + dz * f],
        far: f + b,
      });
    }
    ways.sort((p, q) => q.far - p.far);
    const taken: typeof ways = [];
    const middle = (w: (typeof ways)[number]): V2 => [
      (w.a[0] + w.b[0]) / 2,
      (w.a[2] + w.b[2]) / 2,
    ];
    for (const gap of [1.1, 0.55])
      for (const w of ways) {
        if (taken.length >= count) return;
        const [x, z] = middle(w);
        if (
          taken.some((v) => {
            const [p, q] = middle(v);
            return Math.hypot(p - x, q - z) < gap;
          })
        )
          continue;
        taken.push(w);
        stroller(m, [w.a, w.b], { h: o.h, age });
      }
  });
}

/** Birds that circle around (x, z), beating their wings now and then. */
export function flock(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  r: number,
  count: number,
  o: { paint?: Paint; size?: number; speed?: number } = {},
): void {
  const p = o.paint ?? P.white;
  const s = o.size ?? 0.17;
  m.aside(() => {
    const way = m.chance(0.5) ? 1 : -1;
    for (let i = 0; i < count; i++) {
      const a = (i / count) * 2.4 + m.range(-0.3, 0.3);
      const far = r * m.range(0.7, 1);
      const up = y + m.range(-0.5, 0.5);
      const pace = ((o.speed ?? 0.9) / r) * way;
      m.move(loose(spin([x, up, z], [0, 1, 0], pace, a)), () =>
        m.move(slide([0, 0.22, 0], m.range(0.5, 0.8), 0, i * 2), () =>
          m.pose(
            { x: x + far, y: up, z, ry: way > 0 ? Math.PI : 0, rz: way * 0.3 },
            () => {
              m.tri(
                [-s * 0.16, 0, -s * 0.5],
                [0, s * 0.1, s * 0.6],
                [s * 0.16, 0, -s * 0.5],
                p,
              );
              m.tri(
                [s * 0.16, 0, -s * 0.5],
                [0, -s * 0.12, s * 0.6],
                [-s * 0.16, 0, -s * 0.5],
                p,
              );
              for (const q of [1, -1])
                m.move(
                  swing([0, 0, 0], [0, 0, q], 0.7, 8 + (i % 3), 3, i * 1.3),
                  () => {
                    const tip: V3 = [q * s * 1.1, s * 0.12, -s * 0.25];
                    const [f, b]: V3[] = [
                      [0, 0, s * 0.3],
                      [0, 0, -s * 0.2],
                    ];
                    m.tri(f, tip, b, p);
                    m.tri(b, tip, f, p, 0.8, 0.8, 0.8);
                  },
                );
            },
          ),
        ),
      );
    }
  });
}

/** Drops thrown up over and over, `out` to the sides and `up` high. */
export function spray(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  o: {
    count?: number;
    up?: number;
    out?: number;
    size?: number;
    paint?: Paint;
    speed?: number;
    /** Only toward here instead of all around. */
    way?: V2;
  } = {},
): void {
  const n = o.count ?? 6;
  const up = o.up ?? 0.35;
  const out = o.out ?? 0.2;
  const s = o.size ?? 0.05;
  m.aside(() => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU + m.range(-0.3, 0.3);
      const to: V2 = o.way
        ? [
            o.way[0] * m.range(0.7, 1.2) + m.range(-0.3, 0.3) * out,
            o.way[1] * m.range(0.7, 1.2) + m.range(-0.3, 0.3) * out,
          ]
        : [Math.sin(a) * out, Math.cos(a) * out];
      const rise = up * m.range(3.2, 4.4);
      m.move(
        arc([x, y, z], [to[0], rise, to[1]], rise, o.speed ?? 0.9, i / n),
        () =>
          m.lathe(
            x,
            y - s * 0.6,
            z,
            [
              [s * 0.7, 0],
              [0, s * 1.4],
            ],
            o.paint ?? P.foam,
            {
              sides: 3,
              rot: i,
            },
          ),
      );
    }
  });
}

/** The same way, `d` to the right of it. */
export const beside = (path: readonly V3[], d: number): V3[] =>
  path.map(([x, y, z], i) => {
    const a = path[Math.max(0, i - 1)];
    const b = path[Math.min(path.length - 1, i + 1)];
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1;
    return [x - ((b[2] - a[2]) / l) * d, y, z + ((b[0] - a[0]) / l) * d];
  });

/** What `draw` makes at the origin swims, flies or drifts round and round a middle, one for each phase. */
export function rounds(
  m: Mesh,
  [x, y, z]: V3,
  r: number,
  speed: number,
  phases: readonly number[],
  draw: (i: number) => void,
  sz = 1,
): void {
  const way = ringPath(x, y, z, r, 16, sz);
  if (speed < 0) way.reverse();
  phases.forEach((phase, i) =>
    follow(m, way, { speed: Math.abs(speed), run: Run.Round, phase }, () =>
      draw(i),
    ),
  );
}

/** Petals, leaves or snow that sink from around (x, y, z) and drift off along `way`. */
export function petals(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  count: number,
  o: {
    paint: readonly Paint[];
    wide?: number;
    down?: number;
    way?: V2;
    size?: number;
  },
): void {
  const { wide = 0.4, down = y, way = [0.8, 0.25], size = 0.05 } = o;
  m.aside(() => {
    for (let i = 0; i < count; i++) {
      const [a, b] = [m.range(-wide, wide), m.range(-wide, wide)];
      const k = m.range(0.6, 1.3);
      const at: V3 = [x + a, y + m.range(-0.15, 0.15), z + b];
      m.move(
        arc(
          at,
          [way[0] * k, -down * 0.45, way[1] * k],
          down * 0.55,
          m.range(0.1, 0.16),
          m.random(),
        ),
        () =>
          m.pose({ x: at[0], y: at[1], z: at[2], ry: i, rx: 0.5 }, () =>
            m.quad(
              [-size / 2, 0, size / 2],
              [size / 2, 0, size / 2],
              [size / 2, 0, -size / 2],
              [-size / 2, 0, -size / 2],
              m.pick(o.paint),
            ),
          ),
      );
    }
  });
}

/** Foam that runs down a way of water, `w` wide. */
export function rapids(
  m: Mesh,
  path: readonly V3[],
  count: number,
  w: number,
  o: { speed?: number; size?: number } = {},
): void {
  const size = o.size ?? 0.07;
  m.aside(() => {
    for (let i = 0; i < count; i++) {
      const off = m.range(-0.4, 0.4) * w;
      follow(
        m,
        path,
        { speed: o.speed ?? 0.9, phase: (i + m.random() * 0.6) / count },
        () =>
          m.box(off, 0, 0, size * m.range(0.8, 1.6), 0.03, size * 2.4, P.foam, {
            taper: 0.5,
          }),
      );
    }
  });
}

/** A red lamp on a high tip that slowly comes and goes. */
export function beacon(
  m: Mesh,
  x: number,
  y: number,
  z: number,
  s = 0.1,
): void {
  m.move(glow(1.5, 0.9, m.phase(x, z)), () =>
    m.box(x, y, z, s, s, s, WARN, { bottom: true }),
  );
}

/** Things that go one way along a line from `a` to `b`, one for each phase, as `draw` makes them at the origin looking toward +z. */
export function traffic(
  m: Mesh,
  a: V3,
  b: V3,
  speed: number,
  phases: readonly number[],
  draw: (i: number) => void,
): void {
  const far = lengthOf([a, b]);
  phases.forEach((phase, i) => {
    const { at, ry } = along([a, b], far * phase);
    m.move(
      ride(
        at,
        [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2],
        [(b[0] - a[0]) / far, (b[1] - a[1]) / far, (b[2] - a[2]) / far],
        far / 2,
        speed,
        phase,
      ),
      () => m.at(at[0], at[1], at[2], ry, () => draw(i)),
    );
  });
}
