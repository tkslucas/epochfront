/** Troops at arms over our own from which it is a war. */
const WAR = 0.25;
/** Seconds a war is fought before it counts. */
const NOTICE = 3;
/** Seconds without fighting until it is over. */
const CALM = 25;
/** Seconds the music of a war lasts at least. */
const LEAST = 60;

/** Tells whether there is a war on: soon to see one, slow to call it over. */
export class WarWatch {
  private on = false;
  private began = 0;
  private hotSince: number | undefined;
  private lastFight = 0;

  /** `heat` is troops at arms over our own, `now` is in seconds. */
  watch(heat: number, now: number): boolean {
    const fighting = heat >= (this.on ? WAR / 2 : WAR);
    if (fighting) {
      this.lastFight = now;
      this.hotSince ??= now;
    } else this.hotSince = undefined;

    if (this.on) {
      this.on = now - this.lastFight < CALM || now - this.began < LEAST;
    } else if (this.hotSince !== undefined && now - this.hotSince >= NOTICE) {
      this.on = true;
      this.began = now;
    }
    return this.on;
  }
}
