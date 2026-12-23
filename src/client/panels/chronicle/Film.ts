import type { Tick } from "@openfront/engine-api/game/GameTypes";
import { TerrainType } from "@openfront/engine-api/game/GameTypes";
import { ICONS } from "../../ui/icons.gen";
import type { GameView, PlayerView } from "../../view";
import { landOf } from "../bits";
import type { Recorder } from "./Recorder";

const LAND = [232, 217, 180] as const;
const SEA = [201, 186, 145] as const;
const INK = "#4a3423";

/** Something that happened somewhere, drawn on the map from then on. */
export interface Landmark {
  tick: Tick;
  x: number;
  y: number;
  icon: string;
}

const paths = new Map<string, Path2D>();
function iconPath(name: string): Path2D {
  let path = paths.get(name);
  if (path === undefined) {
    path = new Path2D();
    for (const m of (ICONS[name] ?? ICONS.help).matchAll(/ d="([^"]+)"/g)) {
      path.addPath(new Path2D(m[1]));
    }
    paths.set(name, path);
  }
  return path;
}

/**
 * The political map as watercolor on parchment, at any frame of the
 * recording. Terrain is drawn once; each frame only washes in the owners.
 */
export class Film {
  readonly canvas = document.createElement("canvas");
  readonly width: number;
  readonly height: number;
  private readonly base: ImageData;
  private readonly land: Uint32Array;
  private readonly image: ImageData;
  private readonly palette = new Map<number, [number, number, number]>();
  private readonly labels = new Map<
    number,
    { x: number; y: number; size: number }
  >();
  private drawn = -1;

  constructor(
    private readonly game: GameView,
    private readonly recorder: Recorder,
    private readonly marks: readonly Landmark[],
    width = 1120,
  ) {
    const aspect = game.height() / game.width();
    this.width = width & ~1;
    this.height = Math.round(width * aspect) & ~1;
    this.canvas.width = this.width;
    this.canvas.height = this.height;
    const { base, land } = this.paper();
    this.base = base;
    this.land = land;
    this.image = new ImageData(
      new Uint8ClampedArray(base.data),
      this.width,
      this.height,
    );
  }

  /** Terrain as an old engraving: relief on land, lines along the coast. */
  private paper(): { base: ImageData; land: Uint32Array } {
    const { game, width: w, height: h } = this;
    const base = new ImageData(w, h);
    const isLand = new Uint8Array(w * h);
    const high = new Float32Array(w * h);
    const land: number[] = [];
    for (let y = 0; y < h; y++) {
      const gy = Math.min(
        game.height() - 1,
        Math.floor((y * game.height()) / h),
      );
      for (let x = 0; x < w; x++) {
        const gx = Math.min(
          game.width() - 1,
          Math.floor((x * game.width()) / w),
        );
        const t = game.ref(gx, gy);
        const i = y * w + x;
        if (!game.isLand(t)) continue;
        isLand[i] = 1;
        land.push(i);
        const terrain = game.terrainType(t);
        high[i] =
          terrain === TerrainType.Mountain
            ? 2
            : terrain === TerrainType.Highland
              ? 1
              : 0;
      }
    }
    // Distance from the coast, out to sea.
    const far = 30;
    const away = new Float32Array(w * h).fill(far);
    const relax = (i: number, n: number, d: number) => {
      if (away[n] + d < away[i]) away[i] = away[n] + d;
    };
    for (let i = 0; i < away.length; i++) if (isLand[i] === 1) away[i] = 0;
    for (let y = 1; y < h; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x;
        relax(i, i - 1, 1);
        relax(i, i - w, 1);
        relax(i, i - w - 1, 1.41);
        relax(i, i - w + 1, 1.41);
      }
    }
    for (let y = h - 2; y >= 0; y--) {
      for (let x = w - 2; x > 0; x--) {
        const i = y * w + x;
        relax(i, i + 1, 1);
        relax(i, i + w, 1);
        relax(i, i + w + 1, 1.41);
        relax(i, i + w - 1, 1.41);
      }
    }
    for (let i = 0; i < away.length; i++) {
      const grain = (((i * 2654435761) >>> 24) / 255 - 0.5) * 5;
      let ink = 0;
      let color: readonly number[] = SEA;
      if (isLand[i] === 1) {
        color = LAND;
        const slope = high[i] - (high[i + w + 1] ?? 0);
        ink = high[i] * 0.045 + (slope > 0 ? 0.3 : slope < 0 ? -0.12 : 0);
      } else {
        const d = away[i];
        if (d < 1.5) ink = 0.75;
        else if (Math.abs(d - 6) < 0.6) ink = 0.3;
        else if (Math.abs(d - 11.5) < 0.6) ink = 0.18;
        else if (Math.abs(d - 18) < 0.6) ink = 0.1;
      }
      const p = i * 4;
      for (let c = 0; c < 3; c++) {
        const to = [74, 52, 35][c];
        base.data[p + c] = color[c] + (to - color[c]) * ink + grain;
      }
      base.data[p + 3] = 255;
    }
    return { base, land: Uint32Array.from(land) };
  }

  private colorFor(id: number): [number, number, number] {
    let c = this.palette.get(id);
    if (c === undefined) {
      const p = this.player(id);
      const rgb = p?.territoryColor().toRgb() ?? { r: 150, g: 140, b: 120 };
      c = [rgb.r, rgb.g, rgb.b];
      this.palette.set(id, c);
    }
    return c;
  }

  private player(id: number): PlayerView | null {
    try {
      const p = this.game.playerBySmallID(id);
      return p.isPlayer() ? (p as PlayerView) : null;
    } catch {
      return null;
    }
  }

  /** Draws a frame, and the marks up to it. */
  draw(frame: number): void {
    if (frame === this.drawn) return;
    const jump = Math.abs(frame - this.drawn) > 12;
    this.drawn = frame;
    const grid = this.recorder.gridAt(frame);
    this.wash(grid);
    const ctx = this.canvas.getContext("2d")!;
    ctx.putImageData(this.image, 0, 0);
    this.name(ctx, grid, jump);
    this.mark(ctx, this.recorder.tickAt(frame));
  }

  private wash(grid: Uint16Array): void {
    const { cols, rows } = this.recorder;
    const { width: w, height: h, land } = this;
    const out = this.image.data;
    const paper = this.base.data;
    const held = new Uint16Array(w * h);
    const sx = cols / w;
    const sy = rows / h;
    for (let k = 0; k < land.length; k++) {
      const i = land[k];
      const x = i % w;
      const y = (i - x) / w;
      const gx = Math.max(0, (x + 0.5) * sx - 0.5);
      const gy = Math.max(0, (y + 0.5) * sy - 0.5);
      const c0 = gx | 0;
      const r0 = gy | 0;
      const c1 = c0 + 1 < cols ? c0 + 1 : c0;
      const r1 = r0 + 1 < rows ? r0 + 1 : r0;
      const a = grid[r0 * cols + c0];
      const b = grid[r0 * cols + c1];
      const c = grid[r1 * cols + c0];
      const d = grid[r1 * cols + c1];
      if (a === b && a === c && a === d) {
        held[i] = a;
        continue;
      }
      // Whoever weighs most of the four cells around.
      const fx = gx - c0;
      const fy = gy - r0;
      const wa = (1 - fx) * (1 - fy);
      const wb = fx * (1 - fy);
      const wc = (1 - fx) * fy;
      const wd = fx * fy;
      const ta =
        wa + (b === a ? wb : 0) + (c === a ? wc : 0) + (d === a ? wd : 0);
      const tb = wb + (c === b ? wc : 0) + (d === b ? wd : 0);
      const tc = wc + (d === c ? wd : 0);
      let best = a;
      let most = ta;
      if (tb > most) {
        best = b;
        most = tb;
      }
      if (tc > most) {
        best = c;
        most = tc;
      }
      if (wd > most) best = d;
      held[i] = best;
    }
    for (let k = 0; k < land.length; k++) {
      const i = land[k];
      const p = i * 4;
      const o = held[i];
      if (o === 0) {
        out[p] = paper[p];
        out[p + 1] = paper[p + 1];
        out[p + 2] = paper[p + 2];
        continue;
      }
      const color = this.colorFor(o);
      const edge =
        (held[i + 1] !== o && i + 1 < held.length) ||
        (held[i + w] !== o && i + w < held.length) ||
        held[i - 1] !== o ||
        held[i - w] !== o;
      const near =
        !edge &&
        (held[i + 3] !== o ||
          held[i - 3] !== o ||
          held[i + 3 * w] !== o ||
          held[i - 3 * w] !== o);
      // Pigment gathers at the edge of a wash.
      const k1 = edge ? 0.95 : near ? 0.82 : 0.62;
      const dark = edge ? 0.55 : 1;
      for (let c = 0; c < 3; c++) {
        out[p + c] = paper[p + c] * (1 - k1) + color[c] * dark * k1;
      }
    }
  }

  /** Civilizations' names across their land, as mapmakers write them. */
  private name(
    ctx: CanvasRenderingContext2D,
    grid: Uint16Array,
    jump: boolean,
  ): void {
    const { cols, rows } = this.recorder;
    const sums = new Map<number, { n: number; x: number; y: number }>();
    for (let i = 0; i < grid.length; i++) {
      const o = grid[i];
      if (o === 0) continue;
      let s = sums.get(o);
      if (s === undefined) sums.set(o, (s = { n: 0, x: 0, y: 0 }));
      s.n++;
      s.x += i % cols;
      s.y += Math.floor(i / cols);
    }
    const scale = this.width / cols;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.lineJoin = "round";
    for (const [id, s] of sums) {
      const p = this.player(id);
      if (p === null || p.epoch() === undefined) continue;
      if (s.n / grid.length < 0.006) {
        this.labels.delete(id);
        continue;
      }
      // The middle can lie in someone else's land: use the closest cell held.
      const mx = s.x / s.n;
      const my = s.y / s.n;
      let bx = mx;
      let by = my;
      let near = Infinity;
      if (grid[Math.round(my) * cols + Math.round(mx)] !== id) {
        for (let i = 0; i < grid.length; i++) {
          if (grid[i] !== id) continue;
          const dx = (i % cols) - mx;
          const dy = Math.floor(i / cols) - my;
          const d = dx * dx + dy * dy;
          if (d < near) {
            near = d;
            bx = i % cols;
            by = Math.floor(i / cols);
          }
        }
      }
      const to = {
        x: (bx + 0.5) * scale,
        y: ((by + 0.5) * this.height) / rows,
        size: Math.max(15, Math.min(44, Math.sqrt(s.n) * scale * 0.2)),
      };
      const from = this.labels.get(id);
      const k = from === undefined || jump ? 1 : 0.22;
      const at =
        from === undefined
          ? to
          : {
              x: from.x + (to.x - from.x) * k,
              y: from.y + (to.y - from.y) * k,
              size: from.size + (to.size - from.size) * k,
            };
      this.labels.set(id, at);
      const text = landOf(p);
      ctx.font = `${at.size}px "IM Fell English", Georgia, serif`;
      ctx.lineWidth = Math.max(2.5, at.size * 0.17);
      ctx.strokeStyle = "rgb(250 241 218 / .82)";
      ctx.strokeText(text, at.x, at.y);
      ctx.fillStyle = "#2b1c10";
      ctx.fillText(text, at.x, at.y);
    }
  }

  private mark(ctx: CanvasRenderingContext2D, tick: Tick): void {
    const kx = this.width / this.game.width();
    const ky = this.height / this.game.height();
    for (const m of this.marks) {
      if (m.tick > tick) continue;
      // Struck large, then settles.
      const age = (tick - m.tick) / 10;
      const r = 11 + Math.max(0, 14 - age * 0.22);
      const x = m.x * kx;
      const y = m.y * ky;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.fillStyle = "#c79a42";
      ctx.fill();
      ctx.lineWidth = 1.5;
      ctx.strokeStyle = INK;
      ctx.stroke();
      ctx.save();
      const s = (r * 1.4) / 512;
      ctx.translate(x - 256 * s, y - 256 * s);
      ctx.scale(s, s);
      ctx.fillStyle = "#2b1c10";
      ctx.fill(iconPath(m.icon));
      ctx.restore();
    }
  }
}

export interface FilmTitle {
  title: string;
  line: string;
  color: string;
}

/** The film with its title below, for sharing. */
export function compose(
  ctx: CanvasRenderingContext2D,
  film: Film,
  title: FilmTitle,
  caption: string,
  time: string,
): void {
  const { width: w } = ctx.canvas;
  const h = ctx.canvas.height;
  const mapH = Math.round((film.height * w) / film.width);
  ctx.fillStyle = "#11171b";
  ctx.fillRect(0, 0, w, h);
  ctx.drawImage(film.canvas, 0, 0, w, mapH);
  ctx.fillStyle = "#b08d57";
  ctx.fillRect(0, mapH, w, 2);
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = "#f1e8d6";
  ctx.font = '34px "IM Fell English", Georgia, serif';
  ctx.fillText(title.title, 28, mapH + 48);
  ctx.fillStyle = "#b5a990";
  ctx.font = '20px "Alegreya Sans", sans-serif';
  ctx.fillText(caption === "" ? title.line : caption, 28, mapH + 78);
  ctx.textAlign = "right";
  ctx.fillStyle = title.color;
  ctx.font = '700 30px "Alegreya Sans", sans-serif';
  ctx.fillText(time, w - 28, mapH + 46);
  ctx.fillStyle = "#b5a990";
  ctx.font = '20px "IM Fell English", Georgia, serif';
  ctx.fillText("Epochfront", w - 28, mapH + 78);
}

const VIDEO_TYPES = [
  ["video/mp4;codecs=avc1.42E01F", "mp4"],
  ["video/mp4", "mp4"],
  ["video/webm;codecs=vp9", "webm"],
  ["video/webm", "webm"],
] as const;

export const canFilm = (): boolean =>
  typeof MediaRecorder !== "undefined" &&
  "captureStream" in HTMLCanvasElement.prototype &&
  VIDEO_TYPES.some(([type]) => MediaRecorder.isTypeSupported(type));

/** Plays `draw` from 0 to 1 onto a canvas and hands back the video. */
export async function record(
  width: number,
  height: number,
  seconds: number,
  draw: (ctx: CanvasRenderingContext2D, at: number) => void,
  onProgress: (at: number) => void,
  signal: AbortSignal,
): Promise<{ blob: Blob; extension: string } | null> {
  const [type, extension] = VIDEO_TYPES.find(([t]) =>
    MediaRecorder.isTypeSupported(t),
  )!;
  const canvas = document.createElement("canvas");
  canvas.width = width & ~1;
  canvas.height = height & ~1;
  const ctx = canvas.getContext("2d")!;
  draw(ctx, 0);
  const recorder = new MediaRecorder(canvas.captureStream(30), {
    mimeType: type,
    videoBitsPerSecond: 7_000_000,
  });
  const parts: Blob[] = [];
  recorder.ondataavailable = (e) => parts.push(e.data);
  const stopped = new Promise((done) => (recorder.onstop = done));
  recorder.start(500);
  const began = performance.now();
  const hold = 2.2; // The last frame stays a while.
  await new Promise<void>((done) => {
    const step = () => {
      const t = (performance.now() - began) / 1000;
      if (signal.aborted || t > seconds + hold) return done();
      const at = Math.min(1, t / seconds);
      draw(ctx, at);
      onProgress(t / (seconds + hold));
      // A timer, not a frame: it goes on in a tab in the background.
      setTimeout(step, 33);
    };
    step();
  });
  recorder.stop();
  await stopped;
  return signal.aborted
    ? null
    : { blob: new Blob(parts, { type: type.split(";")[0] }), extension };
}
