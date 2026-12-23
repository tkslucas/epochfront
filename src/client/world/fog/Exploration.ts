import { ALL_VISION } from "@openfront/engine-api/epoch/Mods";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import { SCOUT_SIGHT, scoutAt } from "@openfront/engine-lib/epoch/Scouts";
import type { GameView, PlayerView } from "../../view";

/** Tiles a cell of the map of what has been seen covers. */
export const FOG_CELL = 4;
/** How far a player sees past their own land. */
const SIGHT = 30;
/** Tiles over which the seen turns into the unseen. */
const FEATHER = 18;
/** How far past the land of someone we have met. */
const MET_SIGHT = 10;
const BOAT_SIGHT = 22;
/** Over water the eye goes this much farther, as far as other shores. */
const SEA = 2.2;
const SEA_MOST = 70;
/** Cells from the water that still count as shore. */
const SHORE = 4;
const VILLAGE_SIGHT = 110;
/** Tiles a second a new sight spreads at. */
const SPREAD = 34;
/** Share a second a cell rises at once in sight. */
const RISE = 1.5;
const OWNER = 0xfff;

interface Watcher {
  radius: number;
  goal: number;
  /** Radius its cells were last stamped with. */
  stamped: number;
  cells: Set<number>;
}

interface Wave {
  x: number;
  z: number;
  radius: number;
  goal: number;
}

/**
 * What the local player has seen of the world. It outlives the renderer, so
 * switching views forgets nothing.
 */
export class Exploration {
  readonly cols: number;
  readonly rows: number;
  /** Two bytes a cell: how much is seen (half is the edge), and how freshly. */
  readonly data: Uint8Array;
  /** Bumped whenever `data` changes. */
  version = 1;
  /** Everything is in plain sight, and the last of the paper has gone. */
  complete = false;

  private readonly now: Float32Array;
  private readonly goal: Float32Array;
  private readonly fresh: Float32Array;
  private readonly live: Uint8Array;
  private active: number[] = [];
  /** We and our allies. */
  private readonly watchers = new Map<number, Watcher>();
  /** Those whose land one of us has seen: all of it shows from then on. */
  private readonly met = new Map<number, Watcher>();
  /** Cells one of us has seen, not only as part of someone's land. */
  private readonly ours: Uint8Array;
  private fresher: number[] = [];
  /** Cells of water and shore; found on the first update. */
  private sea: Uint8Array | null = null;
  private readonly waves: Wave[] = [];
  private everything = false;
  private readonly fog: boolean;

  constructor(
    private readonly width: number,
    private readonly height: number,
    fog: boolean,
  ) {
    this.fog = fog;
    this.cols = Math.ceil(width / FOG_CELL);
    this.rows = Math.ceil(height / FOG_CELL);
    const n = this.cols * this.rows;
    this.data = new Uint8Array(n * 2);
    this.now = new Float32Array(n);
    this.goal = new Float32Array(n);
    this.fresh = new Float32Array(n);
    this.live = new Uint8Array(n);
    this.ours = new Uint8Array(n);
    if (!fog) {
      this.now.fill(1);
      this.goal.fill(1);
      for (let i = 0; i < n; i++) this.data[i * 2] = 255;
      this.complete = this.everything = true;
    }
  }

  /** After each tick. */
  update(game: GameView): void {
    if (this.everything || game.inSpawnPhase()) return;
    const me = game.myPlayer();
    if (
      me === null ||
      (!me.isAlive() && me.hasSpawned()) ||
      me.mod("vision") >= ALL_VISION ||
      game.epoch.victory !== null
    ) {
      this.revealAll();
      return;
    }
    this.sea ??= this.findSea(game);
    this.watch(game, me);
    for (const ally of me.allies()) this.watch(game, ally);

    for (const tile of game.recentlyUpdatedTiles()) {
      const id = game.tileState(tile) & OWNER;
      const cell = this.cellOf(game.x(tile), game.y(tile));
      const mine = this.watchers.get(id);
      const w = mine ?? this.met.get(id);
      if (w === undefined) {
        if (this.ours[cell] === 1) this.meet(game, id);
        continue;
      }
      if (w.cells.has(cell)) continue;
      w.cells.add(cell);
      this.stampCell(cell, w.radius, mine !== undefined);
    }
    const boats = [UnitType.Warship, UnitType.TransportShip] as const;
    for (const id of this.watchers.keys()) {
      for (const unit of game.unitsOwnedBy(id)) {
        if (!boats.includes(unit.type() as (typeof boats)[number])) continue;
        const tile = unit.tile();
        this.look(game.x(tile), game.y(tile), BOAT_SIGHT);
      }
    }
    for (const s of game.epoch.scouts.values()) {
      if (!this.watchers.has(s.player)) continue;
      const { index } = scoutAt(this.width, s.path, game.ticks() - s.from);
      const tile = s.path[index];
      this.look(game.x(tile), game.y(tile), SCOUT_SIGHT);
    }
    for (const m of game.epoch.moments) {
      if (m.kind !== "village" || m.reward !== "map") continue;
      if (!this.watchers.has(m.player)) continue;
      this.reveal(game.x(m.tile), game.y(m.tile), VILLAGE_SIGHT);
    }
    const seen = this.fresher;
    this.fresher = [];
    for (const cell of seen) {
      const x = (cell % this.cols) * FOG_CELL + FOG_CELL / 2;
      const y = Math.floor(cell / this.cols) * FOG_CELL + FOG_CELL / 2;
      if (!game.isValidCoord(x, y)) continue;
      this.meet(game, game.tileState(game.ref(x, y)) & OWNER);
    }
  }

  /** Shows all the land of someone, now and as it grows. */
  private meet(game: GameView, id: number): void {
    if (id === 0 || this.met.has(id) || this.watchers.has(id)) return;
    const cells = this.cellsOf(game, id);
    this.met.set(id, { radius: 2, goal: MET_SIGHT, stamped: -1, cells });
  }

  /** Spreads a circle of sight outward from a point. */
  reveal(x: number, z: number, radius: number): void {
    this.waves.push({ x, z, radius: 6, goal: radius });
  }

  revealAll(): void {
    if (this.everything) return;
    this.everything = true;
    for (let i = 0; i < this.goal.length; i++) this.raise(i, 1);
  }

  /** Moves the edges; `dt` in seconds. */
  frame(dt: number): void {
    this.spread(this.watchers, true, dt);
    this.spread(this.met, false, dt);
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const wave = this.waves[i];
      wave.radius = Math.min(wave.goal, wave.radius + 2.4 * SPREAD * dt);
      this.stamp(wave.x, wave.z, wave.radius);
      if (wave.radius >= wave.goal) this.waves.splice(i, 1);
    }
    const { active, now, goal, fresh, live, data } = this;
    if (active.length === 0) return;
    let kept = 0;
    for (const i of active) {
      const v = Math.min(goal[i], now[i] + RISE * dt);
      const rising = v < goal[i];
      const heat = rising ? 1 : fresh[i] - 0.9 * dt;
      now[i] = v;
      fresh[i] = Math.max(0, heat);
      data[i * 2] = v * 255;
      data[i * 2 + 1] = fresh[i] * 255;
      if (rising || heat > 0) active[kept++] = i;
      else live[i] = 0;
    }
    active.length = kept;
    this.version++;
    if (this.everything && kept === 0) this.complete = true;
  }

  private spread(
    who: ReadonlyMap<number, Watcher>,
    ours: boolean,
    dt: number,
  ): void {
    for (const w of who.values()) {
      if (w.radius >= w.goal) continue;
      w.radius = Math.min(w.goal, w.radius + SPREAD * dt);
      if (w.radius < w.goal && w.radius - w.stamped < 3) continue;
      w.stamped = w.radius;
      for (const cell of w.cells) this.stampCell(cell, w.radius, ours);
    }
  }

  /** As drawn right now: 0 unseen to 1 seen, half at the paper's edge. */
  at(x: number, z: number): number {
    if (this.complete) return 1;
    const { cols, rows, data } = this;
    const fx = Math.min(cols - 1, Math.max(0, x / FOG_CELL - 0.5));
    const fz = Math.min(rows - 1, Math.max(0, z / FOG_CELL - 0.5));
    const x0 = Math.floor(fx);
    const z0 = Math.floor(fz);
    const x1 = Math.min(cols - 1, x0 + 1);
    const z1 = Math.min(rows - 1, z0 + 1);
    const u = fx - x0;
    const v = fz - z0;
    const a = data[(z0 * cols + x0) * 2];
    const b = data[(z0 * cols + x1) * 2];
    const c = data[(z1 * cols + x0) * 2];
    const d = data[(z1 * cols + x1) * 2];
    return (a + (b - a) * u + (c - a + (a - b - c + d) * u) * v) / 255;
  }

  private watch(game: GameView, player: PlayerView): void {
    const id = player.smallID();
    const goal = SIGHT + player.mod("vision");
    const known = this.watchers.get(id);
    if (known?.goal === goal) return;
    if (known !== undefined && goal < known.goal) return;
    const cells = this.cellsOf(game, id);
    const radius = known?.radius ?? 5;
    this.watchers.set(id, { radius, goal, stamped: radius - 3, cells });
  }

  private cellsOf(game: GameView, id: number): Set<number> {
    const cells = new Set<number>();
    const state = game.tileStateBuffer();
    for (let i = 0; i < state.length; i++) {
      if ((state[i] & OWNER) === id) {
        cells.add(this.cellOf(i % this.width, (i / this.width) | 0));
      }
    }
    return cells;
  }

  private cellOf(x: number, y: number): number {
    return ((y / FOG_CELL) | 0) * this.cols + ((x / FOG_CELL) | 0);
  }

  private stampCell(cell: number, radius: number, ours: boolean): void {
    const i = cell % this.cols;
    const j = Math.floor(cell / this.cols);
    const x = (i + 0.5) * FOG_CELL;
    const y = (j + 0.5) * FOG_CELL;
    this.stamp(x, y, radius, ours);
    // A long coast sees as far from every other cell, for a quarter the work.
    if (ours && i % 2 === 0 && j % 2 === 0) this.lookOut(x, y, radius);
  }

  /** What someone sees from here, out at sea too. */
  private look(x: number, z: number, radius: number): void {
    this.stamp(x, z, radius);
    this.lookOut(x, z, radius);
  }

  /** From the shore or a boat: water and other shores, far away. */
  private lookOut(x: number, z: number, radius: number): void {
    const { sea } = this;
    if (sea === null || sea[this.cellOf(x, z)] === 0) return;
    this.stamp(x, z, Math.min(radius * SEA, radius + SEA_MOST), true, sea);
  }

  private findSea(game: GameView): Uint8Array {
    const { cols, rows } = this;
    const sea = new Uint8Array(cols * rows);
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const x = Math.min(this.width - 1, i * FOG_CELL + FOG_CELL / 2);
        const y = Math.min(this.height - 1, j * FOG_CELL + FOG_CELL / 2);
        if (game.isLand(game.ref(x, y))) continue;
        const i1 = Math.min(cols - 1, i + SHORE);
        const j1 = Math.min(rows - 1, j + SHORE);
        for (let b = Math.max(0, j - SHORE); b <= j1; b++) {
          sea.fill(1, b * cols + Math.max(0, i - SHORE), b * cols + i1 + 1);
        }
      }
    }
    return sea;
  }

  private stamp(
    x: number,
    z: number,
    radius: number,
    ours = true,
    only: Uint8Array | null = null,
  ): void {
    const { cols, rows, goal } = this;
    const reach = radius + FEATHER / 2;
    const x0 = Math.max(0, Math.floor((x - reach) / FOG_CELL));
    const x1 = Math.min(cols - 1, Math.floor((x + reach) / FOG_CELL));
    const z0 = Math.max(0, Math.floor((z - reach) / FOG_CELL));
    const z1 = Math.min(rows - 1, Math.floor((z + reach) / FOG_CELL));
    for (let j = z0; j <= z1; j++) {
      const dz = (j + 0.5) * FOG_CELL - z;
      for (let i = x0, c = j * cols + x0; i <= x1; i++, c++) {
        const known = !ours || this.ours[c] === 1;
        if (known && goal[c] >= 1) continue;
        if (only !== null && only[c] === 0) continue;
        const dx = (i + 0.5) * FOG_CELL - x;
        const v = (reach - Math.sqrt(dx * dx + dz * dz)) / FEATHER;
        if (!known && v > 0.5) {
          this.ours[c] = 1;
          this.fresher.push(c);
        }
        if (v > goal[c]) this.raise(c, v > 1 ? 1 : v);
      }
    }
  }

  private raise(cell: number, goal: number): void {
    if (goal <= this.goal[cell]) return;
    this.goal[cell] = goal;
    if (this.live[cell] === 1) return;
    this.live[cell] = 1;
    this.active.push(cell);
  }

  /** Fraction of the map in sight, for tests. */
  share(): number {
    let n = 0;
    for (const v of this.goal) if (v > 0.5) n++;
    return n / this.goal.length;
  }

  get enabled(): boolean {
    return this.fog;
  }
}
