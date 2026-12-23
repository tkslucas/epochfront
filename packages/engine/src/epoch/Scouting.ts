import type {
  Feature,
  Scout,
  SpyTask,
} from "@openfront/engine-api/epoch/State";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import type { Tick } from "@openfront/engine-api/game/GameTypes";
import {
  HOME_SIGHT,
  MAX_SCOUTS,
  pathTicks,
  SCOUT_REACH,
  SCOUT_SIGHT,
  scoutAt,
  scoutPath,
  scoutSupplies,
  suppliesLeft,
} from "@openfront/engine-lib/epoch/Scouts";
import type { PseudoRandom } from "@openfront/engine-lib/PseudoRandom";
import type { Game, Player } from "../game/Game";
import type { Spying } from "./Spying";

/** What a find adds to the supplies, up to what they set out with. */
const RESUPPLY = 100;
/** The longest stretch before looking around again, once wandering. */
const STRETCH = 150;
/** Places considered for the next stretch, and how far off. */
const LOOKS = 14;
const ROAM = 80;
/** Ticks an order may take: across any map, through friendly land. */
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
  ageOf(player: number): number;
  sails(player: number): boolean;
  /** Whether their scouts are spies by now. */
  spies(player: number): boolean;
}

/**
 * Scouts go where they are sent, then wander: to a village or natural wonder
 * in sight, else to new ground, until their supplies run out. On their own and
 * their friends' land they live off it, and supplies last. So they do for a
 * spy with a task.
 */
export class Scouting {
  /** Scouts whose way the clients don't know yet. */
  private readonly told = new Set<number>();

  constructor(
    private readonly world: ScoutingWorld,
    private readonly spying: Spying,
    private walkers: Walker[] = [],
  ) {}

  of(player: number): number {
    return this.walkers.filter((w) => w.player === player).length;
  }

  /** False when there is no way from the player's land. */
  send(player: Player, to: TileRef, id: number): boolean {
    const { game } = this.world;
    const me = player.smallID();
    const spy = this.world.spies(me);
    const task = spy ? this.spying.task(player, to) : null;
    const goal = task?.tile ?? to;
    const from = home(game, [player], goal);
    if (from === null || this.of(me) >= MAX_SCOUTS) return false;
    const supplies = scoutSupplies(this.world.ageOf(me));
    const sails = this.world.sails(me);
    const path = scoutPath(game.map(), from, goal, FAR, sails);
    if (path.length < 2) return false;
    const now = game.ticks();
    // The first steps, in sight of home, are free.
    const out = path.findIndex(
      (t) => game.euclideanDistSquared(t, from) > HOME_SIGHT * HOME_SIGHT,
    );
    const free = pathTicks(game.width(), out < 0 ? path : path.slice(0, out));
    this.walkers.push({
      id,
      player: me,
      path,
      from: now,
      until: now + pathTicks(game.width(), path),
      left: free + supplies,
      away: null,
      spy,
      task,
      trail: [from],
    });
    this.told.add(id);
    return true;
  }

  /** Sends one already out somewhere else, on the supplies it has left. */
  turn(player: Player, to: TileRef, id: number): void {
    const { game } = this.world;
    const w = this.walkers.find((s) => s.id === id);
    if (w === undefined || w.player !== player.smallID()) return;
    const now = game.ticks();
    const { index } = scoutAt(game.width(), w.path, now - w.from);
    // It finishes the step it is on, so nobody sees it jump.
    const step = w.path.slice(index, index + 2);
    const at = step[step.length - 1];
    const sails = this.world.sails(w.player);
    // Hands full, they only change the way home.
    const task =
      w.task !== null && w.task.loot !== null
        ? w.task
        : w.spy
          ? this.spying.task(player, to)
          : null;
    const goal = task?.loot === null ? task.tile : to;
    const path = scoutPath(game.map(), at, goal, FAR, sails);
    // Already beside the building they are asked to visit.
    if (path.length < 2 && task === null) return;
    w.task = task;
    this.remember(w, w.path.slice(0, index + 1));
    w.from += pathTicks(game.width(), w.path.slice(0, index + 1));
    if (step.length === 1) w.from = now;
    w.path = [...step, ...path.slice(1)];
    w.until = w.from + pathTicks(game.width(), w.path);
    this.told.add(id);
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

  private supply(w: Walker, left: number, away: Tick | null): void {
    w.left = left;
    w.away = away;
    this.told.add(w.id);
  }

  /** Every few ticks. */
  walk(now: Tick): void {
    const { world } = this;
    const { game } = world;
    this.spying.settle(now);
    for (const w of this.walkers) {
      if (suppliesLeft(w, now) <= 0) continue;
      const player = game.playerBySmallID(w.player);
      if (!player.isPlayer() || !player.isAlive()) {
        this.supply(w, 0, now);
        continue;
      }
      const at = w.path[scoutAt(game.width(), w.path, now - w.from).index];
      if (!w.spy && world.spies(w.player)) {
        w.spy = true;
        this.told.add(w.id);
      }
      const safe = this.friendly(w.player, at);
      if (w.spy && !safe && this.spying.caught(player, w, at)) {
        this.supply(w, 0, now);
        continue;
      }
      if (w.task !== null && !this.spy(player, w, w.task, at, safe, now)) {
        this.supply(w, 0, now);
        continue;
      }
      const fed = safe || w.task !== null;
      if (fed !== (w.away === null)) {
        this.supply(w, suppliesLeft(w, now), fed ? null : now);
      }
      for (const f of world.features()) {
        if (!world.wants(f, w.player)) continue;
        const d = game.euclideanDistSquared(at, f.tile);
        const reach = f.kind === "landmark" ? SCOUT_SIGHT : SCOUT_REACH;
        if (d > reach * reach) continue;
        world.collect(f, w.player);
        const most = scoutSupplies(world.ageOf(w.player));
        const left = suppliesLeft(w, now);
        const more = Math.max(left, Math.min(most, left + RESUPPLY));
        this.supply(w, more, w.away === null ? null : now);
      }
      if (w.task === null && now >= w.until) this.wander(w, at, now);
    }
    // One that ended early goes once the clients have heard.
    const over = (w: Walker) =>
      suppliesLeft(w, now) <= 0 && !this.told.has(w.id);
    if (this.walkers.some(over)) {
      this.walkers = this.walkers.filter((w) => !over(w));
    }
  }

  /** One step of a spy's task; false when they are done, or lost. */
  private spy(
    player: Player,
    w: Walker,
    task: SpyTask,
    at: TileRef,
    safe: boolean,
    now: Tick,
  ): boolean {
    const { game } = this.world;
    const { hides } = task;
    const step = this.spying.step(player, w, task, at, safe, now);
    if (step === "over") return false;
    if (step === "free") {
      w.task = null;
      this.told.add(w.id);
    }
    if (step === "on" && task.hides !== hides) {
      this.remember(w, w.path);
      w.path = [at];
      w.from = now;
      w.until = task.hides!;
      this.told.add(w.id);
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
      w.path = path;
      w.from = now;
      w.until = now + Math.max(10, pathTicks(game.width(), path));
      this.told.add(w.id);
    }
    return true;
  }

  private wander(w: Walker, at: TileRef, now: Tick): void {
    const { game } = this.world;
    this.remember(w, w.path);
    const path = this.towardFind(w, at) ?? this.towardNew(w, at);
    // Shut in: look again in a moment.
    w.path = path ?? [at];
    w.from = now;
    w.until = now + (path === null ? 10 : pathTicks(game.width(), path));
    this.told.add(w.id);
  }

  private way(w: Walker, at: TileRef, to: TileRef): TileRef[] | null {
    const sails = this.world.sails(w.player);
    const map = this.world.game.map();
    const path = scoutPath(map, at, to, STRETCH, sails);
    return path.length < 2 ? null : path;
  }

  /** To the nearest village or natural wonder they can see and get to. */
  private towardFind(w: Walker, at: TileRef): TileRef[] | null {
    const { world } = this;
    const { game } = world;
    const near = world
      .features()
      .filter((f) => world.wants(f, w.player))
      .map((f) => ({ f, d: game.euclideanDistSquared(at, f.tile) }))
      .filter(({ d }) => d <= SCOUT_SIGHT * SCOUT_SIGHT)
      .sort((a, b) => a.d - b.d || a.f.id - b.f.id);
    for (const { f } of near) {
      const path = this.way(w, at, f.tile);
      if (path === null) continue;
      const end = path[path.length - 1];
      const d = game.euclideanDistSquared(end, f.tile);
      const reach = f.kind === "landmark" ? SCOUT_SIGHT : SCOUT_REACH;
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

  /** Those whose way or supplies changed since last asked. */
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
