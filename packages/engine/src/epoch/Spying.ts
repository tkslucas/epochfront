import type { Moment, SpyTask } from "@openfront/engine-api/epoch/State";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import { type Tick, UnitType } from "@openfront/engine-api/game/GameTypes";
import {
  FORT_DOWN,
  SPY_CAUGHT,
  SPY_GUARDED,
  SPY_HIDES,
  SPY_JOBS,
  SPY_PICK,
  SPY_REACH,
  SPY_TARGETS,
  spyGold,
  spyScience,
} from "@openfront/engine-lib/epoch/Spies";
import type { Game, Player, Unit } from "../game/Game";
import type { Walker } from "./Scouting";

export interface SpyingWorld {
  game: Game;
  /** Whether they keep an epoch: tribes have nothing worth a spy. */
  plays(player: Player): boolean;
  /** A rival's science a second. */
  scienceOf(player: Player): number;
  /** What the technology being learned costs; Infinity when there is none. */
  learning(player: Player): number;
  learn(player: Player, science: number): void;
  tell(moment: Moment): void;
}

export interface SpyingState {
  /** Buildings on their guard after a visit, and until when. */
  guarded: [unit: number, until: Tick][];
  /** Forts knocked out, and until when. */
  down: [unit: number, until: Tick][];
}

/** What comes of a spy's task on one step. */
export type SpyStep = "on" | "homeward" | "free" | "over";

/**
 * Spies hide in a rival's building, then carry what they took home: it only
 * counts on friendly land. Forts catch those who come close.
 */
export class Spying {
  private readonly guarded: Map<number, Tick>;
  private readonly down: Map<number, Tick>;
  private readonly told = new Set<number>();

  constructor(
    private readonly world: SpyingWorld,
    state: SpyingState = { guarded: [], down: [] },
  ) {
    this.guarded = new Map(state.guarded);
    this.down = new Map(state.down);
  }

  /** Forgets what has passed. */
  settle(now: Tick): void {
    for (const list of [this.guarded, this.down]) {
      for (const [unit, until] of list) if (until <= now) list.delete(unit);
    }
  }

  anyFortDown(): boolean {
    return this.down.size > 0;
  }

  fortDown(unit: number): boolean {
    return (this.down.get(unit) ?? 0) > this.world.game.ticks();
  }

  /** Whether a spy of this player can do something in a building. */
  open(player: Player, unit: Unit): boolean {
    const owner = unit.owner();
    return (
      unit.isActive() &&
      !unit.isUnderConstruction() &&
      SPY_JOBS[unit.type()] !== undefined &&
      owner !== player &&
      !player.isFriendly(owner) &&
      this.world.plays(owner) &&
      !this.guarded.has(unit.id())
    );
  }

  /** The building an order to this place means, if any. */
  task(player: Player, to: TileRef): SpyTask | null {
    const near = this.world.game
      .nearbyUnits(to, SPY_PICK, SPY_TARGETS)
      .filter(({ unit }) => this.open(player, unit))
      .sort(
        (a, b) => a.distSquared - b.distSquared || a.unit.id() - b.unit.id(),
      )[0];
    if (near === undefined) return null;
    const { unit } = near;
    return {
      unit: unit.id(),
      job: SPY_JOBS[unit.type()]!,
      tile: unit.tile(),
      owner: unit.owner().smallID(),
      hides: null,
      loot: null,
    };
  }

  /** The owner of a working fort close enough to catch a spy here. */
  watched(player: Player, at: TileRef, but?: number): Player | null {
    const near = this.world.game
      .nearbyUnits(at, SPY_CAUGHT, UnitType.DefensePost)
      .filter(({ unit }) => {
        const owner = unit.owner();
        return (
          unit.id() !== but &&
          unit.isActive() &&
          !unit.isUnderConstruction() &&
          owner !== player &&
          !player.isFriendly(owner) &&
          !this.fortDown(unit.id())
        );
      })
      .sort(
        (a, b) => a.distSquared - b.distSquared || a.unit.id() - b.unit.id(),
      )[0];
    return near?.unit.owner() ?? null;
  }

  /** True when a fort has them; what they carried stays where it was. */
  caught(player: Player, w: Walker, at: TileRef): boolean {
    const but = w.task?.job === "fort" ? w.task.unit : undefined;
    const by = this.watched(player, at, but);
    if (by === null) return false;
    this.world.tell({
      kind: "spy_caught",
      player: w.player,
      by: by.smallID(),
      tile: at,
    });
    return true;
  }

  step(
    player: Player,
    w: Walker,
    task: SpyTask,
    at: TileRef,
    home: boolean,
    now: Tick,
  ): SpyStep {
    if (task.loot !== null) {
      if (!home) return now >= w.until ? "homeward" : "on";
      this.deliver(player, task);
      return "over";
    }
    const unit = this.world.game.unit(task.unit);
    const open =
      unit !== undefined &&
      unit.owner().smallID() === task.owner &&
      this.open(player, unit);
    if (!open) return "free";
    if (task.hides === null) {
      const d = this.world.game.euclideanDistSquared(at, task.tile);
      if (d > SPY_REACH * SPY_REACH) return now >= w.until ? "free" : "on";
      task.hides = now + SPY_HIDES;
      return "on";
    }
    if (now < task.hides) return "on";
    this.guarded.set(task.unit, now + SPY_GUARDED);
    this.told.add(task.unit);
    if (task.job === "fort") {
      this.down.set(task.unit, now + FORT_DOWN);
      this.world.tell({
        kind: "spy_fort",
        player: w.player,
        victim: task.owner,
        tile: task.tile,
      });
      return "free";
    }
    const owner = unit.owner();
    task.loot =
      task.job === "gold"
        ? spyGold(Number(owner.gold()))
        : spyScience(this.world.scienceOf(owner), this.world.learning(player));
    task.hides = null;
    return "homeward";
  }

  private deliver(player: Player, task: SpyTask): void {
    const victim = this.world.game.playerBySmallID(task.owner);
    // Friends by now, or gone: nothing changes hands.
    if (!victim.isPlayer() || !victim.isAlive()) return;
    if (player.isFriendly(victim)) return;
    let amount = task.loot ?? 0;
    if (task.job === "gold") {
      const gold = victim.removeGold(BigInt(amount));
      player.addGold(gold);
      amount = Number(gold);
    } else this.world.learn(player, amount);
    if (amount <= 0) return;
    this.world.tell({
      kind: "spy_stole",
      player: player.smallID(),
      victim: task.owner,
      what: task.job === "gold" ? "gold" : "science",
      amount,
      tile: task.tile,
    });
  }

  /** Buildings visited since last asked. */
  news(): SpyingState {
    const fresh = (list: Map<number, Tick>) =>
      [...list].filter(([unit]) => this.told.has(unit));
    const news = { guarded: fresh(this.guarded), down: fresh(this.down) };
    this.told.clear();
    return news;
  }

  resync(): void {
    for (const unit of this.guarded.keys()) this.told.add(unit);
  }

  save(): SpyingState {
    return { guarded: [...this.guarded], down: [...this.down] };
  }
}
