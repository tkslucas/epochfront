import { CELL, engraving, ENGRAVINGS } from "../../world/fog/Engravings";
import { type Mark, marginOf, type Paper, penOf, type Sheet } from "./sheet";

type Ctx = CanvasRenderingContext2D;
const FONT = '"IM Fell English", serif';
const DAY = {
  ink: "#4a3423",
  land: "#e6d5ae",
  dark: [74, 52, 35],
  light: [226, 210, 172],
};
const NIGHT = {
  ink: "#a3885a",
  land: "#37342f",
  dark: [163, 136, 90],
  light: [20, 29, 41],
};

/** Puts the sheet on a canvas, and on it what an engraver draws by hand. */
export function drawChart(
  canvas: HTMLCanvasElement,
  sheet: Sheet,
  paper: Paper,
): void {
  canvas.width = sheet.width;
  canvas.height = sheet.height;
  const c = canvas.getContext("2d")!;
  c.putImageData(new ImageData(sheet.pixels, sheet.width), 0, 0);
  const pens = paper.night ? NIGHT : DAY;
  // Which beasts, and where they look, goes by the place.
  const first =
    sheet.seas.length === 0
      ? 0
      : Math.floor(sheet.seas[0][0] + sheet.seas[0][1]);
  sheet.seas.forEach((at, i) => {
    const kind = i === 0 ? 0 : 1 + ((first + i) % (ENGRAVINGS.length - 1));
    creature(c, at, kind, (first + i) % 2 === 1 && i > 0, paper.dpr, pens);
  });
  c.scale(paper.dpr, paper.dpr);
  for (const peak of sheet.peaks) mountain(c, peak, pens);
  frame(c, paper, pens.ink);
}

function creature(
  c: Ctx,
  [x, y, half]: Mark,
  kind: number,
  flip: boolean,
  dpr: number,
  pens: typeof DAY,
): void {
  const size = Math.ceil(half * 2.3 * dpr);
  const cell = document.createElement("canvas");
  cell.width = cell.height = size;
  const d = cell.getContext("2d", { willReadFrequently: true })!;
  d.translate(flip ? size : 0, 0);
  d.scale(((flip ? -1 : 1) * size) / CELL, size / CELL);
  engraving(d, kind, FONT);
  // The engravings are in day's ink on day's paper: their shades choose ours.
  const image = d.getImageData(0, 0, size, size);
  for (let i = 0; i < image.data.length; i += 4) {
    const t = Math.min(
      1,
      Math.max(0, (image.data[i] - DAY.dark[0]) / (DAY.light[0] - DAY.dark[0])),
    );
    for (let k = 0; k < 3; k++)
      image.data[i + k] = pens.dark[k] + (pens.light[k] - pens.dark[k]) * t;
  }
  d.putImageData(image, 0, 0);
  c.globalAlpha = 0.86;
  c.drawImage(
    cell,
    Math.round(x * dpr - size / 2),
    Math.round(y * dpr - size / 2),
  );
  c.globalAlpha = 1;
}

function mountain(c: Ctx, [x, y, size]: Mark, { ink, land }: typeof DAY): void {
  const tall = size * 1.45;
  const top = x - size * 0.1;
  c.beginPath();
  c.moveTo(x - size, y);
  c.lineTo(top, y - tall);
  c.lineTo(x + size, y);
  c.globalAlpha = 0.92;
  c.fillStyle = land;
  c.fill();
  c.globalAlpha = 0.72;
  c.strokeStyle = ink;
  c.lineWidth = 0.75;
  c.lineJoin = "round";
  c.stroke();
  // Shaded away from the sun, which is north-west.
  c.globalAlpha = 0.4;
  c.fillStyle = ink;
  c.beginPath();
  c.moveTo(top, y - tall);
  c.lineTo(x + size, y);
  c.lineTo(x + size * 0.15, y);
  c.fill();
  c.globalAlpha = 1;
}

/** Ruled, with its degrees light and dark by turns. */
function frame(c: Ctx, paper: Paper, ink: string): void {
  const { width: w, height: h } = paper;
  const pen = penOf(paper);
  const inner = marginOf(paper) - 2 * pen;
  const outer = inner - 4 * pen;
  c.strokeStyle = c.fillStyle = ink;
  c.globalAlpha = 0.8;
  c.lineWidth = 0.8;
  for (const at of [outer, inner]) c.strokeRect(at, at, w - 2 * at, h - 2 * at);
  const bars = (length: number, bar: (from: number, size: number) => void) => {
    const n = 2 * Math.floor(length / (52 * pen)) + 1;
    for (let i = 1; i < n; i += 2) bar(outer + (i * length) / n, length / n);
  };
  bars(w - 2 * outer, (x, size) => {
    c.fillRect(x, outer, size, inner - outer);
    c.fillRect(x, h - inner, size, inner - outer);
  });
  bars(h - 2 * outer, (y, size) => {
    c.fillRect(outer, y, inner - outer, size);
    c.fillRect(w - inner, y, inner - outer, size);
  });
  c.globalAlpha = 1;
}
