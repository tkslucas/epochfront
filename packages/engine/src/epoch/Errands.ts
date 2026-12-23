import type {
  Loan,
  Moment,
  ScoutTask,
  SpyJob,
} from "@openfront/engine-api/epoch/State";
import type { WonderId } from "@openfront/engine-api/epoch/Wonders";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import type { Tick } from "@openfront/engine-api/game/GameTypes";
import {
  GUARD_REACH,
  LOAN_TICKS,
  SCOUT_TARGETS,
  SPY_GUARDED,
  SPY_HIDES,
  SPY_PICK,
  SPY_REACH,
  spyGold,
  spyJob,
  spyScience,
  SWITCHED_OFF,
} from "@openfront/engine-lib/epoch/Spies";
import type { Game, Player, Unit } from "../game/Game";
import type { Walker } from "./Scouting";

export interface ErrandsWorld {
  game: Game;
  /** Whether they keep an epoch: tribes have nothing worth a visit. */
  plays(player: Player): boolean;
  ageOf(player: Player): number;
  /** A rival's science a second. */
  scienceOf(player: Player): number;
  /** What the technology being learned costs; Infinity when there is none. */
  learning(player: Player): number;
  learn(player: Player, science: number): void;
  /** Science the first visit to a country brings in this age. */
  lesson(player: Player): number;
  /** Whether a wonder's effect is theirs now. */
  enjoys(player: Player, wonder: WonderId): boolean;
  /** Whose wonders do something else from now on. */
  changed(player: number): void;
  /** Told whoever a job was done to. */
  robbed(player: Player): void;
  tell(moment: Moment): void;
}

export interface ErrandsState {
  /** Buildings nobody can rob for now, and until when. */
  guarded: [unit: number, until: Tick][];
  off: [unit: number, until: Tick][];
  loans: Loan[];
  /** In which age each last visited a country, by smallID, or a wonder. */
  visits: [player: number, to: string, age: number][];
}

/** What comes of an errand on one step. */
export type ErrandStep = "on" | "homeward" | "free" | "over";

const isTheft = (job: ScoutTask["job"]): job is SpyJob =>
  job !== "guard" && job !== "visit";

/**
 * What scouts do at buildings. They look around anyone's, once an age, and
 * borrow what a wonder does; later they rob rivals and switch things off. What
 * they take only counts on friendly land. Only a scout on guard stops them.
 */
export class Errands {
  private readonly guarded: Map<number, Tick>;
  private readonly off: Map<number, Tick>;
  private loans: Loan[];
  private readonly visits = new Map<string, number>();
  private readonly told = new Set<number>();
  private lent = false;

  constructor(
    private readonly world: ErrandsWorld,
    state: ErrandsState = { guarded: [], off: [], loans: [], visits: [] },
  ) {
    this.guarded = new Map(state.guarded);
    this.off = new Map(state.off);
    this.loans = state.loans;
    for (const [p, to, age] of state.visits) this.visits.set(`${p}/${to}`, age);
  }

  /** Forgets what has passed. */
  settle(now: Tick): void {
    for (const list of [this.guarded, this.off]) {
      for (const [unit, until] of list) if (until <= now) list.delete(unit);
    }
    this.drop((l) => l.until <= now);
  }

  /** Tells everyone whose effects a loan changes. */
  private lend(loan: Loan): void {
    this.lent = true;
    this.world.changed(loan.player);
    if (!loan.taken) return;
    for (const p of this.world.game.players()) this.world.changed(p.smallID());
  }

  anyOff(): boolean {
    return this.off.size > 0;
  }

  isOff(unit: number): boolean {
    return (this.off.get(unit) ?? 0) > this.world.game.ticks();
  }

  /** The wonders that do something for a player who holds these. */
  effects(player: number, held: readonly WonderId[]): WonderId[] {
    if (this.loans.length === 0) return [...held];
    const mine = new Set(
      held.filter((id) => !this.loans.some((l) => l.taken && l.wonder === id)),
    );
    for (const l of this.loans) if (l.player === player) mine.add(l.wonder);
    return [...mine];
  }

  /** The wonder is no more, and neither is what it did. */
  lost(wonder: WonderId): void {
    this.drop((l) => l.wonder === wonder);
  }

  /** Whoever holds it now has its effect, too. */
  captured(wonder: WonderId, by: number): void {
    this.drop((l) => l.wonder === wonder && (l.taken || l.player === by));
  }

  private drop(which: (loan: Loan) => boolean): void {
    const over = this.loans.filter(which);
    if (over.length === 0) return;
    this.loans = this.loans.filter((l) => !which(l));
    for (const loan of over) this.lend(loan);
  }

  // ---- What there is to do ----

  private stands(unit: Unit): boolean {
    return (
      unit.isActive() &&
      !unit.isUnderConstruction() &&
      this.world.plays(unit.owner())
    );
  }

  /** Whether a visit to someone else's building still pays in this age. */
  pays(player: Player, unit: Unit): boolean {
    const wonder = unit.wonder();
    if (wonder !== undefined) {
      if (this.world.enjoys(player, wonder)) return false;
      if (this.loans.some((l) => l.taken && l.wonder === wonder)) return false;
    }
    return this.fresh(player, wonder ?? String(unit.owner().smallID()));
  }

  private fresh(player: Player, to: string): boolean {
    const last = this.visits.get(`${player.smallID()}/${to}`);
    return last === undefined || last < this.world.ageOf(player);
  }

  /** What a visit pays for now, among these countries and wonders. */
  unseen<T extends string | number>(player: Player, places: T[]): T[] {
    return places.filter((to) => this.fresh(player, String(to)));
  }

  /** What a scout can do to a rival's building now. */
  theft(player: Player, unit: Unit): SpyJob | null {
    const owner = unit.owner();
    if (owner === player || player.isFriendly(owner) || !this.stands(unit)) {
      return null;
    }
    if (this.guarded.has(unit.id())) return null;
    if (this.world.enjoys(owner, "forbidden_city")) return null;
    return spyJob(unit.type(), this.world.ageOf(player));
  }

  /** What an order to a building means, if anything. */
  private job(player: Player, unit: Unit): ScoutTask["job"] | null {
    if (!this.stands(unit)) return null;
    if (unit.owner() === player) return "guard";
    return (
      this.theft(player, unit) ?? (this.pays(player, unit) ? "visit" : null)
    );
  }

  private taskAt(unit: Unit, job: ScoutTask["job"]): ScoutTask {
    return {
      unit: unit.id(),
      tile: unit.tile(),
      owner: unit.owner().smallID(),
      job,
      hides: null,
      loot: null,
    };
  }

  /** The building an order to this place means, if any. */
  task(player: Player, to: TileRef): ScoutTask | null {
    for (const unit of this.near(to, SPY_PICK)) {
      const job = this.job(player, unit);
      if (job !== null) return this.taskAt(unit, job);
    }
    return null;
  }

  private near(at: TileRef, range: number): Unit[] {
    return this.world.game
      .nearbyUnits(at, range, SCOUT_TARGETS)
      .sort(
        (a, b) => a.distSquared - b.distSquared || a.unit.id() - b.unit.id(),
      )
      .map(({ unit }) => unit);
  }

  /** The nearest building of a country in sight that a wanderer hasn't visited. */
  sight(player: Player, at: TileRef, range: number): Unit | null {
    return (
      this.near(at, range).find(
        (unit) => unit.wonder() === undefined && this.calls(player, unit),
      ) ?? null
    );
  }

  private calls(player: Player, unit: Unit): boolean {
    return (
      unit.owner() !== player && this.stands(unit) && this.pays(player, unit)
    );
  }

  // ---- Doing it ----

  /** Looks around the country a scout walks through. */
  pass(player: Player, at: TileRef): void {
    const unit = this.sight(player, at, SPY_REACH);
    if (unit !== null) this.learnFrom(player, unit);
  }

  private learnFrom(player: Player, unit: Unit): void {
    const host = unit.owner();
    if (!this.fresh(player, String(host.smallID()))) return;
    this.mark(player, String(host.smallID()));
    const science = Math.round(this.world.lesson(player));
    this.world.learn(player, science);
    this.world.tell({
      kind: "visit",
      player: player.smallID(),
      host: host.smallID(),
      science,
      tile: unit.tile(),
    });
  }

  private mark(player: Player, to: string): void {
    this.visits.set(`${player.smallID()}/${to}`, this.world.ageOf(player));
  }

  private borrow(player: Player, unit: Unit, taken: boolean): void {
    const wonder = unit.wonder()!;
    const now = this.world.game.ticks();
    if (!taken) this.mark(player, wonder);
    const loan: Loan = {
      wonder,
      player: player.smallID(),
      until: now + LOAN_TICKS,
      taken,
    };
    this.loans = this.loans.filter(
      (l) => l.wonder !== wonder || (!taken && l.player !== loan.player),
    );
    this.loans.push(loan);
    this.lend(loan);
    this.world.tell({
      kind: "loan",
      player: loan.player,
      owner: unit.owner().smallID(),
      wonder,
      taken,
      tile: unit.tile(),
    });
  }

  /** The guard who has them, if any; what they carried stays where it was. */
  caught(w: Walker, at: TileRef, guards: readonly Guard[]): boolean {
    const { task } = w;
    if (task === null || !isTheft(task.job)) return false;
    const { game } = this.world;
    const by = guards.find(
      (g) =>
        g.player === task.owner &&
        game.euclideanDistSquared(at, g.at) <= GUARD_REACH * GUARD_REACH,
    );
    if (by === undefined) return false;
    this.world.tell({
      kind: "spy_caught",
      player: w.player,
      by: by.player,
      tile: at,
    });
    return true;
  }

  step(
    player: Player,
    w: Walker,
    task: ScoutTask,
    at: TileRef,
    home: boolean,
    now: Tick,
  ): ErrandStep {
    if (task.loot !== null) {
      if (!home) return now >= w.until ? "homeward" : "on";
      this.deliver(player, task);
      return "over";
    }
    const unit = this.world.game.unit(task.unit);
    if (
      unit === undefined ||
      unit.owner().smallID() !== task.owner ||
      this.job(player, unit) !== task.job
    ) {
      return "free";
    }
    if (task.hides === null) {
      const d = this.world.game.euclideanDistSquared(at, task.tile);
      if (d > SPY_REACH * SPY_REACH) return now >= w.until ? "free" : "on";
      if (task.job === "guard") {
        task.hides = w.ends;
        return "on";
      }
      if (task.job === "visit" && unit.wonder() !== undefined) {
        this.borrow(player, unit, false);
      }
      this.learnFrom(player, unit);
      if (task.job === "visit") return "free";
      task.hides = now + SPY_HIDES;
      return "on";
    }
    if (now < task.hides) return "on";
    return this.finish(player, task, unit, now);
  }

  private finish(
    player: Player,
    task: ScoutTask,
    unit: Unit,
    now: Tick,
  ): ErrandStep {
    const owner = unit.owner();
    const watch = task.job === "wonder" ? LOAN_TICKS * 2 : SPY_GUARDED;
    this.guarded.set(task.unit, now + watch);
    this.world.robbed(owner);
    this.told.add(task.unit);
    switch (task.job as SpyJob) {
      case "off":
        this.off.set(task.unit, now + SWITCHED_OFF);
        this.world.tell({
          kind: "spy_off",
          player: player.smallID(),
          victim: task.owner,
          unit: unit.type(),
          tile: task.tile,
        });
        return "free";
      case "wonder":
        this.borrow(player, unit, true);
        return "free";
      case "gold":
        task.loot = spyGold(Number(owner.gold()));
        break;
      case "science":
        task.loot = spyScience(
          this.world.scienceOf(owner),
          this.world.learning(player),
        );
        break;
    }
    task.hides = null;
    return "homeward";
  }

  private deliver(player: Player, task: ScoutTask): void {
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

  // ---- Telling and saving ----

  /** What changed since last asked. */
  news(): { guarded: [number, Tick][]; off: [number, Tick][]; loans?: Loan[] } {
    const fresh = (list: Map<number, Tick>) =>
      [...list].filter(([unit]) => this.told.has(unit));
    const news = { guarded: fresh(this.guarded), off: fresh(this.off) };
    this.told.clear();
    if (!this.lent) return news;
    this.lent = false;
    return { ...news, loans: this.loans.map((l) => ({ ...l })) };
  }

  resync(): void {
    for (const unit of this.guarded.keys()) this.told.add(unit);
    this.lent = true;
  }

  save(): ErrandsState {
    return {
      guarded: [...this.guarded],
      off: [...this.off],
      loans: this.loans.map((l) => ({ ...l })),
      visits: [...this.visits].map(([key, age]) => {
        const [player, to] = key.split("/");
        return [Number(player), to, age];
      }),
    };
  }
}

/** A scout who stands watch, and where. */
export interface Guard {
  player: number;
  at: TileRef;
}
