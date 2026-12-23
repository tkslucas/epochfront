import type { TileRef } from "@openfront/engine-api/game/GameMap";
import type { Tick } from "@openfront/engine-api/game/GameTypes";
import type { GameView } from "../../view";

/** Game time between two frames. */
const EVERY_TICKS = 50;
const MAX_CELLS = 14_000;
/** Beyond this, every other frame is folded into the one before. */
const MAX_FRAMES = 600;
const KEYFRAME = 40;

interface Frame {
  tick: Tick;
  /** Cells that changed since the frame before, and who holds them now. */
  cells: Uint16Array;
  owners: Uint16Array;
}

/**
 * Who held what through the whole game, on a coarse grid. Only changes are
 * kept: a long game takes a few hundred KB.
 */
export class Recorder {
  readonly cols: number;
  readonly rows: number;
  private readonly tiles: Uint32Array;
  private readonly now: Uint16Array;
  private frames: Frame[] = [];
  private keys = new Map<number, Uint16Array>();
  private nextTick = 0;

  constructor(private readonly game: GameView) {
    const w = game.width();
    const h = game.height();
    const step = Math.max(1, Math.sqrt((w * h) / MAX_CELLS));
    this.cols = Math.max(1, Math.floor(w / step));
    this.rows = Math.max(1, Math.floor(h / step));
    this.tiles = new Uint32Array(this.cols * this.rows);
    for (let r = 0; r < this.rows; r++) {
      for (let c = 0; c < this.cols; c++) {
        this.tiles[r * this.cols + c] = game.ref(
          Math.min(w - 1, Math.floor(((c + 0.5) * w) / this.cols)),
          Math.min(h - 1, Math.floor(((r + 0.5) * h) / this.rows)),
        );
      }
    }
    this.now = new Uint16Array(this.tiles.length);
  }

  get length(): number {
    return this.frames.length;
  }

  tickAt(frame: number): Tick {
    return (
      this.frames[Math.max(0, Math.min(this.frames.length - 1, frame))]?.tick ??
      0
    );
  }

  /** The last frame at or before a tick. */
  frameAt(tick: Tick): number {
    let lo = 0;
    let hi = this.frames.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.frames[mid].tick <= tick) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  tick(force = false): void {
    const tick = this.game.ticks();
    if (this.game.inSpawnPhase() || (tick < this.nextTick && !force)) return;
    this.nextTick = tick + EVERY_TICKS;
    const cells: number[] = [];
    const owners: number[] = [];
    for (let i = 0; i < this.tiles.length; i++) {
      const owner = this.game.ownerID(this.tiles[i] as TileRef);
      if (owner === this.now[i]) continue;
      this.now[i] = owner;
      cells.push(i);
      owners.push(owner);
    }
    this.frames.push({
      tick,
      cells: Uint16Array.from(cells),
      owners: Uint16Array.from(owners),
    });
    if (this.frames.length > MAX_FRAMES) this.thin();
  }

  /** Owner of every cell at a frame. */
  gridAt(frame: number): Uint16Array {
    const at = Math.max(0, Math.min(this.frames.length - 1, frame));
    const key = Math.floor(at / KEYFRAME) * KEYFRAME;
    const grid = this.keyframe(key).slice();
    for (let f = key + 1; f <= at; f++) this.apply(grid, this.frames[f]);
    return grid;
  }

  /** The grid now, live: do not keep or change it. */
  latest(): Uint16Array {
    return this.now;
  }

  /** Cells held by each player at evenly spaced frames, for a chart. */
  shares(points: number): { frame: number; held: Map<number, number> }[] {
    const out: { frame: number; held: Map<number, number> }[] = [];
    if (this.frames.length === 0) return out;
    const last = this.frames.length - 1;
    const n = Math.min(points, last + 1);
    const grid = new Uint16Array(this.tiles.length);
    const held = new Map<number, number>();
    let done = -1;
    for (let p = 0; p < n; p++) {
      const at = n === 1 ? last : Math.round((p * last) / (n - 1));
      while (done < at) {
        const f = this.frames[++done];
        for (let i = 0; i < f.cells.length; i++) {
          const c = f.cells[i];
          const before = grid[c];
          if (before !== 0) held.set(before, held.get(before)! - 1);
          const after = f.owners[i];
          if (after !== 0) held.set(after, (held.get(after) ?? 0) + 1);
          grid[c] = after;
        }
      }
      out.push({ frame: at, held: new Map(held) });
    }
    return out;
  }

  /** Who shares a border with a player now, by smallID. */
  neighbors(player: number): Set<number> {
    const out = new Set<number>();
    const { cols, now } = this;
    for (let i = 0; i < now.length; i++) {
      if (now[i] !== player) continue;
      const c = i % cols;
      const around = [
        c > 0 ? now[i - 1] : 0,
        c < cols - 1 ? now[i + 1] : 0,
        now[i - cols] ?? 0,
        now[i + cols] ?? 0,
      ];
      for (const o of around) if (o !== 0 && o !== player) out.add(o);
    }
    return out;
  }

  bytes(): number {
    return this.frames.reduce((n, f) => n + f.cells.length * 4 + 24, 0);
  }

  private keyframe(frame: number): Uint16Array {
    const kept = this.keys.get(frame);
    if (kept !== undefined) return kept;
    const grid =
      frame === 0
        ? new Uint16Array(this.tiles.length)
        : this.keyframe(frame - KEYFRAME).slice();
    const from = frame === 0 ? 0 : frame - KEYFRAME + 1;
    for (let f = from; f <= frame; f++) this.apply(grid, this.frames[f]);
    this.keys.set(frame, grid);
    return grid;
  }

  private apply(grid: Uint16Array, f: Frame): void {
    for (let i = 0; i < f.cells.length; i++) grid[f.cells[i]] = f.owners[i];
  }

  private thin(): void {
    const kept: Frame[] = [];
    for (let i = 0; i < this.frames.length; i += 2) {
      const a = this.frames[i];
      const b = this.frames[i + 1];
      if (b === undefined) {
        kept.push(a);
        continue;
      }
      const merged = new Map<number, number>();
      for (const f of [a, b]) {
        f.cells.forEach((c, k) => merged.set(c, f.owners[k]));
      }
      kept.push({
        tick: b.tick,
        cells: Uint16Array.from(merged.keys()),
        owners: Uint16Array.from(merged.values()),
      });
    }
    this.frames = kept;
    this.keys.clear();
  }
}
