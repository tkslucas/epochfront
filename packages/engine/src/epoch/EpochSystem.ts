import {
  AGES,
  LAST_AGE,
  TECHS_TO_ADVANCE,
} from "@openfront/engine-api/epoch/Ages";
import { civDef, type CivId } from "@openfront/engine-api/epoch/Civs";
import {
  type EdictId,
  edictOf,
  GOLDEN_AGE_TICKS,
  GOLDEN_CHOICE_TICKS,
} from "@openfront/engine-api/epoch/GoldenAges";
import {
  landmarkDef,
  type LandmarkId,
} from "@openfront/engine-api/epoch/Landmarks";
import {
  addMods,
  type ModKey,
  type Mods,
} from "@openfront/engine-api/epoch/Mods";
import {
  resourceDef,
  type ResourceId,
  resourceStack,
} from "@openfront/engine-api/epoch/Resources";
import type {
  EpochPrivate,
  EpochPublic,
  EpochUpdate,
  Feature,
  Fire,
  FeatureKind,
  Moment,
  VictoryKind,
  VillageReward,
} from "@openfront/engine-api/epoch/State";
import {
  buildingDef,
  HERITAGE_SECONDS,
  HERITAGE_WONDERS,
  stageOf,
  TURN_TECHS,
  VOYAGE,
  VOYAGE_COUNTDOWN_SECONDS,
} from "@openfront/engine-api/epoch/Structures";
import {
  LEARN_CHOICE_TICKS,
  type QueuePlace,
  requeue,
  type TechDef,
  TECH_BASE_COST,
  techFor,
  type TechId,
  TECHS,
} from "@openfront/engine-api/epoch/Techs";
import {
  WONDER_IDS,
  wonderDef,
  type WonderId,
} from "@openfront/engine-api/epoch/Wonders";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import {
  Difficulty,
  PlayerID,
  PlayerType,
  Tick,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import { GameUpdateType } from "@openfront/engine-api/game/GameUpdates";
import type { ClientID, GameSpeed } from "@openfront/engine-api/Schemas";
import {
  ADJACENT,
  adjacency,
  alliesTeach,
  BASE_SCIENCE,
  districtYield,
  eurekaShare,
  type Haul,
  haulOf,
  SPEED_COST,
  techCost,
  tradeTeaches,
  wonderPrice,
} from "@openfront/engine-lib/epoch/Rules";
import { scoutPrice } from "@openfront/engine-lib/epoch/Scouts";
import { inStrip } from "@openfront/engine-lib/epoch/Shots";
import { VISIT_SHARE } from "@openfront/engine-lib/epoch/Spies";
import { PseudoRandom } from "@openfront/engine-lib/PseudoRandom";
import type { Game, Player, Unit } from "../game/Game";
import type {
  SnapshotReader,
  SnapshotWriter,
} from "../snapshot/SnapshotContext";
import type { EpochState, PlayerEpochState } from "./EpochState";
import { Errands, type ErrandsState } from "./Errands";
import { eurekaProgress } from "./Eurekas";
import { PlayerEpoch } from "./PlayerEpoch";
import { Scouting, type ScoutingWorld, type Walker } from "./Scouting";

/** A feature as the world generator places it. */
export interface PlacedFeature {
  kind: FeatureKind;
  what: ResourceId | LandmarkId | "";
  name: string;
  tile: TileRef;
}

const ALL_TECHS = TECHS as readonly TechDef[];
const DISTRICTS = [UnitType.City, ...ADJACENT] as const;

/** Seconds of science kept while nothing is being researched. */
const BANK_SECONDS = 90;
const LANDMARK_SIGHT = 14;
/** Ticks an adjacency bonus is trusted before it is worked out again. */
const ADJACENCY_TICKS = 50;
/** Over how long trade income is averaged. */
const TRADE_SECONDS = 30;

/** Ages, research, golden ages, wonders and map features. */
export class EpochSystem {
  private byPlayer = new Map<number, PlayerEpoch>();
  private features: Feature[] = [];
  /** Landmark feature id to the smallIDs that have found it. */
  private found = new Map<number, Set<number>>();
  private built = new Map<
    WonderId,
    { unit: Unit; owner: number; by: number }
  >();
  /** How many living civilizations know each tech. */
  private holders = new Map<TechId, number>();
  /** Unit id to when its adjacency was last worked out. */
  private adjacencyAt = new Map<number, Tick>();
  /** Which nation each player who left had, in case they return. */
  private left = new Map<ClientID, number>();
  errands: Errands;
  /** Lines of fire that nobody can cross. */
  private fires: Fire[] = [];
  private newFires = false;
  private scouting: Scouting;
  private announced = false;
  private started = false;

  private moments: (Moment & { tick: Tick })[] = [];
  private movedFeatures = new Set<number>();
  private pendingVictory: { player: number; how: VictoryKind } | null = null;

  constructor(
    private readonly game: Game,
    public readonly civs: ReadonlyMap<PlayerID, CivId>,
    placed: readonly PlacedFeature[],
    public readonly starts: readonly TileRef[],
    private random: PseudoRandom,
    private readonly speed: GameSpeed,
    restored?: readonly PlayerEpochState[],
  ) {
    this.errands = this.errandsOf();
    this.scouting = this.scouts();
    if (restored !== undefined) {
      // Restoring: the game's players may still be empty shells.
      this.byPlayer = new Map(restored.map((p) => [p.id, PlayerEpoch.load(p)]));
      return;
    }
    this.features = placed.map((f, id) => ({
      id,
      kind: f.kind,
      what: f.what,
      name: f.name,
      tile: f.tile,
      owner: 0,
      gone: false,
    }));
    for (const p of game.allPlayers()) {
      const civ = civs.get(p.id());
      if (civ !== undefined)
        this.byPlayer.set(p.smallID(), new PlayerEpoch(civ));
    }
  }

  // ---- Queries ----

  of(player: { smallID(): number }): PlayerEpoch | undefined {
    return this.byPlayer.get(player.smallID());
  }

  mod(player: Player, key: ModKey): number {
    return this.byPlayer.get(player.smallID())?.mod(key) ?? 0;
  }

  allFeatures(): readonly Feature[] {
    return this.features;
  }

  leaderAge(): number {
    let age = 0;
    for (const e of this.byPlayer.values()) age = Math.max(age, e.age);
    return age;
  }

  /** Whether the player's technology lets them build or launch this. */
  allows(player: Player, type: UnitType): boolean {
    const e = this.of(player);
    // Tribes have no technology and are never asked to build.
    if (e === undefined) return true;
    if (type === UnitType.Wonder) return e.known.size > 0;
    if (type === UnitType.Spaceport) {
      const level = player.unitsOwned(UnitType.Spaceport);
      if (level >= VOYAGE.length) return false;
      return e.known.has(VOYAGE[level].tech);
    }
    const tech = techFor(type);
    return tech === null || e.known.has(tech);
  }

  /** What carries their goods. */
  haul(player: Player): Haul {
    const e = this.of(player);
    return e === undefined
      ? "train"
      : haulOf(stageOf(UnitType.Factory, e.knows));
  }

  /** Whether a scout has switched this building off. */
  isOff(unit: Unit): boolean {
    return this.errands.isOff(unit.id());
  }

  /** Whether a wonder does something for them now. */
  enjoys(player: Player, wonder: WonderId): boolean {
    return this.of(player)?.effects.includes(wonder) ?? false;
  }

  burning(tile: TileRef): boolean {
    if (this.fires.length === 0) return false;
    const now = this.game.ticks();
    return this.fires.some(
      (f) => f.until > now && inStrip(this.game.map(), f, tile),
    );
  }

  costOf(player: Player, tech: TechDef): number {
    const e = this.of(player);
    const id = tech.id as TechId;
    const others = (this.holders.get(id) ?? 0) - (e?.known.has(id) ? 1 : 0);
    return techCost(
      tech,
      this.speed,
      Math.max(0, others),
      this.fairShares(player),
    );
  }

  /** Land held, in equal shares of the world among its civilizations. */
  fairShares(player: Player): number {
    const share = this.game.numLandTiles() / Math.max(2, this.byPlayer.size);
    return player.numTilesOwned() / Math.max(1, share);
  }

  wonderOwner(id: WonderId): number | null {
    return this.built.get(id)?.owner ?? null;
  }

  /** Wonders this player could begin now, ignoring gold. */
  openWonders(player: Player): WonderId[] {
    const e = this.of(player);
    if (e === undefined) return [];
    if (this.siteOf(player) !== null) return [];
    return WONDER_IDS.filter(
      (id) => !this.built.has(id) && e.known.has(wonderDef(id).tech as TechId),
    );
  }

  /** The wonder the player is building. */
  siteOf(player: Player): Unit | null {
    return (
      player
        .units(UnitType.Wonder)
        .find((u) => u.isActive() && u.isUnderConstruction()) ?? null
    );
  }

  // ---- Orders ----

  research(player: Player, tech: TechId, place: QueuePlace): void {
    const e = this.of(player);
    if (e === undefined || e.known.has(tech)) return;
    e.queue = requeue(e.queue, e.known, tech, place);
    if (e.banked > 0) {
      const banked = e.banked;
      e.banked = 0;
      this.addScience(player, e, banked);
    }
  }

  callEdict(player: Player, edict: EdictId): void {
    const e = this.of(player);
    if (e === undefined || e.goldenAges < 1 || e.edict !== null) return;
    e.goldenAges--;
    e.chooseBy = null;
    const ticks = Math.floor(GOLDEN_AGE_TICKS * (1 + e.mod("golden")));
    e.edict = { id: edict, until: this.game.ticks() + ticks };
    e.changed = true;
    this.tell({ kind: "edict", player: player.smallID(), edict });
    this.refresh(player, e);
  }

  priceOfScout(player: Player): number {
    const e = this.of(player);
    if (e === undefined || this.game.config().infiniteGold()) return 0;
    return scoutPrice(e.age, this.scoutsOf(player));
  }

  scoutsOf(player: Player): number {
    return this.scouting.of(player.smallID());
  }

  /** From the player's border, where it is nearest, or turns one already out. */
  sendScout(player: Player, to: TileRef, out?: number): void {
    const e = this.of(player);
    if (e === undefined || !this.game.isValidRef(to)) return;
    if (out !== undefined) return this.scouting.turn(player, to, out);
    const price = BigInt(this.priceOfScout(player));
    if (player.gold() < price) return;
    const id = (e.scoutsSent + 1) * 1000 + player.smallID();
    if (!this.scouting.send(player, to, id)) return;
    e.scoutsSent++;
    player.removeGold(price);
  }

  private scouts(walkers?: Walker[]): Scouting {
    const world: ScoutingWorld = {
      game: this.game,
      random: () => this.random,
      features: () => this.features,
      wants: (f, player) =>
        f.kind === "village"
          ? !f.gone && f.owner === 0
          : f.kind === "landmark" && this.found.get(f.id)?.has(player) !== true,
      collect: (f, player) =>
        f.kind === "village"
          ? this.reachVillage(f, player)
          : this.discover(f, player),
      sails: (player) => this.byPlayer.get(player)?.known.has("boats") ?? false,
      lookout: (player) => this.byPlayer.get(player)?.mod("lookout") ?? 0,
      pace: (player) =>
        this.byPlayer.get(player)?.effects.includes("eiffel_tower") ? 2 : 1,
    };
    return new Scouting(world, this.errands, walkers);
  }

  private errandsOf(state?: ErrandsState): Errands {
    return new Errands(
      {
        game: this.game,
        plays: (player) => this.of(player) !== undefined,
        ageOf: (player) => this.of(player)?.age ?? 0,
        scienceOf: (player) => this.of(player)?.science ?? 0,
        learning: (player) => {
          const e = this.of(player);
          const tech = e?.current((t) => this.costOf(player, t)) ?? null;
          return tech === null ? Infinity : this.costOf(player, tech);
        },
        learn: (player, science) => {
          const e = this.of(player);
          if (e !== undefined) this.addScience(player, e, science);
        },
        lesson: (player) =>
          TECH_BASE_COST[this.of(player)?.age ?? 0] *
          SPEED_COST[this.speed] *
          VISIT_SHARE,
        enjoys: (player, wonder) => this.enjoys(player, wonder),
        changed: (player) => this.markChanged(player),
        robbed: (player) => {
          const e = this.of(player);
          if (e !== undefined) e.robbedAt = this.game.ticks();
        },
        tell: (moment) => this.tell(moment),
      },
      state,
    );
  }

  // ---- What the rest of the engine reports ----

  conquered(conqueror: Player, loser: Player): void {
    const e = this.of(conqueror);
    if (e === undefined) return;
    e.deeds.conquests++;
    if (loser.type() === PlayerType.Bot) return;
    e.deeds.nations++;
    this.tell({
      kind: "conquest",
      player: conqueror.smallID(),
      loser: loser.smallID(),
    });
  }

  /** Goods worth this much changed hands between two civilizations. */
  tradedAbroad(a: Player, b: Player, gold: bigint): void {
    for (const player of [a, b]) {
      const e = this.of(player);
      if (e !== undefined) e.abroadNow += Number(gold);
    }
  }

  bombed(player: Player): void {
    const e = this.of(player);
    if (e !== undefined) e.deeds.bombed = true;
  }

  /** A shot landed, and what each it reached lost there. */
  hit(
    player: Player,
    weapon: number,
    tile: TileRef,
    lost: ReadonlyMap<Player, number>,
  ): void {
    for (const [victim, buildings] of lost) {
      if (victim === player) continue;
      const e = this.of(player);
      if (e !== undefined && this.of(victim) !== undefined) e.deeds.hits++;
      this.tell({
        kind: "hit",
        player: player.smallID(),
        victim: victim.smallID(),
        weapon,
        buildings,
        tile,
      });
    }
  }

  burn(fire: Fire): void {
    this.fires.push(fire);
    this.newFires = true;
  }

  wonderStarted(player: Player, id: WonderId, tile: TileRef): void {
    this.tell({
      kind: "wonder_started",
      player: player.smallID(),
      wonder: id,
      tile,
    });
  }

  wonderBuilt(unit: Unit, id: WonderId): void {
    const player = unit.owner();
    const e = this.of(player);
    const by = player.smallID();
    this.built.set(id, { unit, owner: by, by });
    this.tell({
      kind: "wonder_built",
      player: player.smallID(),
      wonder: id,
      tile: unit.tile(),
    });
    if (e === undefined) return;
    this.refresh(player, e);
  }

  /** Someone else finished it first. */
  wonderLost(player: Player, id: WonderId, refund: number): void {
    player.addGold(BigInt(refund));
    this.tell({
      kind: "wonder_lost",
      player: player.smallID(),
      wonder: id,
      refund,
    });
  }

  voyageStage(port: Unit): void {
    const player = port.owner();
    const stage = port.level();
    this.tell({
      kind: "voyage",
      player: player.smallID(),
      stage,
      tile: port.tile(),
    });
    const e = this.of(player);
    if (e === undefined) return;
    e.changed = true;
    if (stage >= VOYAGE.length && e.voyageAt === null) {
      e.voyageAt = this.game.ticks() + VOYAGE_COUNTDOWN_SECONDS * 10;
      this.tell({
        kind: "voyage_countdown",
        player: player.smallID(),
        at: e.voyageAt,
        tile: port.tile(),
      });
    }
  }

  /** The nation this client left behind, by smallID. */
  leftBy(clientID: ClientID): number | undefined {
    return this.left.get(clientID);
  }

  tookOver(player: Player, clientID: ClientID, name: string): void {
    const e = this.of(player);
    if (e !== undefined) e.changed = true;
    this.left.delete(clientID);
    this.tell({ kind: "takeover", player: player.smallID(), name });
  }

  abandoned(player: Player, clientID: ClientID | null, name: string): void {
    if (clientID !== null) this.left.set(clientID, player.smallID());
    this.tell({ kind: "abandoned", player: player.smallID(), name });
  }

  // ---- Every tick ----

  tick(): void {
    const now = this.game.ticks();
    const first = !this.started;
    if (first) this.start();
    if (!this.game.inSpawnPhase()) {
      if (now % 5 === 0) {
        this.scouting.walk(now);
        this.checkFeatures();
        this.checkWonders();
      }
      if (now % 10 === 0) {
        this.countHolders();
        this.fires = this.fires.filter((f) => f.until > now);
      }
      for (const [smallID, e] of this.byPlayer) {
        if ((now + smallID) % 10 !== 0) continue;
        const player = this.game.playerBySmallID(smallID);
        if (player.isPlayer() && player.isAlive()) this.second(player, e);
      }
      if (now % 10 === 0) this.checkVictories(now);
    }
    this.flush(now, first);
  }

  /** The first update carries everything, so clients can draw the map. */
  private start(): void {
    this.started = true;
    for (const f of this.features) this.movedFeatures.add(f.id);
    this.game.addUpdate({
      type: GameUpdateType.Epoch,
      starts: [...this.starts],
    });
  }

  private second(player: Player, e: PlayerEpoch): void {
    const now = this.game.ticks();
    if (e.edict !== null && now >= e.edict.until) {
      e.edict = null;
      e.changed = true;
    }
    if (!e.deeds.attacked && player.incomingAttacks().length > 0) {
      e.deeds.attacked = true;
    }
    e.tradeRate += (e.tradeNow - e.tradeRate) / TRADE_SECONDS;
    e.tradeNow = 0;
    e.abroadRate += (e.abroadNow - e.abroadRate) / TRADE_SECONDS;
    e.abroadNow = 0;
    this.refresh(player, e);
    const pace = this.paceOf(player);
    this.addScience(player, e, e.science * pace);
    this.checkEurekas(player, e);
    this.offerGoldenAge(player, e);
    this.offerTech(player, e);
  }

  /** Gives a player with nothing to learn a while to choose, then chooses. */
  private offerTech(player: Player, e: PlayerEpoch): void {
    if (player.type() !== PlayerType.Human) return;
    const next =
      e.queue.length > 0 ? null : e.next((t) => this.costOf(player, t));
    if (next === null) {
      e.learnBy = null;
      return;
    }
    const now = this.game.ticks();
    e.learnBy ??= now + LEARN_CHOICE_TICKS;
    if (now < e.learnBy) return;
    e.learnBy = null;
    this.research(player, next.id as TechId, "first");
  }

  /** Puts the next golden age on offer, and picks once time is up. */
  private offerGoldenAge(player: Player, e: PlayerEpoch): void {
    if (e.goldenAges < 1 || e.edict !== null) return;
    const now = this.game.ticks();
    e.chooseBy ??= now + GOLDEN_CHOICE_TICKS;
    if (now >= e.chooseBy) this.callEdict(player, edictOf(civDef(e.civ).path));
  }

  /** How well the AI turns science to use, by difficulty. */
  private paceOf(player: Player): number {
    if (player.type() !== PlayerType.Nation) return 1;
    switch (this.game.config().gameConfig().difficulty) {
      case Difficulty.Easy:
        return 0.65;
      case Difficulty.Medium:
        return 0.85;
      case Difficulty.Hard:
        return 1;
      case Difficulty.Impossible:
        return 1.2;
    }
  }

  /** Works out bonuses and income from what the player holds now. */
  private refresh(player: Player, e: PlayerEpoch): void {
    const mods = e.fixedMods();
    addMods(mods, e.edictMods());

    e.resources.clear();
    for (const f of this.features) {
      if (f.owner !== player.smallID() || f.gone) continue;
      if (f.kind === "landmark") {
        addMods(mods, landmarkDef(f.what as LandmarkId).mods);
      } else if (f.kind === "resource") {
        const id = f.what as ResourceId;
        const def = resourceDef(id);
        if (
          def.revealedBy !== undefined &&
          !e.known.has(def.revealedBy as TechId)
        ) {
          continue;
        }
        const n = e.resources.get(id) ?? 0;
        e.resources.set(id, n + 1);
        addMods(mods, def.mods, resourceStack(n));
      }
    }

    e.wonders = [];
    e.raised = [];
    for (const [id, w] of this.built) {
      if (w.owner !== player.smallID()) continue;
      e.wonders.push(id);
      if (w.by === w.owner) e.raised.push(id);
    }
    e.effects = this.errands.effects(player.smallID(), e.wonders);
    for (const id of e.effects) addMods(mods, wonderDef(id).mods);

    e.taught = this.taught(player, e);
    let science =
      BASE_SCIENCE + (mods.scienceFlat ?? 0) + e.taught.allies + e.taught.trade;
    let gold = mods.goldFlat ?? 0;
    const previous = e.mods;
    e.mods = mods;
    for (const unit of player.units(DISTRICTS)) {
      if (unit.isUnderConstruction()) continue;
      const y = districtYield(
        unit.type(),
        unit.level(),
        this.adjacencyOf(player, e, unit),
      );
      science += y.science;
      gold += y.gold;
    }
    const before = Math.round(e.science);
    e.science = science * (1 + (mods.science ?? 0));
    if (Math.round(e.science) !== before) e.changed = true;
    e.goldFlat = Math.round(gold * (1 + (mods.gold ?? 0)));
    mods.goldFlat = e.goldFlat;

    const port = player.units(UnitType.Spaceport)[0];
    const voyage =
      port === undefined || (port.isUnderConstruction() && port.level() === 1)
        ? 0
        : port.level();
    if (voyage !== e.voyage || !sameMods(previous, mods)) {
      e.changed = true;
    }
    e.voyage = voyage;
  }

  /** What others teach those who can print it. */
  private taught(player: Player, e: PlayerEpoch): PlayerEpoch["taught"] {
    if (!e.known.has("printing_press")) return { allies: 0, trade: 0 };
    const found = player
      .allies()
      .filter((ally) => ally.isAlive() && this.of(ally) !== undefined)
      .map((ally) => this.foundBy(ally));
    return {
      allies: alliesTeach(found, e.effects),
      trade: tradeTeaches(e.abroadRate),
    };
  }

  /** The science a civilization finds by itself, before bonuses. */
  private foundBy(player: Player): number {
    let science = BASE_SCIENCE;
    for (const city of player.units(UnitType.City)) {
      if (city.isUnderConstruction()) continue;
      science += districtYield(UnitType.City, city.level(), 0).science;
    }
    return science;
  }

  private adjacencyOf(player: Player, e: PlayerEpoch, unit: Unit): number {
    if (unit.type() === UnitType.City) return 0;
    const now = this.game.ticks();
    const at = this.adjacencyAt.get(unit.id());
    const known = e.adjacency.get(unit.id());
    if (at !== undefined && known !== undefined && now - at < ADJACENCY_TICKS) {
      return known;
    }
    const { total } = adjacency(
      this.game,
      this.features,
      player,
      unit.type(),
      unit.tile(),
    );
    this.adjacencyAt.set(unit.id(), now);
    e.adjacency.set(unit.id(), total);
    return total;
  }

  // ---- Research ----

  private addScience(player: Player, e: PlayerEpoch, amount: number): void {
    let left = amount;
    const costOf = (t: TechDef) => this.costOf(player, t);
    // Bounded: each pass finishes a tech or spends what is left.
    for (let i = 0; i < 8 && left > 0; i++) {
      const tech = e.current(costOf);
      if (tech === null) {
        e.banked = Math.min(e.science * BANK_SECONDS, e.banked + left);
        return;
      }
      const id = tech.id as TechId;
      const cost = costOf(tech);
      const have = (e.progress.get(id) ?? 0) + left;
      if (have < cost) {
        e.progress.set(id, have);
        return;
      }
      left = have - cost;
      this.learn(player, e, tech);
    }
  }

  private learn(player: Player, e: PlayerEpoch, tech: TechDef): void {
    const id = tech.id as TechId;
    if (e.known.has(id)) return;
    e.known.add(id);
    e.changed = true;
    e.progress.delete(id);
    e.queue = e.queue.filter((q) => q !== id);
    e.forgetFixedMods();
    this.tell({ kind: "tech", player: player.smallID(), tech: id });
    this.maybeAdvance(player, e);
  }

  private maybeAdvance(player: Player, e: PlayerEpoch): void {
    if (e.age >= LAST_AGE || e.techsOfAge(e.age) < TECHS_TO_ADVANCE) return;
    const first = this.leaderAge() <= e.age;
    e.age++;
    e.goldenAges++;
    e.changed = true;
    this.tell({ kind: "age", player: player.smallID(), age: e.age, first });
  }

  private checkEurekas(player: Player, e: PlayerEpoch): void {
    for (const tech of ALL_TECHS) {
      if (tech.age > e.age + 1) break;
      const id = tech.id as TechId;
      if (e.known.has(id) || e.eurekas.has(id)) continue;
      const [done, of] = eurekaProgress(tech.eureka.rule, player, e, this.game);
      if (done >= of) this.eureka(player, e, tech);
    }
  }

  private eureka(player: Player, e: PlayerEpoch, tech: TechDef): void {
    const id = tech.id as TechId;
    e.eurekas.add(id);
    this.tell({ kind: "eureka", player: player.smallID(), tech: id });
    this.pay(player, e, tech, eurekaShare(player));
  }

  /** Pays a share of a tech at once. */
  private pay(
    player: Player,
    e: PlayerEpoch,
    tech: TechDef,
    share: number,
  ): void {
    const id = tech.id as TechId;
    if (e.known.has(id)) return;
    const cost = this.costOf(player, tech);
    const have = (e.progress.get(id) ?? 0) + cost * share;
    e.progress.set(id, have);
    if (have >= cost && e.canResearch(tech)) this.learn(player, e, tech);
  }

  private countHolders(): void {
    this.holders.clear();
    for (const [smallID, e] of this.byPlayer) {
      const player = this.game.playerBySmallID(smallID);
      if (!player.isPlayer() || !player.isAlive()) continue;
      for (const id of e.known) {
        this.holders.set(id, (this.holders.get(id) ?? 0) + 1);
      }
    }
  }

  // ---- The map ----

  private checkFeatures(): void {
    for (const f of this.features) {
      if (f.gone) continue;
      const owner = this.game.ownerID(f.tile);
      if (owner !== f.owner) {
        f.owner = owner;
        this.movedFeatures.add(f.id);
      }
      if (f.kind === "village" && owner !== 0) this.reachVillage(f, owner);
      else if (f.kind === "landmark") this.findLandmark(f);
    }
  }

  private reachVillage(f: Feature, owner: number): void {
    const e = this.byPlayer.get(owner);
    if (e === undefined) return;
    const player = this.game.playerBySmallID(owner) as Player;
    f.gone = true;
    this.movedFeatures.add(f.id);
    e.deeds.villages++;
    const scale = 1 + 0.9 * e.age;
    const reward = this.drawReward(e);
    let amount = 0;
    let tech: TechId | undefined;
    switch (reward) {
      case "gold":
        amount = Math.round(this.random.nextInt(35, 60) * scale) * 1000;
        player.addGold(BigInt(amount), f.tile);
        break;
      case "troops": {
        const max = this.game.config().maxTroops(player);
        amount = Math.floor(max * 0.06 * Math.min(2, scale));
        player.addTroops(amount);
        break;
      }
      case "science": {
        const current = e.current((t) => this.costOf(player, t));
        amount = Math.round(
          current === null ? 20 : this.costOf(player, current) * 0.2,
        );
        this.addScience(player, e, amount);
        break;
      }
      case "eureka": {
        const def = ALL_TECHS.find(
          (t) =>
            t.age <= e.age &&
            !e.known.has(t.id as TechId) &&
            !e.eurekas.has(t.id as TechId),
        );
        if (def !== undefined) {
          tech = def.id as TechId;
          this.eureka(player, e, def);
        }
        break;
      }
      case "map":
        // Only the client keeps the unexplored parts of the map.
        break;
    }
    this.tell({
      kind: "village",
      player: owner,
      tile: f.tile,
      reward,
      amount,
      ...(tech === undefined ? {} : { tech }),
    });
  }

  private drawReward(e: PlayerEpoch): VillageReward {
    const roll = this.random.nextInt(0, 100);
    if (roll < 36) return "gold";
    if (roll < 58) return "troops";
    if (roll < 82) return "science";
    if (roll < 93) {
      const left = ALL_TECHS.some(
        (t) =>
          t.age <= e.age &&
          !e.known.has(t.id as TechId) &&
          !e.eurekas.has(t.id as TechId),
      );
      return left ? "eureka" : "gold";
    }
    return "map";
  }

  private findLandmark(f: Feature): void {
    const map = this.game.map();
    const cx = map.x(f.tile);
    const cy = map.y(f.tile);
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const x = cx + (dx * LANDMARK_SIGHT) / 2;
        const y = cy + (dy * LANDMARK_SIGHT) / 2;
        if (!map.isValidCoord(x, y)) continue;
        const owner = map.ownerID(map.ref(x, y));
        if (owner !== 0) this.discover(f, owner);
      }
    }
  }

  /** A natural wonder pays each civilization that finds it, once. */
  private discover(f: Feature, owner: number): void {
    let found = this.found.get(f.id);
    if (found === undefined) this.found.set(f.id, (found = new Set()));
    const e = this.byPlayer.get(owner);
    if (e === undefined || found.has(owner)) return;
    const first = found.size === 0;
    found.add(owner);
    e.deeds.landmarks++;
    const player = this.game.playerBySmallID(owner) as Player;
    const current = e.current((t) => this.costOf(player, t));
    if (current !== null) this.pay(player, e, current, first ? 0.2 : 0.1);
    this.tell({
      kind: "landmark",
      player: owner,
      tile: f.tile,
      landmark: f.what as LandmarkId,
      name: f.name,
    });
  }

  private checkWonders(): void {
    for (const [id, w] of this.built) {
      if (!w.unit.isActive()) {
        this.built.delete(id);
        this.errands.lost(id);
        this.markChanged(w.owner);
        this.tell({
          kind: "wonder_fallen",
          player: w.owner,
          wonder: id,
          tile: w.unit.tile(),
        });
        continue;
      }
      const owner = w.unit.owner().smallID();
      if (owner === w.owner) continue;
      this.markChanged(w.owner);
      this.markChanged(owner);
      this.tell({
        kind: "wonder_taken",
        player: owner,
        from: w.owner,
        wonder: id,
        tile: w.unit.tile(),
      });
      w.owner = owner;
      this.errands.captured(id, owner);
    }
  }

  private markChanged(smallID: number): void {
    const e = this.byPlayer.get(smallID);
    if (e !== undefined) e.changed = true;
  }

  // ---- Winning ----

  private checkVictories(now: Tick): void {
    const over = this.game.getWinner() !== null;
    if (over && !this.announced) {
      this.announced = true;
      const winner = this.game.getWinner();
      if (winner !== null && typeof winner !== "string") {
        this.pendingVictory ??= { player: winner.smallID(), how: "conquest" };
      }
    }
    for (const [smallID, e] of this.byPlayer) {
      const player = this.game.playerBySmallID(smallID);
      if (!player.isPlayer()) continue;
      this.checkVoyage(player, e, now, over);
      this.checkHeritage(player, e, now, over);
    }
  }

  private checkVoyage(
    player: Player,
    e: PlayerEpoch,
    now: Tick,
    over: boolean,
  ): void {
    const ports = player
      .units(UnitType.Spaceport)
      .filter((u) => u.isActive() && u.level() >= VOYAGE.length);
    if (e.voyageAt === null) {
      // A captured spaceport has to build its last stage again.
      for (const port of ports) port.decreaseLevel();
      return;
    }
    const safe = ports.length > 0;
    if (!safe) {
      e.voyageAt = null;
      e.changed = true;
      this.tell({ kind: "voyage_failed", player: player.smallID() });
    } else if (now >= e.voyageAt && !over) {
      this.win(player, "voyage");
    }
  }

  private checkHeritage(
    player: Player,
    e: PlayerEpoch,
    now: Tick,
    over: boolean,
  ): void {
    const enough = player.isAlive() && e.raised.length >= HERITAGE_WONDERS;
    if (enough && e.heritageAt === null) {
      e.heritageAt = now + HERITAGE_SECONDS * 10;
      this.tell({
        kind: "heritage_countdown",
        player: player.smallID(),
        at: e.heritageAt,
      });
    } else if (!enough && e.heritageAt !== null) {
      e.heritageAt = null;
      this.tell({ kind: "heritage_failed", player: player.smallID() });
    } else if (enough && !over && now >= e.heritageAt!) {
      this.win(player, "heritage");
    }
  }

  private win(player: Player, how: VictoryKind): void {
    this.pendingVictory = { player: player.smallID(), how };
    this.announced = true;
    this.game.setWinner(player, this.game.stats().stats());
  }

  // ---- Telling the client ----

  private tell(moment: Moment): void {
    this.moments.push({ ...moment, tick: this.game.ticks() });
  }

  private flush(now: Tick, first = false): void {
    const update: EpochUpdate = {};
    if (this.movedFeatures.size > 0) {
      update.features = [];
      for (const id of this.movedFeatures) {
        update.features.push({ ...this.features[id] });
      }
      this.movedFeatures.clear();
    }
    if (this.moments.length > 0) {
      update.moments = this.moments;
      this.moments = [];
    }
    const scouts = this.scouting.news();
    if (scouts.length > 0) update.scouts = scouts;
    const { guarded, off, loans } = this.errands.news();
    if (guarded.length > 0) update.guarded = guarded;
    if (off.length > 0) update.off = off;
    if (loans !== undefined) update.loans = loans;
    if (this.newFires) {
      this.newFires = false;
      update.fires = this.fires.map((f) => ({ ...f }));
    }
    if (this.pendingVictory !== null) {
      update.victory = this.pendingVictory;
      this.pendingVictory = null;
    }
    if (now % 5 === 0 || update.moments !== undefined || first) {
      const players: EpochPublic[] = [];
      for (const [smallID, e] of this.byPlayer) {
        if (!e.changed) continue;
        e.changed = false;
        players.push(this.publicView(smallID, e));
      }
      if (players.length > 0) update.players = players;
      const own: EpochPrivate[] = [];
      for (const [smallID, e] of this.byPlayer) {
        const player = this.game.playerBySmallID(smallID);
        if (!player.isPlayer() || player.type() !== PlayerType.Human) continue;
        own.push(this.privateView(player, e));
      }
      if (own.length > 0) update.own = own;
    }
    for (const _ in update) {
      this.game.addUpdate({ type: GameUpdateType.Epoch, ...update });
      break;
    }
  }

  /** Resends everything, for a client whose view starts now. */
  resync(): void {
    for (const f of this.features) this.movedFeatures.add(f.id);
    for (const e of this.byPlayer.values()) e.changed = true;
    this.scouting.resync();
    this.errands.resync();
    this.newFires = this.fires.length > 0;
  }

  private publicView(player: number, e: PlayerEpoch): EpochPublic {
    return {
      player,
      civ: e.civ,
      age: e.age,
      techs: e.known.size,
      turns: [...e.known].filter((t) => TURN_TECHS.has(t)),
      wonders: [...e.wonders],
      effects: [...e.effects],
      mods: { ...e.mods },
      edict: e.edict === null ? null : { ...e.edict },
      science: Math.round(e.science),
      voyage: e.voyage,
    };
  }

  /** The countries and wonders a visit pays for, this age. */
  private visitsOf(player: Player, e: PlayerEpoch): EpochPrivate["visits"] {
    const others = [...this.byPlayer.keys()].filter((id) => {
      const p = this.game.playerBySmallID(id);
      return p !== player && p.isPlayer() && p.isAlive();
    });
    const wonders = [...this.built]
      .filter(
        ([id, w]) => w.owner !== player.smallID() && !e.effects.includes(id),
      )
      .map(([id]) => id);
    return {
      countries: this.errands.unseen(player, others),
      wonders: this.errands.unseen(player, wonders),
    };
  }

  private privateView(player: Player, e: PlayerEpoch): EpochPrivate {
    const costs: EpochPrivate["costs"] = {};
    const eurekas: EpochPrivate["eurekaProgress"] = {};
    for (const tech of ALL_TECHS) {
      const id = tech.id as TechId;
      if (e.known.has(id)) continue;
      costs[id] = this.costOf(player, tech);
      if (tech.age <= e.age + 1 && !e.eurekas.has(id)) {
        eurekas[id] = eurekaProgress(tech.eureka.rule, player, e, this.game);
      }
    }
    const current = e.current((t) => this.costOf(player, t));
    const queue =
      current === null || e.queue[0] === current.id
        ? [...e.queue]
        : [current.id as TechId, ...e.queue.filter((id) => id !== current.id)];
    const next =
      e.learnBy === null || e.queue.length > 0
        ? null
        : e.next((t) => this.costOf(player, t));
    const perTick = Number(this.game.config().goldAdditionRate(player));
    return {
      player: player.smallID(),
      known: [...e.known],
      eurekas: [...e.eurekas],
      queue,
      progress: Object.fromEntries(e.progress),
      costs,
      eurekaProgress: eurekas,
      science: e.science,
      taught: { ...e.taught },
      goldRate: perTick * 10 + Math.round(e.tradeRate),
      tradeRate: Math.round(e.tradeRate),
      chooseBy: e.chooseBy,
      learnNext:
        next === null ? null : { tech: next.id as TechId, at: e.learnBy! },
      scoutPrice: this.priceOfScout(player),
      visits: this.visitsOf(player, e),
      resources: Object.fromEntries(e.resources),
      raised: [...e.raised],
      heritageAt: e.heritageAt,
      adjacency: Object.fromEntries(e.adjacency),
    };
  }

  // ---- Snapshots ----

  save(w: SnapshotWriter): EpochState {
    return {
      started: this.started,
      announced: this.announced,
      speed: this.speed,
      random: w.random(this.random),
      starts: [...this.starts],
      features: this.features.map((f) => ({ ...f })),
      moved: [...this.movedFeatures],
      found: [...this.found].map(([id, who]) => [id, [...who]]),
      built: [...this.built].map(([id, b]) => [
        id,
        w.unit(b.unit),
        b.owner,
        b.by,
      ]),
      holders: [...this.holders],
      adjacencyAt: [...this.adjacencyAt],
      left: [...this.left],
      scouts: this.scouting.save(),
      errands: this.errands.save(),
      fires: this.fires.map((f) => ({ ...f })),
      players: [...this.byPlayer].map(([id, e]) => e.save(id)),
    };
  }

  static load(s: EpochState, r: SnapshotReader): EpochSystem {
    const system = new EpochSystem(
      r.game,
      new Map(),
      [],
      s.starts,
      r.random(s.random),
      s.speed,
      s.players,
    );
    system.started = s.started;
    system.announced = s.announced;
    system.features = s.features;
    system.movedFeatures = new Set(s.moved);
    system.found = new Map(s.found.map(([id, who]) => [id, new Set(who)]));
    system.built = new Map(
      s.built.map(([id, unit, owner, by]) => [
        id,
        { unit: r.unit(unit), owner, by },
      ]),
    );
    system.holders = new Map(s.holders);
    system.adjacencyAt = new Map(s.adjacencyAt);
    system.left = new Map(s.left);
    system.errands = system.errandsOf(s.errands);
    system.fires = s.fires;
    system.scouting = system.scouts(s.scouts);
    return system;
  }

  /** The gold a wonder would cost this player now. */
  wonderCost(player: Player, id: WonderId): number {
    return wonderPrice(player, id, this.of(player)?.raised.length ?? 0);
  }

  buildingAge(type: UnitType): number {
    return buildingDef(type)?.from ?? 0;
  }

  ageName(player: Player): string {
    return AGES[this.of(player)?.age ?? 0].name;
  }
}

function sameMods(a: Mods, b: Mods): boolean {
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]) as Set<ModKey>;
  for (const k of keys) if ((a[k] ?? 0) !== (b[k] ?? 0)) return false;
  return true;
}
