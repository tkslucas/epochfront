import { renderDpr } from "../../render/gl";
import type { TransformHandler } from "../../TransformHandler";
import { isDark } from "../../utilities/DarkMode";
import { type Exploration, FOG_CELL } from "./Exploration";

interface Tones {
  land: number[];
  sea: number[];
  /** Water by the shore, where a wash was laid along the coast. */
  shallow: number[];
  ink: number[];
}
const DAY: Tones = { land: [232, 214, 174], sea: [208, 200, 170], shallow: [188, 188, 162], ink: [84, 60, 40] };
const NIGHT: Tones = { land: [28, 35, 45], sea: [16, 24, 35], shallow: [20, 32, 44], ink: [163, 136, 90] };

/** An old chart, a pixel a tile: land, sea and the coast between, nothing else. */
function chart(width: number, height: number, isLand: (tile: number) => boolean): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const land = new Uint8Array(width * height);
  for (let i = 0; i < land.length; i++) land[i] = isLand(i) ? 1 : 0;
  /** Whether the other kind lies within `reach` tiles, straight across. */
  const meets = (x: number, y: number, reach: number): boolean => {
    const i = y * width + x;
    for (let d = 1; d <= reach; d++) {
      if (x >= d && land[i - d] !== land[i]) return true;
      if (x + d < width && land[i + d] !== land[i]) return true;
      if (y >= d && land[i - d * width] !== land[i]) return true;
      if (y + d < height && land[i + d * width] !== land[i]) return true;
    }
    return false;
  };
  const { land: dryLand, sea, shallow, ink } = isDark() ? NIGHT : DAY;
  const image = new ImageData(width, height);
  for (let y = 0, i = 0; y < height; y++) {
    for (let x = 0; x < width; x++, i++) {
      const dry = land[i] === 1;
      const tone = dry ? (meets(x, y, 1) ? ink : dryLand) : meets(x, y, 4) ? shallow : sea;
      image.data.set(tone, i * 4);
      image.data[i * 4 + 3] = 255;
    }
  }
  canvas.getContext("2d")!.putImageData(image, 0, 0);
  return canvas;
}

/** An old chart laid over the strategic view wherever nobody has been. */
export class Veil {
  readonly canvas: HTMLCanvasElement;
  private readonly mask = document.createElement("canvas");
  private readonly image: ImageData;
  private readonly chart: HTMLCanvasElement;
  private version = 0;
  private drawn = "";

  constructor(
    canvas: HTMLCanvasElement,
    private readonly exploration: Exploration,
    private readonly width: number,
    private readonly height: number,
    isLand: (tile: number) => boolean,
  ) {
    this.canvas = canvas;
    this.chart = chart(width, height, isLand);
    this.mask.width = exploration.cols;
    this.mask.height = exploration.rows;
    this.image = new ImageData(exploration.cols, exploration.rows);
  }

  /** Draws only when the camera or what is seen has changed. */
  frame(transform: TransformHandler): void {
    const { canvas, exploration, mask, image } = this;
    canvas.hidden = exploration.complete;
    if (exploration.complete) return;
    const { width: w, height: h } = transform.boundingRect();
    const { scale, offsetX, offsetY } = transform;
    const dpr = renderDpr();
    const key = `${w} ${h} ${dpr} ${scale} ${offsetX} ${offsetY} ${exploration.version}`;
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
    const wide = Math.round(w * dpr);
    const high = Math.round(h * dpr);
    if (canvas.width !== wide || canvas.height !== high) {
      canvas.width = wide;
      canvas.height = high;
    }
    const c = canvas.getContext("2d")!;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.globalCompositeOperation = "source-over";
    c.clearRect(0, 0, w, h);
    c.imageSmoothingEnabled = true;
    c.imageSmoothingQuality = "high";
    // A pixel over, or the map would peek out at its rim.
    const x = this.width / 2 - (this.width / 2 + offsetX) * scale - 1;
    const y = this.height / 2 - (this.height / 2 + offsetY) * scale - 1;
    const across = this.width * scale + 2;
    const down = this.height * scale + 2;
    c.drawImage(mask, 0, 0, this.width / FOG_CELL, this.height / FOG_CELL, x, y, across, down);
    c.globalCompositeOperation = "source-in";
    c.drawImage(this.chart, x, y, across, down);
  }

  dispose(): void {
    this.canvas.remove();
  }
}
