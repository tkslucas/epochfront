export const CUE_NAMES = [
  "eureka",
  "tech",
  "age",
  "doctrine",
  "golden_age",
  "village",
  "landmark",
  "resource",
  "wonder_started",
  "wonder_built",
  "wonder_lost",
  "wonder_taken",
  "conquest",
  "voyage",
  "countdown",
  "alarm",
  "victory",
  "defeat",
  "click",
  "open",
  "close",
  "deny",
  "place",
] as const;

export type CueName = (typeof CUE_NAMES)[number];

export interface CueNote {
  instrument: string;
  /** Seconds. */
  at: number;
  dur: number;
  /** Semitones from the tonic, which lies between A3 and G sharp 4. */
  step: number;
  velocity: number;
}

export interface Cue {
  notes: CueNote[];
  /** Seconds the music steps back; 0 leaves it alone. */
  duck: number;
  /** Interface sounds answer at once; the rest wait for the grid. */
  instant?: boolean;
}

/** What each age plucks when it learns something. */
const PLUCKS = [
  "lyre",
  "kithara",
  "lute",
  "harpsichord",
  "piano",
  "vibes",
  "tape",
  "glass",
];

const chord = (
  instrument: string,
  at: number,
  dur: number,
  steps: number[],
  velocity: number,
): CueNote[] => steps.map((step) => ({ instrument, at, dur, step, velocity }));

const run = (
  instrument: string,
  at: number,
  gap: number,
  dur: number,
  steps: number[],
  from: number,
  to = from,
): CueNote[] =>
  steps.map((step, i) => ({
    instrument,
    at: at + i * gap,
    dur,
    step,
    velocity: from + ((to - from) * i) / Math.max(1, steps.length - 1),
  }));

const roll = (step: number, at: number, seconds: number, to: number) =>
  run("timpani", at, seconds / 12, 0.2, Array(12).fill(step), 0.12, to);

/** Loudness by measurement: music sits near -23 LUFS, the great moments at -17. */
const LEVELS: Record<CueName, number> = {
  click: 1.8,
  open: 1.3,
  close: 1.3,
  deny: 0.8,
  place: 0.7,
  eureka: 0.9,
  tech: 0.85,
  village: 1.3,
  resource: 0.7,
  landmark: 1,
  doctrine: 0.9,
  golden_age: 0.88,
  wonder_started: 1.05,
  wonder_built: 0.7,
  wonder_lost: 1.5,
  wonder_taken: 0.7,
  conquest: 0.72,
  voyage: 1,
  countdown: 0.95,
  alarm: 2.4,
  age: 0.76,
  victory: 0.58,
  defeat: 1.35,
};

export function cueNotes(name: CueName, age: number): Cue & { level: number } {
  return { ...written(name, age), level: LEVELS[name] };
}

function written(name: CueName, age: number): Cue {
  const pluck = PLUCKS[age] ?? "harp";
  switch (name) {
    case "click":
      return {
        instant: true,
        duck: 0,
        notes: chord("tick", 0, 0.04, [0], 0.5),
      };
    case "open":
      return {
        instant: true,
        duck: 0,
        notes: [
          ...chord("blip", 0, 0.05, [12], 0.42),
          ...chord("blip", 0.045, 0.06, [19], 0.5),
        ],
      };
    case "close":
      return {
        instant: true,
        duck: 0,
        notes: [
          ...chord("blip", 0, 0.05, [19], 0.42),
          ...chord("blip", 0.045, 0.06, [12], 0.42),
        ],
      };
    case "deny":
      return {
        instant: true,
        duck: 0,
        notes: [
          ...chord("thud", 0, 0.05, [0], 0.7),
          ...chord("thud", 0.068, 0.05, [0], 0.55),
        ],
      };
    case "place":
      return {
        instant: true,
        duck: 0,
        notes: chord("stone", 0, 0.1, [0], 0.85),
      };

    case "eureka":
      return {
        duck: 0.6,
        notes: [
          ...run("celesta", 0, 0.065, 0.5, [12, 14, 19], 0.5, 0.65),
          ...chord("celesta", 0.2, 1, [26, 31], 0.7),
        ],
      };
    case "tech":
      return {
        duck: 0.7,
        notes: [
          ...run(pluck, 0, 0.055, 1, [-5, 0, 7, 12], 0.55, 0.7),
          ...chord(pluck, 0.36, 1, [14], 0.6),
          ...chord("chimes", 0.36, 1, [19], 0.32),
        ],
      };
    case "village":
      return {
        duck: 0.6,
        notes: [
          ...chord("flute", 0, 0.11, [7], 0.6),
          ...chord("flute", 0.13, 0.08, [5], 0.5),
          ...chord("flute", 0.24, 0.12, [7], 0.6),
          ...chord("flute", 0.4, 0.42, [12], 0.7),
          ...chord("frameHigh", 0.0, 0.1, [0], 0.4),
          ...chord("frameHigh", 0.24, 0.1, [0], 0.35),
          ...chord("frameLow", 0.4, 0.3, [0], 0.5),
        ],
      };
    case "resource":
      return {
        duck: 0,
        notes: [
          ...chord("anvil", 0, 0.4, [19], 0.45),
          ...chord("marimba", 0.09, 0.3, [0], 0.7),
          ...chord("marimba", 0.2, 0.4, [7], 0.75),
        ],
      };
    case "landmark":
      return {
        duck: 1.6,
        // The raised fourth: somewhere you haven't been.
        notes: [
          ...run("harp", 0, 0.15, 1.8, [-12, -5, 2, 6, 11, 14, 18], 0.5, 0.65),
          ...chord("wide", 0.1, 1.5, [-12, -5, 6], 0.4),
        ],
      };
    case "doctrine":
      return {
        duck: 1.4,
        notes: [
          ...chord("horn", 0, 0.52, [-7, 0, 5], 0.6),
          ...chord("choir", 0, 0.6, [9], 0.4),
          ...chord("horn", 0.6, 1.1, [-12, -5, 0], 0.65),
          ...chord("choir", 0.6, 1.1, [7], 0.45),
          ...chord("bassDrum", 0.6, 0.8, [0], 0.7),
        ],
      };
    case "golden_age":
      return {
        duck: 2.6,
        notes: [
          ...run(
            "harp",
            0,
            0.045,
            1.4,
            [-12, -8, -5, 0, 2, 4, 7, 12, 14, 16, 19, 24],
            0.4,
            0.7,
          ),
          ...chord("choir", 0.4, 2.1, [0, 4, 7, 14], 0.5),
          ...chord("horn", 0.55, 1.7, [-12, -5], 0.55),
          ...run("celesta", 0.62, 0.16, 1, [28, 26, 31, 28, 36], 0.55, 0.35),
        ],
      };
    case "wonder_started":
      return {
        duck: 0.8,
        notes: [
          ...run("chisel", 0, 0.17, 0.1, [0, 0, 0], 0.5, 0.7),
          ...chord("horn", 0.5, 0.2, [-12], 0.55),
          ...chord("horn", 0.72, 0.7, [-5], 0.65),
          ...chord("frameLow", 0.72, 0.4, [0], 0.6),
        ],
      };
    case "wonder_built":
      return {
        duck: 3.6,
        // The theme's own close, 4-3-2-1, with its suspension resolved.
        notes: [
          ...chord("strings", 0, 0.5, [-7, 0, 5, 9], 0.6),
          ...chord("horn", 0, 0.29, [17], 0.6),
          ...chord("horn", 0.3, 0.2, [16], 0.55),
          ...chord("horn", 0.5, 0.85, [14], 0.65),
          ...chord("strings", 0.5, 0.42, [-5, 0, 5, 9], 0.6),
          ...chord("strings", 0.92, 0.45, [-5, -1, 5, 7], 0.65),
          ...roll(-5, 0.75, 0.6, 0.5),
          ...chord("strings", 1.38, 2.2, [-12, -5, 0, 4, 7], 0.7),
          ...chord("horn", 1.38, 2, [0, 12], 0.7),
          ...chord("timpani", 1.38, 1.5, [-12], 0.8),
          ...run("chimes", 1.38, 0.24, 2, [24, 19, 16, 12, 19, 24], 0.65, 0.4),
        ],
      };
    case "wonder_lost":
      return {
        duck: 1.5,
        notes: [
          ...chord("muted", 0, 0.2, [7], 0.55),
          ...chord("muted", 0.22, 0.2, [5], 0.5),
          ...chord("muted", 0.44, 0.2, [3], 0.5),
          ...chord("muted", 0.66, 0.85, [2], 0.45),
          ...chord("violLow", 0.66, 0.9, [-16, -9], 0.4),
        ],
      };
    case "wonder_taken":
      return {
        duck: 1,
        notes: [
          ...chord("trombone", 0, 0.16, [-12, -5, 1], 0.8),
          ...chord("bassDrum", 0, 0.5, [0], 0.8),
          ...chord("trombone", 0.24, 0.6, [-12, -5, 0], 0.75),
          ...chord("bassDrum", 0.24, 0.8, [0], 0.9),
          ...chord("snare", 0.24, 0.2, [0], 0.4),
        ],
      };
    case "conquest":
      return {
        duck: 1.4,
        notes: [
          ...chord("horn", 0, 0.12, [-12, 0], 0.7),
          ...chord("timpani", 0, 0.2, [-12], 0.65),
          ...chord("horn", 0.17, 0.12, [-12, 0], 0.7),
          ...chord("timpani", 0.17, 0.2, [-12], 0.65),
          ...chord("horn", 0.34, 0.95, [-5, 7], 0.75),
          ...chord("trombone", 0.34, 0.9, [-12, 0], 0.55),
          ...chord("timpani", 0.34, 1.2, [-5], 0.85),
          ...chord("cymbal", 0.34, 1.2, [0], 0.5),
        ],
      };
    case "voyage":
      return {
        duck: 1.8,
        notes: [
          ...chord("swell", 0, 1.42, [0], 0.5),
          ...run("glow", 0, 0.24, 1.6, [-12, -5, 2, 9, 16], 0.45, 0.6),
          ...chord("bells", 1.44, 1.5, [21, 28], 0.55),
          ...chord("subKick", 1.44, 0.6, [0], 0.6),
        ],
      };
    case "countdown":
      return {
        duck: 0.3,
        notes: [
          ...chord("glass", 0, 0.5, [19], 0.7),
          ...chord("heart", 0, 0.3, [0], 0.7),
          ...chord("tick", 0.25, 0.04, [0], 0.4),
        ],
      };
    case "alarm":
      return {
        duck: 0.9,
        notes: [0, 1, 2, 3].flatMap((i) => [
          ...chord("siren", i * 0.19, 0.13, [i % 2 ? 6 : 12], 0.7),
          ...chord("frameHigh", i * 0.19, 0.1, [0], 0.5),
        ]),
      };
    case "age":
      return {
        duck: 3.9,
        // The head of the theme over flat six, flat seven and a major home.
        notes: [
          ...chord("swell", 0.03, 1.42, [0], 0.6),
          ...roll(-12, 0.7, 0.75, 0.6),
          ...chord("strings", 0, 0.98, [-16, -9, -4, 0], 0.6),
          ...chord("horn", 0, 0.95, [0, 12], 0.6),
          ...chord("strings", 1, 0.48, [-14, -10, -7, -2], 0.65),
          ...chord("horn", 1, 0.46, [2, 14], 0.65),
          ...chord("strings", 1.5, 2.6, [-24, -12, -8, -5, 0], 0.75),
          ...chord("horn", 1.5, 2.2, [7, 19], 0.75),
          ...chord("choir", 1.5, 2.6, [4, 7, 12], 0.6),
          ...chord("timpani", 1.5, 1.8, [-12], 0.9),
          ...chord("bassDrum", 1.5, 1.2, [0], 0.7),
          ...chord("chimes", 1.5, 2.5, [12, 24], 0.55),
          ...run(
            pluck,
            1.9,
            0.15,
            1.5,
            [7, 12, 14, 16, 19, 24, 26, 28],
            0.5,
            0.3,
          ),
        ],
      };
    case "victory":
      return {
        duck: 4.4,
        notes: [
          ...chord("trombone", 0, 0.42, [-12, -5, 4], 0.65),
          ...chord("horn", 0, 0.28, [12], 0.7),
          ...chord("horn", 0.3, 0.13, [14], 0.65),
          ...chord("horn", 0.45, 0.55, [19], 0.75),
          ...chord("trombone", 0.45, 0.55, [-12, -5, 4], 0.65),
          ...chord("trombone", 1.05, 0.42, [-7, 0, 5], 0.7),
          ...chord("horn", 1.05, 0.42, [9, 21], 0.75),
          ...chord("trombone", 1.5, 0.42, [-5, -1, 2], 0.72),
          ...chord("horn", 1.5, 0.42, [7, 23], 0.78),
          ...chord("timpani", 0, 0.3, [-12], 0.7),
          ...chord("timpani", 0.45, 0.4, [-12], 0.7),
          ...chord("timpani", 1.05, 0.3, [-7], 0.7),
          ...roll(-5, 1.5, 0.44, 0.7),
          ...chord("trombone", 1.95, 2.1, [-12, -5, 0], 0.75),
          ...chord("horn", 1.95, 2.1, [4, 24], 0.8),
          ...chord("strings", 1.95, 2.3, [7, 12, 16], 0.65),
          ...chord("timpani", 1.95, 1.8, [-12], 0.95),
          ...chord("cymbal", 1.95, 1.8, [0], 0.7),
          ...run(
            "chimes",
            2.05,
            0.2,
            1.6,
            [24, 19, 16, 24, 19, 16, 12],
            0.55,
            0.35,
          ),
        ],
      };
    case "defeat":
      return {
        duck: 4,
        // The lament, left hanging on its dominant.
        notes: [
          ...chord("cello", 0, 0.66, [-12], 0.6),
          ...chord("strings", 0, 0.7, [0, 3, 7], 0.5),
          ...chord("cello", 0.7, 0.66, [-14], 0.58),
          ...chord("strings", 0.7, 0.7, [-5, 2, 7], 0.48),
          ...chord("cello", 1.4, 0.76, [-16], 0.56),
          ...chord("strings", 1.4, 0.8, [0, 5, 8], 0.5),
          ...chord("cello", 2.2, 1.7, [-17], 0.55),
          ...chord("strings", 2.2, 1.6, [-1, 2, 7], 0.42),
          ...chord("bassDrum", 0, 0.8, [0], 0.5),
          ...chord("bassDrum", 2.2, 0.8, [0], 0.4),
        ],
      };
  }
}
