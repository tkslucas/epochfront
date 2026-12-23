import { pens } from "../color";
import { ATLAS_H, ATLAS_W } from "./atlasFormat";
import { COMPASS, type Point, RANGES, SEAS } from "./places";

export interface Placement {
  width: number;
  height: number;
  /** The atlas's top left corner and its scale, in CSS pixels. */
  x: number;
  y: number;
  scale: number;
}

/** Of the ruled frame around the page. */
export const FRAME_INSET = 10;

/** The world is round: of all its copies, the one nearest the middle. */
function wrap(p: Placement, x: number): number {
  const around = ATLAS_W * p.scale;
  return x - Math.round((x - p.width / 2) / around) * around;
}

export const place = (p: Placement, [x, y]: Point): Point => [
  wrap(p, p.x + x * p.scale),
  p.y + y * p.scale,
];

/** What the engraver drew that never moves. */
export function drawInk(
  ctx: CanvasRenderingContext2D,
  p: Placement,
  quiet: readonly DOMRect[],
): void {
  ctx.clearRect(0, 0, p.width, p.height);
  ctx.strokeStyle = pens().ink;
  ctx.fillStyle = pens().ink;
  rhumbs(ctx, p);
  for (const range of RANGES) peaks(ctx, p, range, quiet);
  for (const { name, at, size } of SEAS) {
    const [x, y] = place(p, at);
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.font = `italic ${size * Math.max(1, p.scale / 2)}px "IM Fell English", serif`;
    ctx.letterSpacing = "3px";
    ctx.textAlign = "center";
    ctx.fillText(name, x, y);
    ctx.restore();
  }
  compass(ctx, place(p, COMPASS), 30 * Math.max(1, p.scale / 2));
  frame(ctx, p);
}

/** Sailing lines from the compass to the edge of the page. */
function rhumbs(ctx: CanvasRenderingContext2D, p: Placement): void {
  const [x, y] = place(p, COMPASS);
  ctx.save();
  ctx.lineWidth = 0.6;
  const reach = Math.hypot(p.width, p.height) * 1.5;
  for (let k = 0; k < 32; k++) {
    const a = (k / 32) * Math.PI * 2;
    ctx.globalAlpha = k % 4 === 0 ? 0.17 : 0.075;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(a) * reach, y + Math.sin(a) * reach);
    ctx.stroke();
  }
  ctx.globalAlpha = 0.13;
  for (let lat = 1; lat < 6; lat++) {
    const [, v] = place(p, [0, (ATLAS_H / 6) * lat]);
    line(ctx, 0, v, p.width, v);
  }
  const lon = (ATLAS_W / 12) * p.scale;
  for (let u = ((p.x % lon) + lon) % lon; u < p.width; u += lon) {
    line(ctx, u, 0, u, p.height);
  }
  ctx.restore();
}

function line(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

const wobble = (n: number) =>
  (Math.abs(Math.sin(n * 12.9898) * 43758.5453) % 1) - 0.5;
export const within = (q: DOMRect, x: number, y: number, by: number) =>
  x > q.left - by && x < q.right + by && y > q.top - by && y < q.bottom + by;

function peaks(
  ctx: CanvasRenderingContext2D,
  p: Placement,
  range: readonly Point[],
  quiet: readonly DOMRect[],
): void {
  const size = 6 * Math.max(1, p.scale / 1.9);
  const spots: Point[] = [];
  for (let i = 1; i < range.length; i++) {
    const [ax, ay] = range[i - 1].map((v) => v * p.scale);
    const [bx, by] = range[i].map((v) => v * p.scale);
    const length = Math.hypot(bx - ax, by - ay);
    const n = Math.max(1, Math.round(length / (size * 1.25)));
    const [nx, ny] = [-(by - ay) / length, (bx - ax) / length];
    for (let k = 0; k < n; k++) {
      const t = k / n;
      // In two loose rows, never a ruled line.
      const side = (k % 2 === 0 ? 0.55 : -0.55) + 0.7 * wobble(spots.length);
      const x = wrap(p, p.x + ax + (bx - ax) * t + nx * side * size);
      const y = p.y + ay + (by - ay) * t + ny * side * size;
      if (!quiet.some((q) => within(q, x, y, 14))) spots.push([x, y]);
    }
  }
  spots.sort((a, b) => a[1] - b[1]);
  ctx.save();
  ctx.lineJoin = "round";
  for (const [i, [x, y]] of spots.entries()) {
    const h = size * (1.3 + 0.75 * wobble(i));
    ctx.beginPath();
    ctx.moveTo(x - size, y);
    ctx.lineTo(x - size * 0.1, y - h);
    ctx.lineTo(x + size, y);
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = pens().sheet;
    ctx.fill();
    ctx.globalAlpha = 0.72;
    ctx.lineWidth = 0.9;
    ctx.stroke();
    // Shaded away from the sun, which is north-west.
    ctx.fillStyle = pens().ink;
    ctx.globalAlpha = 0.42;
    ctx.beginPath();
    ctx.moveTo(x - size * 0.1, y - h);
    ctx.lineTo(x + size, y);
    ctx.lineTo(x + size * 0.15, y);
    ctx.fill();
  }
  ctx.restore();
}

function compass(
  ctx: CanvasRenderingContext2D,
  [x, y]: Point,
  r: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.globalAlpha = 0.7;
  ctx.lineWidth = 0.8;
  for (const k of [0.62, 0.68]) {
    ctx.beginPath();
    ctx.arc(0, 0, r * k, 0, Math.PI * 2);
    ctx.stroke();
  }
  for (const [turn, length] of [
    [Math.PI / 4, 0.72],
    [0, 1],
  ]) {
    for (let k = 0; k < 4; k++) {
      ctx.save();
      ctx.rotate(turn + (k * Math.PI) / 2);
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(0, -r * length);
        ctx.lineTo(side * r * 0.13, -r * 0.13);
        ctx.lineTo(0, 0);
        ctx.closePath();
        ctx.fillStyle = side === 1 ? pens().ink : pens().sheet;
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }
  ctx.fillStyle = pens().ink;
  ctx.font = `${r * 0.42}px "IM Fell English", serif`;
  ctx.textAlign = "center";
  ctx.fillText("N", 0, -r * 1.1);
  ctx.restore();
}

/** The ruled border of a printed map, checked by degrees. */
function frame(ctx: CanvasRenderingContext2D, p: Placement): void {
  const i = FRAME_INSET;
  const band = 5;
  const w = p.width - i * 2;
  const h = p.height - i * 2;
  ctx.save();
  ctx.globalAlpha = 0.62;
  ctx.lineWidth = 1;
  ctx.strokeRect(i + 0.5, i + 0.5, w - 1, h - 1);
  ctx.strokeRect(
    i + band + 0.5,
    i + band + 0.5,
    w - band * 2 - 1,
    h - band * 2 - 1,
  );
  const along = Math.round(w / 48);
  for (let k = 0; k < along; k += 2) {
    ctx.fillRect(i + (w / along) * k, i, w / along, band);
    ctx.fillRect(i + (w / along) * k, i + h - band, w / along, band);
  }
  const down = Math.round(h / 48);
  for (let k = 1; k < down; k += 2) {
    ctx.fillRect(i, i + (h / down) * k, band, h / down);
    ctx.fillRect(i + w - band, i + (h / down) * k, band, h / down);
  }
  ctx.restore();
}
