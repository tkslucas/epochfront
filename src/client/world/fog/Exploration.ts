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
/** Cells a side of the blocks that are passed over once all in them is seen. */
const BLOCK = 8;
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
  /** Those just come upon. */
  private readonly strangers = new Set<number>();
  /** Cells one of us has seen, not only as part of someone's land. */
  private readonly ours: Uint8Array;
  private fresher: number[] = [];
  private readonly blocks: number;
  /** Cells of each block not in full sight yet, of anyone and of one of us. */
  private readonly dim: Uint8Array;
  private readonly dimToUs: Uint8Array;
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
    this.blocks = Math.ceil(this.cols / BLOCK);
    this.dim = new Uint8Array(this.blocks * Math.ceil(this.rows / BLOCK));
    for (let i = 0; i < n; i++) this.dim[this.blockOf(i)]++;
    this.dimToUs = this.dim.slice();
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
    this.watch(game, [me, ...me.allies()]);

    for (const tile of game.recentlyUpdatedTiles()) {
      const id = game.tileState(tile) & OWNER;
      const cell = this.cellOf(game.x(tile), game.y(tile));
      const mine = this.watchers.get(id);
      const w = mine ?? this.met.get(id);
      if (w === undefined) {
        if (this.ours[cell] === 1) this.meet(id);
        continue;
      }
      if (w.cells.has(cell)) continue;
      w.cells.add(cell);
      this.stampCell(cell, w.radius, mine !== undefined);
    }
    const farther = (id: number): number => {
      const p = game.playerBySmallID(id);
      return p.isPlayer() ? p.mod("lookout") : 0;
    };
    const boats = [UnitType.Warship, UnitType.TransportShip] as const;
    for (const id of this.watchers.keys()) {
      for (const unit of game.unitsOwnedBy(id)) {
        if (!boats.includes(unit.type() as (typeof boats)[number])) continue;
        const tile = unit.tile();
        this.look(game.x(tile), game.y(tile), BOAT_SIGHT + farther(id));
      }
    }
    for (const s of game.epoch.scouts.values()) {
      if (!this.watchers.has(s.player)) continue;
      const { index } = scoutAt(this.width, s, game.ticks());
      const tile = s.path[index];
      this.look(game.x(tile), game.y(tile), SCOUT_SIGHT + farther(s.player));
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
      this.meet(game.tileState(game.ref(x, y)) & OWNER);
    }
    if (this.strangers.size === 0) return;
    for (const [id, cells] of this.landsOf(game, this.strangers)) {
      this.met.set(id, { radius: 2, goal: MET_SIGHT, stamped: -1, cells });
    }
    this.strangers.clear();
  }

  /** Shows all the land of someone, from the end of this tick and as it grows. */
  private meet(id: number): void {
    if (id === 0 || this.met.has(id) || this.watchers.has(id)) return;
    this.strangers.add(id);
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
      this.stampLand(w.cells, w.radius, ours);
    }
  }

  /** `stampCell` for all of someone's land: only from its edges is there more to see. */
  private stampLand(
    cells: ReadonlySet<number>,
    radius: number,
    ours: boolean,
  ): void {
    const { cols, sea } = this;
    const inside = (radius + FEATHER / 2) / FEATHER;
    const lookout = (c: number) => sea?.[c] === 1 && cells.has(c);
    for (const c of cells) {
      const inner =
        cells.has(c - 1) &&
        cells.has(c + 1) &&
        cells.has(c - cols) &&
        cells.has(c + cols);
      const i = c % cols;
      const j = Math.floor(c / cols);
      const x = (i + 0.5) * FOG_CELL;
      const y = (j + 0.5) * FOG_CELL;
      if (inner) this.show(c, inside, ours);
      else this.stamp(x, y, radius, ours);
      if (!ours || i % 2 !== 0 || j % 2 !== 0 || !lookout(c)) continue;
      const within =
        lookout(c - 2) &&
        lookout(c + 2) &&
        lookout(c - 2 * cols) &&
        lookout(c + 2 * cols);
      if (!within) this.lookOut(x, y, radius);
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

  private watch(game: GameView, players: readonly PlayerView[]): void {
    const goals = new Map<number, number>();
    for (const player of players) {
      const id = player.smallID();
      const goal = SIGHT + player.mod("vision");
      if (goal > (this.watchers.get(id)?.goal ?? -1)) goals.set(id, goal);
    }
    if (goals.size === 0) return;
    for (const [id, cells] of this.landsOf(game, goals)) {
      const radius = this.watchers.get(id)?.radius ?? 5;
      const goal = goals.get(id)!;
      this.watchers.set(id, { radius, goal, stamped: radius - 3, cells });
    }
  }

  /** The cells each of them has land in: a look at every tile, so one for all. */
  private landsOf(
    game: GameView,
    ids: { keys(): Iterable<number> },
  ): Map<number, Set<number>> {
    const lands = new Map<number, Set<number>>();
    const byID: (Set<number> | undefined)[] = new Array(OWNER + 1);
    for (const id of ids.keys()) lands.set(id, (byID[id] = new Set()));
    const state = game.tileStateBuffer();
    let last = -1;
    let owner = -1;
    for (let i = 0; i < state.length; i++) {
      const id = state[i] & OWNER;
      const cells = byID[id];
      if (cells === undefined) continue;
      const cell = this.cellOf(i % this.width, (i / this.width) | 0);
      if (cell === last && id === owner) continue;
      cells.add((last = cell));
      owner = id;
    }
    return lands;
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
    const dim = ours ? this.dimToUs : this.dim;
    for (let bz = Math.floor(z0 / BLOCK); bz * BLOCK <= z1; bz++) {
      for (let bx = Math.floor(x0 / BLOCK); bx * BLOCK <= x1; bx++) {
        if (dim[bz * this.blocks + bx] === 0) continue;
        const i0 = Math.max(x0, bx * BLOCK);
        const i1 = Math.min(x1, bx * BLOCK + BLOCK - 1);
        const j1 = Math.min(z1, bz * BLOCK + BLOCK - 1);
        for (let j = Math.max(z0, bz * BLOCK); j <= j1; j++) {
          const dz = (j + 0.5) * FOG_CELL - z;
          for (let i = i0, c = j * cols + i0; i <= i1; i++, c++) {
            if (goal[c] >= 1 && (!ours || this.ours[c] === 1)) continue;
            if (only !== null && only[c] === 0) continue;
            const dx = (i + 0.5) * FOG_CELL - x;
            const v = (reach - Math.sqrt(dx * dx + dz * dz)) / FEATHER;
            this.show(c, v, ours);
          }
        }
      }
    }
  }

  private show(cell: number, v: number, ours: boolean): void {
    if (ours && v > 0.5 && this.ours[cell] === 0) {
      this.ours[cell] = 1;
      this.fresher.push(cell);
      if (this.goal[cell] >= 1) this.dimToUs[this.blockOf(cell)]--;
    }
    if (v > this.goal[cell]) this.raise(cell, v > 1 ? 1 : v);
  }

  private blockOf(cell: number): number {
    const x = Math.floor((cell % this.cols) / BLOCK);
    return Math.floor(cell / this.cols / BLOCK) * this.blocks + x;
  }

  private raise(cell: number, goal: number): void {
    if (goal <= this.goal[cell]) return;
    this.goal[cell] = goal;
    if (goal >= 1) {
      const block = this.blockOf(cell);
      this.dim[block]--;
      if (this.ours[cell] === 1) this.dimToUs[block]--;
    }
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
