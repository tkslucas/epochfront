import type {
  Feature,
  Scout,
  ScoutTask,
} from "@openfront/engine-api/epoch/State";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import { type Tick, UnitType } from "@openfront/engine-api/game/GameTypes";
import {
  MAX_SCOUTS,
  pathTicks,
  SCOUT_REACH,
  SCOUT_SIGHT,
  SCOUT_TICKS,
  scoutAt,
  scoutLeft,
  scoutPath,
} from "@openfront/engine-lib/epoch/Scouts";
import { SPY_REACH } from "@openfront/engine-lib/epoch/Spies";
import type { PseudoRandom } from "@openfront/engine-lib/PseudoRandom";
import type { Game, Player } from "../game/Game";
import type { Errands, Guard } from "./Errands";

/** The longest stretch before looking around again, once wandering. */
const STRETCH = 150;
/** Places considered for the next stretch, and how far off. */
const LOOKS = 14;
const ROAM = 80;
/** Ticks the way home may take: across any map. */
const FAR = 4000;
/** Places a scout remembers having been. */
const MEMORY = 200;

/** A scout and where they have been, so they don't go back. */
export interface Walker extends Scout {
  trail: TileRef[];
}

export interface ScoutingWorld {
  game: Game;
  random: () => PseudoRandom;
  features: () => readonly Feature[];
  /** Whether there is something there for this player. */
  wants(f: Feature, player: number): boolean;
  /** The player gets what is there. */
  collect(f: Feature, player: number): void;
  sails(player: number): boolean;
  /** Tiles they see farther than others. */
  lookout(player: number): number;
  /** How many times as fast they walk. */
  pace(player: number): number;
}

/**
 * Scouts go where they are sent, then wander: to a village, a natural wonder or
 * a country in sight they haven't been to, else to new ground, until their time
 * is up.
 */
export class Scouting {
  /** Scouts whose way the clients don't know yet. */
  private readonly told = new Set<number>();

  constructor(
    private readonly world: ScoutingWorld,
    private readonly errands: Errands,
    private walkers: Walker[] = [],
  ) {}

  of(player: number): number {
    return this.walkers.filter((w) => w.player === player).length;
  }

  /** False when there is no way from the player's land. */
  send(player: Player, to: TileRef, id: number): boolean {
    const { game } = this.world;
    const me = player.smallID();
    const task = this.errands.task(player, to);
    const goal = task?.tile ?? to;
    const from =
      (task?.job === "guard" ? nearestTown(game, player, goal) : null) ??
      home(game, [player], goal);
    if (from === null || this.of(me) >= MAX_SCOUTS) return false;
    const pace = this.world.pace(me);
    const sails = this.world.sails(me);
    const path = scoutPath(game.map(), from, goal, SCOUT_TICKS * pace, sails);
    if (path.length < 2 && task === null) return false;
    const now = game.ticks();
    this.walkers.push({
      id,
      player: me,
      path,
      from: now,
      pace,
      until: now + this.ticks(path, pace),
      ends: now + SCOUT_TICKS,
      task,
      trail: [from],
    });
    this.told.add(id);
    return true;
  }

  private ticks(path: readonly TileRef[], pace: number): number {
    return Math.ceil(pathTicks(this.world.game.width(), path) / pace);
  }

  /** Sends one already out somewhere else, in the time it has left. */
  turn(player: Player, to: TileRef, id: number): void {
    const { game } = this.world;
    const w = this.walkers.find((s) => s.id === id);
    if (w === undefined || w.player !== player.smallID()) return;
    const now = game.ticks();
    const at = this.at(w, now);
    const sails = this.world.sails(w.player);
    // Hands full, they only change the way home.
    const task =
      w.task !== null && w.task.loot !== null
        ? w.task
        : this.errands.task(player, to);
    const goal = task?.loot === null ? task.tile : to;
    const time = task?.loot === null || task === null ? w.ends - now : FAR;
    const path = scoutPath(game.map(), at, goal, time * w.pace, sails);
    // Already beside the building they are asked to visit.
    if (path.length < 2 && task === null) return;
    w.task = task;
    this.remember(w, w.path);
    this.go(w, path, now);
  }

  private at(w: Walker, now: Tick): TileRef {
    return w.path[scoutAt(this.world.game.width(), w, now).index];
  }

  private go(w: Walker, path: TileRef[], now: Tick, least = 0): void {
    w.path = path;
    w.from = now;
    w.pace = this.world.pace(w.player);
    w.until = now + Math.max(least, this.ticks(path, w.pace));
    this.told.add(w.id);
  }

  private remember(w: Walker, path: readonly TileRef[]): void {
    for (let i = 3; i < path.length; i += 4) w.trail.push(path[i]);
    w.trail.push(path[path.length - 1]);
    if (w.trail.length > MEMORY) w.trail.splice(0, w.trail.length - MEMORY);
  }

  /** Whether a place is the player's, or an ally's or teammate's. */
  private friendly(player: number, at: TileRef): boolean {
    const { game } = this.world;
    const owner = game.owner(at);
    if (!owner.isPlayer()) return false;
    if (owner.smallID() === player) return true;
    const me = game.playerBySmallID(player);
    return me.isPlayer() && me.isFriendly(owner);
  }

  private guards(): Guard[] {
    return this.walkers
      .filter((w) => w.task?.job === "guard" && w.task.hides !== null)
      .map((w) => ({ player: w.player, at: w.path[w.path.length - 1] }));
  }

  private end(w: Walker, now: Tick): void {
    w.task = null;
    w.ends = now;
    this.told.add(w.id);
  }

  /** Every few ticks. */
  walk(now: Tick): void {
    const { world, errands } = this;
    const { game } = world;
    errands.settle(now);
    const guards = this.guards();
    for (const w of this.walkers) {
      if (scoutLeft(w, now) <= 0) continue;
      const player = game.playerBySmallID(w.player);
      const at = this.at(w, now);
      if (
        !player.isPlayer() ||
        !player.isAlive() ||
        errands.caught(w, at, guards)
      ) {
        this.end(w, now);
        continue;
      }
      if (w.task !== null && !this.errand(player, w, w.task, at, now)) {
        this.end(w, now);
        continue;
      }
      const sight = SCOUT_SIGHT + world.lookout(w.player);
      for (const f of world.features()) {
        if (!world.wants(f, w.player)) continue;
        const d = game.euclideanDistSquared(at, f.tile);
        const reach = f.kind === "landmark" ? sight : SCOUT_REACH;
        if (d <= reach * reach) world.collect(f, w.player);
      }
      if (w.task !== null) continue;
      errands.pass(player, at);
      if (now >= w.until) this.wander(player, w, at, now);
    }
    // One that ended early goes once the clients have heard.
    const over = (w: Walker) => scoutLeft(w, now) <= 0 && !this.told.has(w.id);
    if (this.walkers.some(over)) {
      this.walkers = this.walkers.filter((w) => !over(w));
    }
  }

  /** One step of what they are to do; false when they are done, or lost. */
  private errand(
    player: Player,
    w: Walker,
    task: ScoutTask,
    at: TileRef,
    now: Tick,
  ): boolean {
    const { game } = this.world;
    const { hides } = task;
    const safe = this.friendly(w.player, at);
    const step = this.errands.step(player, w, task, at, safe, now);
    if (step === "over") return false;
    if (step === "free") {
      w.task = null;
      this.told.add(w.id);
    }
    if (step === "on" && task.hides !== hides) {
      this.remember(w, w.path);
      this.go(w, [at], now);
      w.until = task.hides!;
    }
    if (step === "homeward") {
      const friends = game.players().filter((p) => player.isFriendly(p));
      const to = home(game, [player, ...friends], at);
      if (to === null) return false;
      const sails = this.world.sails(w.player);
      const path = scoutPath(game.map(), at, to, FAR, sails);
      // Cut off from home: nobody will hear from them.
      const end = path[path.length - 1];
      if (game.euclideanDistSquared(end, to) > 32) return false;
      path.push(to);
      this.go(w, path, now, 10);
    }
    return true;
  }

  private wander(player: Player, w: Walker, at: TileRef, now: Tick): void {
    this.remember(w, w.path);
    const path = this.towardFind(player, w, at) ?? this.towardNew(w, at);
    // Shut in: look again in a moment.
    this.go(w, path ?? [at], now, 10);
  }

  private way(w: Walker, at: TileRef, to: TileRef): TileRef[] | null {
    const sails = this.world.sails(w.player);
    const map = this.world.game.map();
    const path = scoutPath(map, at, to, STRETCH, sails);
    return path.length < 2 ? null : path;
  }

  /** To the nearest thing they can see, get to, and haven't found yet. */
  private towardFind(player: Player, w: Walker, at: TileRef): TileRef[] | null {
    const { world } = this;
    const { game } = world;
    const sight = SCOUT_SIGHT + world.lookout(w.player);
    const near = world
      .features()
      .filter((f) => world.wants(f, w.player))
      .map(({ id, kind, tile }) => ({
        id,
        tile,
        reach: kind === "landmark" ? sight : SCOUT_REACH,
      }));
    const town = this.errands.sight(player, at, sight);
    if (town !== null) {
      near.push({ id: town.id(), tile: town.tile(), reach: SPY_REACH });
    }
    const found = near
      .map((n) => ({ ...n, d: game.euclideanDistSquared(at, n.tile) }))
      .filter(({ d }) => d <= sight * sight)
      .sort((a, b) => a.d - b.d || a.id - b.id);
    for (const { tile, reach } of found) {
      const path = this.way(w, at, tile);
      if (path === null) continue;
      const d = game.euclideanDistSquared(path[path.length - 1], tile);
      if (d <= reach * reach) return path;
    }
    return null;
  }

  /** To the place farthest from where they have been, off friendly land. */
  private towardNew(w: Walker, at: TileRef): TileRef[] | null {
    const { game } = this.world;
    const random = this.world.random();
    const places: { to: TileRef; worth: number }[] = [];
    for (let i = 0; i < LOOKS; i++) {
      const x = game.x(at) + random.nextInt(-ROAM, ROAM + 1);
      const y = game.y(at) + random.nextInt(-ROAM, ROAM + 1);
      if (!game.isValidCoord(x, y)) continue;
      const to = game.ref(x, y);
      if (!game.isLand(to) || game.isImpassable(to)) continue;
      let worth = Infinity;
      for (const been of w.trail) {
        worth = Math.min(worth, game.euclideanDistSquared(to, been));
      }
      if (this.friendly(w.player, to)) worth /= 8;
      places.push({ to, worth });
    }
    places.sort((a, b) => b.worth - a.worth || a.to - b.to);
    for (const { to } of places.slice(0, 4)) {
      const path = this.way(w, at, to);
      if (path !== null) return path;
    }
    return null;
  }

  /** Those whose way changed since last asked. */
  news(): Scout[] {
    const news = this.walkers
      .filter((w) => this.told.has(w.id))
      .map(({ trail: _, ...scout }) => ({
        ...scout,
        task: scout.task === null ? null : { ...scout.task },
      }));
    this.told.clear();
    return news;
  }

  resync(): void {
    for (const w of this.walkers) this.told.add(w.id);
  }

  save(): Walker[] {
    return this.walkers.map((w) => ({
      ...w,
      path: [...w.path],
      task: w.task === null ? null : { ...w.task },
      trail: [...w.trail],
    }));
  }
}

/** The player's town nearest to a place, where guards set out. */
function nearestTown(game: Game, player: Player, to: TileRef): TileRef | null {
  let best: TileRef | null = null;
  let least = Infinity;
  for (const town of player.units(UnitType.City)) {
    if (town.isUnderConstruction()) continue;
    const d = game.euclideanDistSquared(town.tile(), to);
    if (d >= least) continue;
    least = d;
    best = town.tile();
  }
  return best;
}

/** The border tile nearest to a place, of any of these players. */
function home(
  game: Game,
  players: readonly Player[],
  to: TileRef,
): TileRef | null {
  let best: TileRef | null = null;
  let least = Infinity;
  for (const player of players) {
    for (const tile of player.borderTiles()) {
      if (!game.isLand(tile)) continue;
      const d = game.euclideanDistSquared(tile, to);
      if (d > least || (d === least && tile > (best ?? -1))) continue;
      least = d;
      best = tile;
    }
  }
  return best;
}
