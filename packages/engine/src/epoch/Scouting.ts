import type { Feature, Scout } from "@openfront/engine-api/epoch/State";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import type { Tick } from "@openfront/engine-api/game/GameTypes";
import {
  HOME_SIGHT,
  MAX_SCOUTS,
  pathTicks,
  SCOUT_REACH,
  SCOUT_SIGHT,
  SCOUT_SPOTS,
  scoutAt,
  scoutPath,
  scoutSupplies,
} from "@openfront/engine-lib/epoch/Scouts";
import type { PseudoRandom } from "@openfront/engine-lib/PseudoRandom";
import type { Game, Player } from "../game/Game";

/** What a find adds to the supplies, up to what they set out with. */
const RESUPPLY = 100;
/** The longest stretch before looking around again, once wandering. */
const STRETCH = 90;
/** Places considered for the next stretch. */
const LOOKS = 14;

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
}

/**
 * Scouts go where they are sent, then wander: to a village or natural wonder
 * in sight, else to new ground, until their supplies run out.
 */
export class Scouting {
  /** Scouts whose way the clients don't know yet. */
  private readonly told = new Set<number>();

  constructor(
    private readonly world: ScoutingWorld,
    private walkers: Walker[] = [],
  ) {}

  of(player: number): number {
    return this.walkers.filter((w) => w.player === player).length;
  }

  /** False when there is no way from the player's land. */
  send(player: Player, to: TileRef, id: number): boolean {
    const { game } = this.world;
    const me = player.smallID();
    const from = home(game, player, to);
    if (from === null || this.of(me) >= MAX_SCOUTS) return false;
    const supplies = scoutSupplies(this.world.ageOf(me));
    const sails = this.world.sails(me);
    const path = scoutPath(game.map(), from, to, supplies + STRETCH, sails);
    if (path.length < 2) return false;
    const now = game.ticks();
    // Supplies last from where the land goes out of sight.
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
      ends: now + free + supplies,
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
    const left = Math.max(STRETCH, w.ends - now);
    const path = scoutPath(game.map(), at, to, left, sails);
    if (path.length < 2) return;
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
  }

  /** Every few ticks. */
  walk(now: Tick): void {
    const { world } = this;
    const { game } = world;
    const over = (w: Walker) => {
      const player = game.playerBySmallID(w.player);
      return now >= w.ends || !player.isPlayer() || !player.isAlive();
    };
    for (const w of this.walkers) {
      if (over(w)) continue;
      const at = w.path[scoutAt(game.width(), w.path, now - w.from).index];
      for (const f of world.features()) {
        if (!world.wants(f, w.player)) continue;
        const d = game.euclideanDistSquared(at, f.tile);
        const reach = f.kind === "landmark" ? SCOUT_SPOTS : SCOUT_REACH;
        if (d > reach * reach) continue;
        world.collect(f, w.player);
        const most = now + scoutSupplies(world.ageOf(w.player));
        w.ends = Math.max(w.ends, Math.min(most, w.ends + RESUPPLY));
        this.told.add(w.id);
      }
      if (now >= w.until) this.wander(w, at, now);
    }
    if (this.walkers.some(over)) {
      this.walkers = this.walkers.filter((w) => !over(w));
    }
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
      const reach = f.kind === "landmark" ? SCOUT_SPOTS : SCOUT_REACH;
      if (d <= reach * reach) return path;
    }
    return null;
  }

  /** To the place farthest from where they have been and from home. */
  private towardNew(w: Walker, at: TileRef): TileRef[] | null {
    const { game } = this.world;
    const random = this.world.random();
    const places: { to: TileRef; worth: number }[] = [];
    for (let i = 0; i < LOOKS; i++) {
      const x = game.x(at) + random.nextInt(-50, 51);
      const y = game.y(at) + random.nextInt(-50, 51);
      if (!game.isValidCoord(x, y)) continue;
      const to = game.ref(x, y);
      if (!game.isLand(to) || game.isImpassable(to)) continue;
      let worth = Infinity;
      for (const been of w.trail) {
        worth = Math.min(worth, game.euclideanDistSquared(to, been));
      }
      if (game.ownerID(to) === w.player) worth /= 8;
      places.push({ to, worth });
    }
    places.sort((a, b) => b.worth - a.worth || a.to - b.to);
    for (const { to } of places.slice(0, 4)) {
      const path = this.way(w, at, to);
      if (path !== null) return path;
    }
    return null;
  }

  /** Those who set out, turned or found something since last asked. */
  news(): Scout[] {
    const news = this.walkers
      .filter((w) => this.told.has(w.id))
      .map(({ trail: _, ...scout }) => scout);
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
      trail: [...w.trail],
    }));
  }
}

/** The player's border tile nearest to where the scout is going. */
function home(game: Game, player: Player, to: TileRef): TileRef | null {
  let best: TileRef | null = null;
  let least = Infinity;
  for (const tile of player.borderTiles()) {
    if (!game.isLand(tile)) continue;
    const d = game.euclideanDistSquared(tile, to);
    if (d > least || (d === least && tile > (best ?? -1))) continue;
    least = d;
    best = tile;
  }
  return best;
}
