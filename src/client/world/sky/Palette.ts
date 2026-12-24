type Rgb = readonly [number, number, number];

/** All that the hour decides about the light, in linear colors. */
export interface Light {
  /** The sun's or the moon's, dark while they take turns. */
  sun: Rgb;
  /** From above, all around. */
  sky: Rgb;
  /** What the land throws back, against midday. */
  bounce: Rgb;
  /** What distance fades into. */
  haze: Rgb;
  /** The sky that water and glass mirror: at the horizon, and overhead. */
  low: Rgb;
  high: Rgb;
  cloud: Rgb;
  /** 0 by day to 1 by night. */
  night: number;
  /** How many of the lamps are lit, and what share of the windows. */
  lamps: number;
  windows: number;
  mist: number;
}

const KEYS: readonly (readonly [number, Light])[] = [
  [
    0,
    {
      sun: [1.15, 0.6, 0.38],
      sky: [0.5, 0.47, 0.64],
      bounce: [0.86, 0.74, 0.74],
      haze: [1.02, 0.7, 0.58],
      low: [1, 0.66, 0.5],
      high: [0.3, 0.36, 0.6],
      cloud: [1.05, 0.7, 0.6],
      night: 0.1,
      lamps: 0.45,
      windows: 0.24,
      mist: 0.46,
    },
  ],
  [
    0.035,
    {
      sun: [1.74, 1.1, 0.62],
      sky: [0.5, 0.54, 0.7],
      bounce: [1, 0.9, 0.82],
      haze: [1.06, 0.86, 0.66],
      low: [1, 0.84, 0.66],
      high: [0.24, 0.42, 0.7],
      cloud: [1.1, 0.92, 0.74],
      night: 0,
      lamps: 0.1,
      windows: 0.16,
      mist: 0.34,
    },
  ],
  [
    0.1,
    {
      sun: [1.68, 1.3, 0.88],
      sky: [0.5, 0.61, 0.76],
      bounce: [1, 1, 1],
      haze: [0.76, 0.82, 0.84],
      low: [0.9, 0.9, 0.85],
      high: [0.2, 0.43, 0.74],
      cloud: [1, 0.96, 0.9],
      night: 0,
      lamps: 0,
      windows: 0.1,
      mist: 0.05,
    },
  ],
  [
    0.3,
    {
      sun: [1.62, 1.39, 1.04],
      sky: [0.5, 0.62, 0.77],
      bounce: [1, 1, 1],
      haze: [0.7, 0.8, 0.86],
      low: [0.86, 0.9, 0.88],
      high: [0.2, 0.44, 0.74],
      cloud: [1, 0.97, 0.92],
      night: 0,
      lamps: 0,
      windows: 0.1,
      mist: 0,
    },
  ],
  [
    0.47,
    {
      sun: [1.66, 1.34, 0.92],
      sky: [0.5, 0.61, 0.75],
      bounce: [1, 1, 1],
      haze: [0.74, 0.8, 0.82],
      low: [0.9, 0.89, 0.83],
      high: [0.2, 0.43, 0.72],
      cloud: [1, 0.96, 0.89],
      night: 0,
      lamps: 0,
      windows: 0.12,
      mist: 0,
    },
  ],
  [
    0.555,
    {
      sun: [1.86, 1.16, 0.56],
      sky: [0.5, 0.52, 0.68],
      bounce: [1.08, 0.92, 0.8],
      haze: [1, 0.78, 0.54],
      low: [1.1, 0.82, 0.52],
      high: [0.3, 0.4, 0.62],
      cloud: [1.05, 0.84, 0.6],
      night: 0,
      lamps: 0.08,
      windows: 0.2,
      mist: 0,
    },
  ],
  [
    0.6,
    {
      sun: [1.7, 0.8, 0.36],
      sky: [0.5, 0.42, 0.62],
      bounce: [0.92, 0.68, 0.66],
      haze: [0.92, 0.54, 0.42],
      low: [1.05, 0.58, 0.38],
      high: [0.36, 0.32, 0.54],
      cloud: [0.74, 0.46, 0.42],
      night: 0.14,
      lamps: 0.45,
      windows: 0.42,
      mist: 0,
    },
  ],
  [
    0.645,
    {
      sun: [0, 0, 0],
      sky: [0.42, 0.38, 0.64],
      bounce: [0.56, 0.48, 0.64],
      haze: [0.36, 0.27, 0.4],
      low: [0.6, 0.36, 0.42],
      high: [0.16, 0.17, 0.38],
      cloud: [0.36, 0.25, 0.36],
      night: 0.6,
      lamps: 0.85,
      windows: 0.62,
      mist: 0,
    },
  ],
  [
    0.7,
    {
      sun: [0.34, 0.45, 0.72],
      sky: [0.22, 0.29, 0.48],
      bounce: [0.27, 0.33, 0.52],
      haze: [0.06, 0.1, 0.19],
      low: [0.16, 0.23, 0.38],
      high: [0.03, 0.065, 0.16],
      cloud: [0.13, 0.18, 0.3],
      night: 1,
      lamps: 1,
      windows: 0.6,
      mist: 0,
    },
  ],
  [
    0.8,
    {
      sun: [0.42, 0.55, 0.84],
      sky: [0.2, 0.275, 0.45],
      bounce: [0.25, 0.32, 0.5],
      haze: [0.055, 0.09, 0.17],
      low: [0.16, 0.23, 0.37],
      high: [0.028, 0.06, 0.15],
      cloud: [0.13, 0.18, 0.3],
      night: 1,
      lamps: 1,
      windows: 0.46,
      mist: 0,
    },
  ],
  [
    0.91,
    {
      sun: [0.34, 0.45, 0.72],
      sky: [0.23, 0.3, 0.48],
      bounce: [0.28, 0.34, 0.54],
      haze: [0.1, 0.14, 0.24],
      low: [0.2, 0.27, 0.42],
      high: [0.04, 0.08, 0.18],
      cloud: [0.15, 0.2, 0.32],
      night: 1,
      lamps: 1,
      windows: 0.32,
      mist: 0.12,
    },
  ],
  [
    0.972,
    {
      sun: [0, 0, 0],
      sky: [0.4, 0.42, 0.62],
      bounce: [0.52, 0.52, 0.68],
      haze: [0.52, 0.45, 0.54],
      low: [0.66, 0.5, 0.54],
      high: [0.15, 0.2, 0.42],
      cloud: [0.42, 0.34, 0.42],
      night: 0.5,
      lamps: 0.8,
      windows: 0.32,
      mist: 0.4,
    },
  ],
];

const NAMES = Object.keys(KEYS[0][1]) as (keyof Light)[];

/** The light at an hour, between the two moments painted around it. */
export function lightAt(hour: number): Light {
  let i = KEYS.length - 1;
  while (KEYS[i][0] > hour) i--;
  const [from, a] = KEYS[i];
  const [to, b] = KEYS[(i + 1) % KEYS.length];
  const t = (hour - from) / ((to === 0 ? 1 : to) - from);
  const mix = (x: number, y: number) => x + (y - x) * t;
  const out = {} as Record<keyof Light, number | Rgb>;
  for (const name of NAMES) {
    const x = a[name];
    const y = b[name];
    out[name] =
      typeof x === "number"
        ? mix(x, y as number)
        : ([0, 1, 2].map((c) => mix(x[c], (y as Rgb)[c])) as unknown as Rgb);
  }
  return out as unknown as Light;
}
