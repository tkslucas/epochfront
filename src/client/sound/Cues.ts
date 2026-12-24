/**
 * The soundtrack's own cues, each a file in resources/sounds/cues, and for how
 * many seconds the music steps back for it.
 */
const CUES = {
  "age-medieval": 5,
  "age-renaissance": 5,
  "age-modern": 5,
  "age-space": 6,
  alarm: 1.5,
  close: 0,
  conquest: 1.8,
  countdown: 0.6,
  defeat: 4.5,
  deny: 0,
  eureka: 0.8,
  golden_age: 3,
  intruder: 0,
  landmark: 2.5,
  open: 0,
  place: 0,
  resource: 0,
  tech: 1,
  victory: 5,
  village: 1,
  voyage: 2.5,
  wonder_built: 4.5,
  wonder_lost: 2,
  wonder_started: 1.2,
  wonder_taken: 1.5,
} as const;

export type CueName = keyof typeof CUES;

export const CUE_NAMES = Object.keys(CUES) as CueName[];

export function duckFor(cue: CueName): number {
  return CUES[cue];
}
