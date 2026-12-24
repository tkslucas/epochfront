/** Ticks from one sunrise to the next: five minutes at normal speed. */
export const DAY_TICKS = 3000;
/** Hours are shares of a day, from sunrise. The sun sets at DUSK and is back at 1. */
export const DUSK = 0.62;
/** When a game starts. */
export const MORNING = 0.09;
/** The hour that stays where less motion is asked for: mid-afternoon. */
export const STILL = 0.42;

/** Days a second the light may move at most, however fast the game runs. */
const FASTEST = 1 / 50;
/** Seconds it trails behind, which smooths the steps between ticks away. */
const TRAIL = 0.5;

/** The hour is the same for everyone in a game, as it comes from its ticks alone. */
export const hourAt = (ticks: number): number =>
  (MORNING + ticks / DAY_TICKS) % 1;

/** The world's hour as it is seen: it runs smoothly after the game's, never back. */
export class Clock {
  private shown: number | null = null;

  /** `goal` is the game's hour. Returns the one to draw. */
  frame(dt: number, goal: number): number {
    if (this.shown === null) return (this.shown = goal);
    // A hair behind is no reason to go back: it waits there. Anything more is the next day.
    const ahead = ((goal - this.shown + 1.01) % 1) - 0.01;
    const step = Math.max(
      0,
      Math.min(FASTEST * dt, ahead * (1 - Math.exp(-dt / TRAIL))),
    );
    this.shown = (this.shown + step) % 1;
    return this.shown;
  }

  /** Goes there at once. */
  set(hour: number): number {
    return (this.shown = hour);
  }
}
