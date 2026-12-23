import type { TransformHandler } from "../../TransformHandler";
import { type Exploration, FOG_CELL } from "./Exploration";

const PAPER = [226, 208, 168] as const;

/** Parchment laid over the strategic view wherever nobody has been. */
export class Veil {
  readonly canvas: HTMLCanvasElement;
  private readonly mask = document.createElement("canvas");
  private readonly image: ImageData;
  private version = 0;
  private drawn = "";

  constructor(
    canvas: HTMLCanvasElement,
    private readonly exploration: Exploration,
    private readonly width: number,
    private readonly height: number,
  ) {
    this.canvas = canvas;
    this.mask.width = exploration.cols;
    this.mask.height = exploration.rows;
    this.image = new ImageData(exploration.cols, exploration.rows);
    for (let i = 0; i < this.image.data.length; i += 4) this.image.data.set(PAPER, i);
  }

  /** Draws only when the camera or what is seen has changed. */
  frame(transform: TransformHandler): void {
    const { canvas, exploration, mask, image } = this;
    canvas.hidden = exploration.complete;
    if (exploration.complete) return;
    const { width: w, height: h } = transform.boundingRect();
    const { scale, offsetX, offsetY } = transform;
    const key = `${w} ${h} ${scale} ${offsetX} ${offsetY} ${exploration.version}`;
    if (key === this.drawn) return;
    this.drawn = key;
    if (this.version !== exploration.version) {
      this.version = exploration.version;
      const { data } = exploration;
      for (let i = 0; i < data.length; i += 2) {
        const t = Math.min(1, Math.max(0, (data[i] / 255 - 0.36) / 0.28));
        image.data[i * 2 + 3] = 255 * (1 - t * t * (3 - 2 * t));
      }
      mask.getContext("2d")!.putImageData(image, 0, 0);
    }
    if (canvas.width !== Math.round(w) || canvas.height !== Math.round(h)) {
      canvas.width = Math.round(w);
      canvas.height = Math.round(h);
    }
    const c = canvas.getContext("2d")!;
    c.clearRect(0, 0, w, h);
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = "high";
    c.drawImage(
      mask,
      0,
      0,
      this.width / FOG_CELL,
      this.height / FOG_CELL,
      // A pixel over, or the map would peek out at its rim.
      this.width / 2 - (this.width / 2 + offsetX) * scale - 1,
      this.height / 2 - (this.height / 2 + offsetY) * scale - 1,
      this.width * scale + 2,
      this.height * scale + 2,
    );
  }

  dispose(): void {
    this.canvas.remove();
  }
}
