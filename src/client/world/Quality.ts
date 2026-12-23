import type { WebGLRenderer } from "three";
import type { Quality as Choice } from "../UserSettings";

/** Frame time to stay under, in ms: 60 a second with some slack. */
const SLOW = 19.5;
/** Shares of the native pixel ratio. The first can't be told from native on a dense screen. */
const STEPS = [0.875, 0.75, 0.65, 0.55, 0.45];

/**
 * Keeps frames short: when they run long it lowers the pixel ratio a step at
 * a time, then drops the extras. It climbs back only once, so it can't hunt.
 */
export class Quality {
  high = true;
  pixelRatio: number;
  private step = 0;
  private floor = 0;
  private slow = 0;
  private quick = 0;
  private wait = 90;

  constructor(
    private readonly renderer: WebGLRenderer,
    private readonly choice: () => Choice,
  ) {
    const small = Math.min(window.innerWidth, window.innerHeight) < 600;
    this.step = small ? 1 : 0;
    this.pixelRatio = this.ratio();
    renderer.setPixelRatio(this.pixelRatio);
  }

  private ratio(): number {
    const native = Math.min(2, window.devicePixelRatio || 1);
    const choice = this.choice();
    if (choice === "high") return native;
    if (choice === "low") return Math.min(1, native);
    return native <= 1 && this.step === 0 ? native : Math.max(0.6, native * STEPS[this.step]);
  }

  /** `ms` since the last frame. Returns whether the drawing buffer changed. */
  frame(ms: number): boolean {
    const choice = this.choice();
    this.high = choice === "high" || (choice === "auto" && this.step < 3);
    if (choice === "auto" && ms < 250) {
      if (this.wait > 0) this.wait--;
      else {
        this.slow = this.slow * 0.96 + (ms > SLOW ? 0.04 : 0);
        this.quick = ms < 17.6 ? this.quick + 1 : 0;
        if (this.slow > 0.55 && this.step < STEPS.length - 1) {
          this.floor = Math.max(this.floor, this.step + 1);
          this.move(1);
        } else if (this.quick > 1200 && this.step > 0 && this.floor > 0) {
          this.floor = 0;
          this.move(-1);
        }
      }
    }
    const ratio = this.ratio();
    if (Math.abs(ratio - this.pixelRatio) < 0.01) return false;
    this.pixelRatio = ratio;
    this.renderer.setPixelRatio(ratio);
    return true;
  }

  private move(by: number): void {
    this.step += by;
    this.slow = 0;
    this.quick = 0;
    this.wait = 60;
  }
}
