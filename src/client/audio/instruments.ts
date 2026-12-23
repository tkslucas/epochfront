import { drum, modal, piano, string, type Mode, type Render } from "./samples";

/** A blown, bowed or electric voice: oscillators shaped note by note. */
export interface Tone {
  /** Loudness of a partial at this frequency, `n` counted from 1. */
  spectrum(frequency: number, n: number): number;
  attack: number;
  release: number;
  /** Cents; one oscillator each. */
  detune?: number[];
  vibrato?: { rate: number; cents: number; delay: number };
  /** Lowpass in hertz; velocity opens it. */
  cutoff?: number;
  breath?: { level: number; ratio: number };
  /** Seconds to slide from the note before, if it is joined to this one. */
  glide?: number;
  /** How much a held note swells after its attack, 0-1. */
  swell?: number;
  /** Spreads the first two oscillators left and right. */
  wide?: boolean;
}

export interface Instrument {
  tone?: Tone;
  sample?: Render;
  /** False for drums that have one pitch only. */
  pitched?: boolean;
  gain: number;
  pan: number;
  /** Amount sent to the hall. */
  send: number;
  /** Seconds to silence a sample when its note ends; it rings if unset. */
  damp?: number;
  /** Lowpass in hertz at full velocity, for samples. */
  cutoff?: number;
  /** Echo time in seconds: tape, for the electric ages. */
  echo?: number;
}

type Formant = [center: number, width: number, gain: number];

const formants =
  (tilt: number, floor: number, peaks: Formant[]) => (f: number, n: number) =>
    (floor +
      peaks.reduce(
        (sum, [center, width, gain]) =>
          sum + gain * Math.exp(-(((f - center) / width) ** 2)),
        0,
      )) /
    n ** tilt;

const partials = (gains: number[]) => (_: number, n: number) =>
  gains[n - 1] ?? 0;

const VIOL = formants(1.05, 0.25, [
  [290, 120, 0.8],
  [480, 160, 0.9],
  [1050, 350, 0.5],
  [2300, 700, 0.14],
]);
const REED = formants(0.7, 0.3, [
  [1050, 420, 0.8],
  [2700, 600, 0.16],
]);
const BRASS = formants(0.75, 0.3, [
  [600, 350, 0.9],
  [1300, 600, 0.35],
]);
const VOWEL = formants(0.9, 0.05, [
  [520, 170, 1],
  [950, 220, 0.45],
  [2600, 400, 0.1],
]);
const SAW = (_: number, n: number) => 1 / n;

const bars =
  (ratios: number[], gains: number[], seconds: number) =>
  (f: number): Mode[] =>
    ratios.map((ratio, i) => ({
      ratio,
      gain: gains[i],
      seconds: (seconds * Math.min(1.5, (440 / f) ** 0.4)) / (1 + i * 0.9),
    }));

const LUTE_BODY: [number, number, number][] = [
  [118, 0.09, 0.5],
  [225, 0.07, 0.4],
  [410, 0.04, 0.25],
];

const lyre = string({ ring: 2.6, bright: 0.34, pluck: 0.31, modes: LUTE_BODY });
const lute = string({
  ring: 2.2,
  bright: 0.5,
  pluck: 0.19,
  course: 2.4,
  modes: LUTE_BODY,
});
const thump = (low: number, seconds: number, noise: number, color: number) =>
  drum({
    low,
    bend: low * 0.7,
    seconds,
    noise,
    color,
    hiss: 0.05,
    overtones: [1.59, 2.14, 2.65],
  });

const viol: Tone = {
  spectrum: VIOL,
  attack: 0.16,
  release: 0.28,
  detune: [-2.5, 2.5],
  vibrato: { rate: 4.6, cents: 5, delay: 0.7 },
  swell: 0.4,
};
const ensemble: Tone = {
  spectrum: VIOL,
  attack: 0.45,
  release: 0.8,
  detune: [-7, 7, 1.5],
  wide: true,
  vibrato: { rate: 5.1, cents: 7, delay: 0.3 },
  swell: 0.35,
};
const drone: Tone = {
  spectrum: formants(1.3, 0.3, [[300, 200, 1]]),
  attack: 1.8,
  release: 2,
  detune: [-3, 3],
  swell: 0.5,
  wide: true,
};
const brass: Tone = {
  spectrum: BRASS,
  attack: 0.06,
  release: 0.22,
  detune: [-3, 3],
  cutoff: 2300,
  vibrato: { rate: 4.9, cents: 5, delay: 0.5 },
  swell: 0.3,
};

/** Gains are set by measurement, so that equal velocities sound balanced. */
export const INSTRUMENTS: Record<string, Instrument> = {
  // Plucked and struck strings
  lyre: { sample: lyre, gain: 1, pan: 0.12, send: 0.3 },
  lyreLow: {
    sample: string({ ring: 2.8, bright: 0.22, pluck: 0.36, modes: LUTE_BODY }),
    gain: 0.75,
    pan: -0.2,
    send: 0.26,
  },
  kithara: {
    sample: string({ ring: 2.4, bright: 0.45, pluck: 0.24, modes: LUTE_BODY }),
    gain: 0.85,
    pan: -0.15,
    send: 0.26,
  },
  lute: { sample: lute, gain: 0.95, pan: -0.12, send: 0.24 },
  luteLow: {
    sample: string({
      ring: 2.4,
      bright: 0.36,
      pluck: 0.26,
      course: 2,
      modes: LUTE_BODY,
    }),
    gain: 0.75,
    pan: 0.2,
    send: 0.24,
  },
  harpsichord: {
    sample: string({ ring: 2.4, bright: 0.72, pluck: 0.14, course: 1.6 }),
    gain: 0.7,
    pan: 0.1,
    send: 0.2,
    damp: 0.16,
    cutoff: 5200,
  },
  harp: {
    sample: string({ ring: 3.4, bright: 0.4, pluck: 0.42 }),
    gain: 0.8,
    pan: -0.25,
    send: 0.4,
  },
  upright: {
    sample: string({
      ring: 1.7,
      bright: 0.12,
      pluck: 0.2,
      modes: [
        [95, 0.12, 0.6],
        [180, 0.08, 0.3],
      ],
    }),
    gain: 0.95,
    pan: 0.05,
    send: 0.08,
    damp: 0.12,
  },
  piano: {
    sample: piano,
    gain: 1,
    pan: 0.08,
    send: 0.22,
    damp: 0.35,
    cutoff: 5000,
  },
  pianoLow: {
    sample: piano,
    gain: 0.8,
    pan: -0.15,
    send: 0.2,
    damp: 0.35,
    cutoff: 2600,
  },

  // Bars and bells
  vibes: {
    sample: modal(bars([1, 3.98, 10.1], [1, 0.16, 0.03], 3.2), 3, 0.15, 0.2),
    gain: 0.8,
    pan: 0.25,
    send: 0.32,
    damp: 0.6,
  },
  celesta: {
    sample: modal(
      bars([1, 2, 4.1, 8.2], [1, 0.25, 0.12, 0.04], 2),
      2.2,
      0.15,
      0.2,
    ),
    gain: 0.7,
    pan: 0.2,
    send: 0.4,
  },
  glass: {
    sample: modal(bars([1, 2.32, 4.25], [1, 0.14, 0.05], 2.6), 2.6),
    gain: 0.5,
    pan: -0.28,
    send: 0.55,
  },
  bells: {
    sample: modal(
      bars([0.5, 1, 1.19, 2, 2.74, 4.1], [0.3, 1, 0.12, 0.4, 0.14, 0.05], 5),
      4,
    ),
    gain: 0.8,
    pan: 0.18,
    send: 0.55,
  },
  chimes: {
    sample: modal(
      bars([0.5, 1, 1.505, 2, 2.6, 3.3], [0.35, 1, 0.3, 0.5, 0.25, 0.12], 4.5),
      4,
    ),
    gain: 0.8,
    pan: 0.2,
    send: 0.5,
  },
  marimba: {
    sample: modal(bars([1, 3.95, 9.2], [1, 0.2, 0.05], 0.5), 0.6, 0.18, 0.6),
    gain: 1,
    pan: 0,
    send: 0.12,
  },
  timpani: {
    sample: modal(
      bars([1, 1.5, 1.99, 2.44, 2.9], [1, 0.55, 0.3, 0.16, 0.08], 1.7),
      2,
      0.2,
      1.2,
    ),
    gain: 1.1,
    pan: -0.1,
    send: 0.3,
  },

  // Winds
  flute: {
    tone: {
      spectrum: partials([1, 0.13, 0.05, 0.01]),
      attack: 0.09,
      release: 0.2,
      vibrato: { rate: 4.4, cents: 16, delay: 0.45 },
      breath: { level: 0.09, ratio: 1.6 },
      swell: 0.3,
    },
    gain: 0.75,
    pan: 0.22,
    send: 0.5,
  },
  recorder: {
    tone: {
      spectrum: partials([1, 0.06, 0.16, 0.02, 0.04]),
      attack: 0.045,
      release: 0.1,
      vibrato: { rate: 4.8, cents: 6, delay: 0.6 },
      breath: { level: 0.035, ratio: 2.1 },
      swell: 0.15,
    },
    gain: 0.65,
    pan: 0.18,
    send: 0.38,
  },
  aulos: {
    tone: {
      spectrum: REED,
      attack: 0.05,
      release: 0.12,
      vibrato: { rate: 5.2, cents: 11, delay: 0.4 },
      cutoff: 3200,
      swell: 0.25,
    },
    gain: 0.55,
    pan: 0.2,
    send: 0.34,
  },
  aulosDrone: {
    tone: {
      spectrum: REED,
      attack: 0.6,
      release: 0.7,
      cutoff: 1100,
      swell: 0.3,
    },
    gain: 0.2,
    pan: -0.1,
    send: 0.3,
  },
  shawm: {
    tone: {
      spectrum: REED,
      attack: 0.03,
      release: 0.12,
      detune: [-4, 4],
      vibrato: { rate: 5.4, cents: 9, delay: 0.3 },
      cutoff: 3000,
    },
    gain: 0.6,
    pan: -0.2,
    send: 0.3,
  },
  bullhorn: {
    tone: { ...brass, attack: 0.12, cutoff: 1100 },
    gain: 0.8,
    pan: -0.25,
    send: 0.42,
  },
  salpinx: {
    tone: { ...brass, cutoff: 1900 },
    gain: 0.75,
    pan: -0.25,
    send: 0.36,
  },
  sackbut: {
    tone: { ...brass, cutoff: 1700 },
    gain: 0.75,
    pan: -0.25,
    send: 0.34,
  },
  horn: {
    tone: { ...brass, attack: 0.09, cutoff: 1500 },
    gain: 0.85,
    pan: -0.25,
    send: 0.42,
  },
  trombone: { tone: brass, gain: 0.85, pan: -0.25, send: 0.26 },
  muted: {
    tone: {
      spectrum: formants(0.5, 0.15, [
        [1450, 480, 0.8],
        [520, 300, 0.9],
      ]),
      attack: 0.045,
      release: 0.14,
      vibrato: { rate: 5, cents: 13, delay: 0.45 },
      cutoff: 3000,
      swell: 0.2,
    },
    gain: 0.65,
    pan: 0.15,
    send: 0.32,
  },
  flugel: {
    tone: { ...brass, attack: 0.22, release: 0.5, cutoff: 1000 },
    gain: 0.35,
    pan: -0.3,
    send: 0.36,
  },

  // Bowed strings and voices
  viol: { tone: viol, gain: 0.65, pan: 0.15, send: 0.34 },
  violLow: {
    tone: { ...viol, cutoff: 1500 },
    gain: 0.75,
    pan: -0.18,
    send: 0.28,
  },
  vielle: {
    tone: { ...viol, attack: 0.1, detune: [-4, 4] },
    gain: 0.75,
    pan: 0.15,
    send: 0.4,
  },
  vielleLow: {
    tone: { ...viol, attack: 0.1, cutoff: 1500 },
    gain: 0.65,
    pan: -0.2,
    send: 0.36,
  },
  vielleDrone: {
    tone: { ...drone, spectrum: VIOL, cutoff: 900 },
    gain: 0.28,
    pan: -0.05,
    send: 0.3,
  },
  violin: {
    tone: {
      ...viol,
      attack: 0.12,
      vibrato: { rate: 5.6, cents: 14, delay: 0.25 },
      cutoff: 3600,
      glide: 0.07,
    },
    gain: 0.75,
    pan: 0.2,
    send: 0.38,
  },
  cello: {
    tone: {
      ...viol,
      attack: 0.1,
      vibrato: { rate: 5.2, cents: 11, delay: 0.3 },
      cutoff: 1900,
    },
    gain: 0.75,
    pan: -0.22,
    send: 0.32,
  },
  strings: {
    tone: { ...ensemble, cutoff: 1700 },
    gain: 0.45,
    pan: 0,
    send: 0.42,
  },
  choir: {
    tone: {
      spectrum: VOWEL,
      attack: 0.5,
      release: 0.9,
      detune: [-6, 6, 0],
      wide: true,
      vibrato: { rate: 4.9, cents: 9, delay: 0.3 },
      swell: 0.35,
    },
    gain: 0.5,
    pan: 0,
    send: 0.6,
  },
  drone: { tone: drone, gain: 0.35, pan: 0, send: 0.3 },
  tremor: {
    tone: { ...drone, attack: 1.2, cutoff: 500 },
    gain: 0.45,
    pan: 0,
    send: 0.25,
  },

  // Electric
  theremin: {
    tone: {
      spectrum: partials([1, 0.22, 0.07, 0.02]),
      attack: 0.14,
      release: 0.2,
      glide: 0.16,
      vibrato: { rate: 5.7, cents: 26, delay: 0.25 },
      swell: 0.3,
    },
    gain: 0.55,
    pan: 0.1,
    send: 0.5,
  },
  analog: {
    tone: {
      spectrum: SAW,
      attack: 1.1,
      release: 1.4,
      detune: [-9, 9],
      wide: true,
      cutoff: 620,
      swell: 0.4,
    },
    gain: 0.42,
    pan: 0,
    send: 0.4,
  },
  wide: {
    tone: {
      spectrum: formants(1.1, 0.4, [[420, 300, 0.6]]),
      attack: 1.3,
      release: 1.9,
      detune: [-8, 8],
      wide: true,
      cutoff: 1300,
      swell: 0.5,
    },
    gain: 0.45,
    pan: 0,
    send: 0.6,
  },
  glow: {
    tone: {
      spectrum: partials([1, 0.3, 0.16, 0.08, 0.04, 0.02]),
      attack: 0.35,
      release: 0.9,
      detune: [-5, 5],
      wide: true,
      vibrato: { rate: 4.6, cents: 7, delay: 0.6 },
      swell: 0.4,
    },
    gain: 0.65,
    pan: 0,
    send: 0.6,
  },
  tape: {
    sample: modal(bars([1, 1.41, 2.76], [1, 0.22, 0.08], 0.9), 1.2, 0.15),
    gain: 0.5,
    pan: -0.3,
    send: 0.3,
    echo: 0.375,
  },
  sequencer: {
    tone: { spectrum: SAW, attack: 0.006, release: 0.09, cutoff: 700 },
    gain: 0.5,
    pan: 0.2,
    send: 0.14,
  },
  sawBrass: {
    tone: {
      spectrum: SAW,
      attack: 0.07,
      release: 0.3,
      detune: [-8, 8],
      wide: true,
      cutoff: 1300,
      swell: 0.3,
    },
    gain: 0.6,
    pan: 0,
    send: 0.34,
  },
  sub: {
    tone: { spectrum: partials([1, 0.3, 0.1]), attack: 0.08, release: 0.5 },
    gain: 0.6,
    pan: 0,
    send: 0,
  },

  // Drums
  frameLow: {
    pitched: false,
    sample: thump(82, 0.6, 0.15, 900),
    gain: 1,
    pan: -0.08,
    send: 0.24,
  },
  frameHigh: {
    pitched: false,
    sample: drum({
      low: 290,
      bend: 60,
      seconds: 0.14,
      noise: 0.5,
      color: 2200,
      hiss: 0.09,
      overtones: [1.6, 2.3],
    }),
    gain: 0.5,
    pan: 0.12,
    send: 0.26,
  },
  shaker: {
    pitched: false,
    sample: drum({
      low: 0,
      seconds: 0.1,
      noise: 1,
      color: 4200,
      hiss: 0.09,
      attack: 0.02,
    }),
    gain: 0.25,
    pan: 0.32,
    send: 0.2,
  },
  krotala: {
    pitched: false,
    sample: drum({
      low: 1750,
      seconds: 0.07,
      noise: 0.35,
      color: 3200,
      hiss: 0.03,
      overtones: [1.47],
    }),
    gain: 0.3,
    pan: 0.32,
    send: 0.3,
  },
  tambourine: {
    pitched: false,
    sample: drum({ low: 0, seconds: 0.2, noise: 1, color: 5200, hiss: 0.18 }),
    gain: 0.25,
    pan: 0.3,
    send: 0.22,
  },
  taborLow: {
    pitched: false,
    sample: thump(98, 0.4, 0.2, 1100),
    gain: 1,
    pan: -0.12,
    send: 0.24,
  },
  taborHigh: {
    pitched: false,
    sample: drum({
      low: 210,
      bend: 70,
      seconds: 0.16,
      noise: 0.55,
      color: 2000,
      hiss: 0.12,
      overtones: [1.6],
    }),
    gain: 0.5,
    pan: 0.16,
    send: 0.24,
  },
  bassDrum: {
    pitched: false,
    sample: thump(56, 0.9, 0.1, 600),
    gain: 1.2,
    pan: 0,
    send: 0.3,
  },
  snare: {
    pitched: false,
    sample: drum({
      low: 185,
      bend: 40,
      seconds: 0.13,
      noise: 0.72,
      color: 2600,
      hiss: 0.2,
      overtones: [1.7],
    }),
    gain: 0.45,
    pan: 0.1,
    send: 0.22,
  },
  cymbal: {
    pitched: false,
    sample: drum({
      low: 0,
      seconds: 1.6,
      noise: 1,
      color: 5200,
      hiss: 1.8,
      attack: 0.004,
    }),
    gain: 0.3,
    pan: 0.25,
    send: 0.3,
  },
  kick: {
    pitched: false,
    sample: thump(58, 0.35, 0.1, 700),
    gain: 0.8,
    pan: 0,
    send: 0.06,
  },
  brush: {
    pitched: false,
    sample: drum({
      low: 190,
      seconds: 0.09,
      noise: 0.85,
      color: 2700,
      hiss: 0.16,
      attack: 0.006,
    }),
    gain: 0.3,
    pan: 0.14,
    send: 0.14,
  },
  brushSwirl: {
    pitched: false,
    sample: drum({
      low: 0,
      seconds: 0.5,
      noise: 1,
      color: 3000,
      hiss: 0.6,
      attack: 0.14,
    }),
    gain: 0.16,
    pan: 0.14,
    send: 0.12,
  },
  ride: {
    pitched: false,
    sample: drum({ low: 0, seconds: 0.6, noise: 1, color: 6000, hiss: 0.55 }),
    gain: 0.18,
    pan: 0.32,
    send: 0.14,
  },
  heart: {
    pitched: false,
    sample: thump(50, 0.4, 0, 400),
    gain: 1,
    pan: 0,
    send: 0.1,
  },
  subKick: {
    pitched: false,
    sample: thump(46, 0.6, 0.02, 500),
    gain: 1,
    pan: 0,
    send: 0.12,
  },
  deepTom: {
    pitched: false,
    sample: thump(92, 0.5, 0.06, 900),
    gain: 1,
    pan: -0.2,
    send: 0.4,
  },
  static: {
    pitched: false,
    sample: drum({ low: 0, seconds: 0.2, noise: 1, color: 1900, hiss: 0.16 }),
    gain: 0.2,
    pan: -0.24,
    send: 0.24,
  },
  geiger: {
    pitched: false,
    sample: drum({
      low: 2100,
      seconds: 0.02,
      noise: 0.5,
      color: 3200,
      hiss: 0.012,
    }),
    gain: 0.15,
    pan: 0.36,
    send: 0.2,
  },

  // Only for cues
  tick: {
    pitched: false,
    sample: drum({
      low: 1150,
      bend: 500,
      seconds: 0.035,
      noise: 0.3,
      color: 2400,
      hiss: 0.012,
    }),
    gain: 0.5,
    pan: 0,
    send: 0,
  },
  blip: {
    sample: modal(bars([1, 3.9], [1, 0.18], 0.1), 0.1, 0.2, 0.3),
    gain: 0.7,
    pan: 0,
    send: 0,
  },
  thud: {
    pitched: false,
    sample: drum({
      low: 118,
      bend: 50,
      seconds: 0.07,
      noise: 0.25,
      color: 700,
      hiss: 0.03,
    }),
    gain: 1,
    pan: 0,
    send: 0,
  },
  stone: {
    pitched: false,
    sample: drum({
      low: 165,
      bend: 150,
      seconds: 0.09,
      noise: 0.45,
      color: 1500,
      hiss: 0.05,
      overtones: [2.7, 4.3],
    }),
    gain: 1,
    pan: 0,
    send: 0.03,
  },
  chisel: {
    pitched: false,
    sample: drum({
      low: 1320,
      seconds: 0.14,
      noise: 0.35,
      color: 2800,
      hiss: 0.02,
      overtones: [1.52, 2.31],
    }),
    gain: 0.5,
    pan: 0.1,
    send: 0.34,
  },
  anvil: {
    sample: modal(
      bars([1, 1.47, 2.09, 2.56], [1, 0.7, 0.4, 0.3], 0.7),
      0.8,
      0.14,
      0.8,
    ),
    gain: 0.4,
    pan: 0.05,
    send: 0.3,
  },
  swell: {
    pitched: false,
    sample: drum({
      low: 0,
      seconds: 1.5,
      noise: 1,
      color: 4200,
      hiss: 3.4,
      attack: 1.45,
    }),
    gain: 0.25,
    pan: 0,
    send: 0.4,
    damp: 0.12,
  },
  siren: {
    tone: {
      spectrum: REED,
      attack: 0.012,
      release: 0.06,
      detune: [-5, 5],
      cutoff: 2400,
    },
    gain: 0.6,
    pan: 0,
    send: 0.14,
  },
};
