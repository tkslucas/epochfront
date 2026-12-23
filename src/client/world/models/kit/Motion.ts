import type { V3 } from "./Mesh";

/** How a joint moves; the shader's `stir` in actors/core/Stir.ts knows them by number. */
export const enum Move {
  Spin = 1,
  Swing,
  Slide,
  Cloth,
  Flame,
  Walk,
  Ride,
  Flow,
  Glow,
  Bob,
  Cheer,
  Swell,
  Arc,
  Sway,
  Track,
}

/** How something follows its track. */
export const enum Run {
  /** One way, small as it comes and goes. */
  Through,
  /** Round and round; the last point is the first. */
  Round,
  /** There, a turn, and back. */
  Shuttle,
}

/** How a motion runs through its turn. */
export const enum Beat {
  /** To and fro. */
  Even,
  /** Rests at either end. */
  Rest,
  /** One quick stroke, then slowly back; from 0 to 1. */
  Stroke,
  /** Beats a while, then holds still. */
  Glide,
  /** Up, a rest, down, a rest; from 0 to 1. */
  Lift,
}

/** What a part of a model does, in the frame it is drawn in. */
export interface Motion {
  readonly move: Move;
  /** Hinge, hub, foot or middle. */
  readonly at: V3;
  /** Hinge, or the way it goes. */
  readonly axis: V3;
  /** Radians a second; units a second for what walks or rides. */
  readonly speed: number;
  /** Radians, or units. */
  readonly amount: number;
  readonly beat: number;
  readonly phase: number;
  /** A second way, and one more number. */
  readonly way: V3;
  readonly more: number;
  /** Height of the hips of what goes on legs, else 0. */
  readonly legs: number;
  readonly path?: readonly V3[];
  /** Goes about: left out of shade and of the ground's print. */
  readonly loose: boolean;
  /** Too small to be there in far versions. */
  readonly small: boolean;
}

const UP: V3 = [0, 1, 0];

const motion = (
  move: Move,
  at: V3,
  o: Partial<Omit<Motion, "move" | "at">>,
): Motion => ({
  move,
  at,
  axis: UP,
  speed: 1,
  amount: 0,
  beat: 0,
  phase: 0,
  way: UP,
  more: 0,
  legs: 0,
  loose: false,
  small: false,
  ...o,
});

/** Round and round an axis through `at`. */
export const spin = (at: V3, axis: V3, speed: number, phase = 0): Motion =>
  motion(Move.Spin, at, { axis, speed, phase });

/** To and fro around an axis, `amount` radians either way. */
export const swing = (
  at: V3,
  axis: V3,
  amount: number,
  speed: number,
  beat = Beat.Even,
  phase = 0,
): Motion => motion(Move.Swing, at, { axis, speed, amount, beat, phase });

/** Along `by` and back, as far as it is long. */
export const slide = (
  by: V3,
  speed: number,
  beat = Beat.Even,
  phase = 0,
): Motion =>
  motion(Move.Slide, [0, 0, 0], {
    axis: by,
    amount: Math.hypot(...by),
    speed,
    beat,
    phase,
  });

/** Cloth held at `at` that streams along `way` and swells toward `axis`. */
export const cloth = (
  at: V3,
  way: V3,
  axis: V3,
  amount = 0.16,
  waves = 5,
  speed = 4.2,
  phase = 0,
): Motion =>
  motion(Move.Cloth, at, { way, axis, amount, more: waves, speed, phase });

/** A fire with its foot at `at`. */
export const flame = (at: V3, phase = 0): Motion =>
  motion(Move.Flame, at, { speed: 1, amount: 1, phase });

/** Between two ends, `reach` either side of `at`; legs move below `legs`. */
export const walk = (
  at: V3,
  axis: V3,
  reach: number,
  speed: number,
  legs: number,
  phase = 0,
): Motion =>
  motion(Move.Walk, at, {
    axis,
    amount: reach,
    speed,
    legs,
    phase,
    loose: true,
    small: true,
  });

/** Along a way through `path`, for what is drawn at `at` and looks toward `axis`; `phase` from 0 to 1. */
export const track = (
  at: V3,
  axis: V3,
  path: readonly V3[],
  speed: number,
  run = Run.Through,
  phase = 0,
  legs = 0,
): Motion =>
  motion(Move.Track, at, {
    axis,
    path,
    speed,
    beat: run,
    phase,
    legs,
    more: path.length,
    loose: true,
    small: legs > 0,
  });

/** One way through, `reach` either side of `mid`, for what is drawn at `at`; small as it comes and goes. */
export const ride = (
  at: V3,
  mid: V3,
  axis: V3,
  reach: number,
  speed: number,
  phase = 0,
): Motion =>
  motion(Move.Ride, at, {
    way: mid,
    axis,
    amount: reach,
    speed,
    phase,
    loose: true,
  });

/** The grain of a surface runs down it, `speed` cells a second. */
export const flow = (speed: number): Motion =>
  motion(Move.Flow, [0, 0, 0], { speed });

/** Light that swells and fades; along `way` when that is given, `more` radians a unit. */
export const glow = (
  speed: number,
  amount = 0.7,
  phase = 0,
  way: V3 = UP,
  more = 0,
): Motion => motion(Move.Glow, [0, 0, 0], { speed, amount, phase, way, more });

/** Afloat: up and down by `amount`, leaning by `tilt`. */
export const bob = (
  at: V3,
  amount = 0.035,
  tilt = 0.05,
  speed = 1.1,
  phase = 0,
): Motion => motion(Move.Bob, at, { amount, more: tilt, speed, phase });

/** A crowd around `at` jumping up in a wave that goes round. */
export const cheer = (at: V3, amount: number, speed: number): Motion =>
  motion(Move.Cheer, at, { amount, speed });

/** Grows from `at` along each axis by as much as `axis` says. */
export const swell = (
  at: V3,
  axis: V3,
  speed: number,
  beat = Beat.Even,
  phase = 0,
): Motion =>
  motion(Move.Swell, at, {
    axis,
    amount: Math.hypot(...axis),
    speed,
    beat,
    phase,
  });

/** Thrown from `at` over and over: `by` as it leaves, `fall` as it comes down. */
export const arc = (
  at: V3,
  by: V3,
  fall: number,
  speed: number,
  phase = 0,
): Motion =>
  motion(Move.Arc, at, {
    axis: by,
    amount: Math.hypot(...by),
    more: fall,
    speed,
    phase,
    loose: true,
    small: true,
  });

/** A tree in the wind, its foot at `at`. */
export const sway = (at: V3, amount = 0.03, phase = 0): Motion =>
  motion(Move.Sway, at, { amount, phase });

/** The same, but of what goes about: its shade is not baked in, and `small` ones are gone from afar. */
export const loose = (o: Motion, small = true): Motion => ({
  ...o,
  loose: true,
  small,
});

/** A steady phase from a place, so that things side by side are out of step. */
export const phaseAt = (x: number, z: number): number => {
  const q = x * 2.13 + z * 3.71 + 40;
  return (q - Math.floor(q)) * 6.283;
};
