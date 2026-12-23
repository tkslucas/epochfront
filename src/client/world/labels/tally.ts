import { renderTroops } from "@openfront/engine-lib/Format";

/** Seconds between one set of troop counts on the map and the next. */
export const TALLY_SECONDS = 5;
/** A battle changes a count at once: by this share of it. */
const LEAP = 0.3;

/** Troops in two figures: what a glance takes in, and it rarely changes. */
export function roughTroops(troops: number): string {
  if (troops < 100) return renderTroops(troops);
  const step = 10 ** (Math.floor(Math.log10(troops)) - 1);
  return renderTroops(Math.round(troops / step) * step)
    .replace(/(\.\d*?)0+(?=[KMB])/, "$1")
    .replace(/\.(?=[KMB])/, "");
}

/** One count, renewed with all the others unless it leaps. */
export class Tally {
  text = "";
  private value = 0;
  private beat = -1;

  update(troops: number, beat: number): void {
    const leap = Math.abs(troops - this.value) > this.value * LEAP;
    if (this.text !== "" && !leap && beat === this.beat) return;
    this.beat = beat;
    this.value = troops;
    this.text = roughTroops(troops);
  }
}
