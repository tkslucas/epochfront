import { type CivId, civDef } from "@openfront/engine-api/epoch/Civs";
import type { EdictId } from "@openfront/engine-api/epoch/GoldenAges";
import type { ModKey, Mods } from "@openfront/engine-api/epoch/Mods";
import type { PathId } from "@openfront/engine-api/epoch/Paths";
import { turnedBy } from "@openfront/engine-api/epoch/Structures";
import {
  TECHS,
  type TechDef,
  type TechId,
} from "@openfront/engine-api/epoch/Techs";
import { wonderDef } from "@openfront/engine-api/epoch/Wonders";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import {
  Difficulty,
  PlayerType,
  Relation,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import { wonderGround } from "@openfront/engine-lib/epoch/Rules";
import { SPY_TARGETS, SPY_TECH } from "@openfront/engine-lib/epoch/Spies";
import type { PseudoRandom } from "@openfront/engine-lib/PseudoRandom";
import { simpleHash } from "@openfront/engine-lib/Util";
import { ConstructionExecution } from "../execution/ConstructionExecution";
import { randTerritoryTileArray } from "../execution/nation/NationUtils";
import { UpgradeStructureExecution } from "../execution/UpgradeStructureExecution";
import { nearestTileDistCapped } from "../execution/Util";
import type { Game, Player } from "../game/Game";
import { WonderExecution } from "./EpochExecutions";
import type { EpochSystem } from "./EpochSystem";
import type { PlayerEpoch } from "./PlayerEpoch";

/** What a nation leans toward, 0.6 to 1.4 each and more on its own path. */
export interface Temper extends Record<PathId, number> {
  /** Holding on to what it has. */
  land: number;
  /** Building wonders. */
  pride: number;
}

export function temperOf(player: Player, civ?: CivId): Temper {
  const lean = (salt: string): number =>
    0.6 + ((simpleHash(player.id() + salt) % 1000) / 1000) * 0.8;
  const temper: Temper = {
    attack: lean("war"),
    gold: lean("trade"),
    science: lean("wisdom"),
    land: lean("land"),
    pride: lean("legacy"),
  };
  if (civ !== undefined) temper[civDef(civ).path] += 0.5;
  return temper;
}

const LEANS: Partial<Record<ModKey, keyof Temper>> = {
  attack: "attack",
  attackSpeed: "attack",
  strikeCost: "attack",
  naval: "attack",
  defense: "land",
  expand: "land",
  troopCap: "land",
  troopGrowth: "land",
  cityTroops: "land",
  postRange: "land",
  gold: "gold",
  trade: "gold",
  train: "gold",
  buildCost: "gold",
  buildSpeed: "gold",
  science: "science",
  eureka: "science",
  adjacency: "gold",
  golden: "pride",
  wonderCost: "pride",
  wonderSpeed: "pride",
};

function worth(mods: Mods | undefined, temper: Temper): number {
  let total = 0;
  for (const key in mods) {
    const lean = LEANS[key as ModKey];
    if (lean === undefined) continue;
    total += mods[key as ModKey]! * 10 * temper[lean];
  }
  return total;
}

/** What each unlock is worth to a nation, before its temper. */
function unlockWorth(type: UnitType, temper: Temper, coastal: boolean): number {
  switch (type) {
    case UnitType.City:
      return 8;
    case UnitType.DefensePost:
      return 1.6 * temper.land;
    case UnitType.TransportShip:
      return coastal ? 1.8 : 0.2;
    case UnitType.Port:
      return coastal ? 3 * temper.gold : 0;
    case UnitType.Factory:
      return 2.4 * temper.gold;
    case UnitType.Warship:
      return coastal ? 1 : 0;
    case UnitType.SAMLauncher:
      return 1.4 * temper.land;
    default:
      return 1.6 * temper.attack;
  }
}

/** A nation's hand on its research, golden ages, wonders and air force. */
export class NationEpoch {
  private known: Temper | null = null;

  constructor(
    private readonly random: PseudoRandom,
    private readonly game: Game,
    private readonly player: Player,
  ) {}

  // Lazy: a restored player is still an empty shell when this is built.
  private get temper(): Temper {
    return (this.known ??= temperOf(
      this.player,
      this.game.epoch()?.of(this.player)?.civ,
    ));
  }

  /** True when its gold is spoken for, so nothing else should be bought. */
  think(): boolean {
    const epoch = this.game.epoch();
    const e = epoch?.of(this.player);
    if (epoch === null || e === undefined) return false;
    if (e.queue.length === 0) this.pickTech(e);
    if (e.goldenAges > 0 && e.edict === null) {
      epoch.callEdict(this.player, this.pickEdict());
    }
    if (e.scoutsSent === 0) this.scout(epoch);
    else if (e.known.has(SPY_TECH)) this.spy(epoch);
    if (this.threatened()) {
      this.maybeStrike();
      return false;
    }
    if (this.sail()) return true;
    if (this.maybeWonder(e)) return true;
    this.maybeStrike();
    return false;
  }

  private pickTech(e: PlayerEpoch): void {
    const epoch = this.game.epoch()!;
    const coastal = this.coastal();
    let best: TechDef | null = null;
    let bestScore = -1;
    for (const tech of TECHS as readonly TechDef[]) {
      if (!e.canResearch(tech)) continue;
      const id = tech.id as TechId;
      const left = epoch.costOf(this.player, tech) - (e.progress.get(id) ?? 0);
      let value = 0.8 + worth(tech.mods, this.temper);
      for (const u of tech.unlocks ?? []) {
        value += unlockWorth(u, this.temper, coastal);
      }
      if (tech.id === "philosophy") value += 3 * this.temper.science;
      const turns = turnedBy(tech.id);
      if (turns !== undefined) {
        value +=
          1.8 * this.temper[turns.group === "district" ? "gold" : "attack"];
      }
      const score =
        (value / Math.max(1, left)) * (this.random.nextInt(80, 121) / 100);
      if (score > bestScore) {
        best = tech;
        bestScore = score;
      }
    }
    if (best !== null) {
      epoch.research(this.player, best.id as TechId, "first");
    }
  }

  /** One scout early on, off to the nearest village. */
  private scout(epoch: EpochSystem): void {
    const home = this.player.spawnTile();
    if (home === undefined || !this.random.chance(6)) return;
    const price = BigInt(epoch.priceOfScout(this.player));
    if (this.player.gold() < price * 2n) return;
    let best: TileRef | null = null;
    let least = Infinity;
    for (const f of epoch.allFeatures()) {
      if (f.kind !== "village" || f.gone) continue;
      const d = this.game.euclideanDistSquared(home, f.tile);
      if (d >= least) continue;
      least = d;
      best = f.tile;
    }
    if (best !== null) epoch.sendScout(this.player, best);
  }

  /** Now and then, a spy to a neighbor's building no fort looks after. */
  private spy(epoch: EpochSystem): void {
    const { difficulty } = this.game.config().gameConfig();
    if (difficulty === Difficulty.Easy || !this.random.chance(15)) return;
    if (epoch.scoutsOf(this.player) > 0) return;
    const price = BigInt(epoch.priceOfScout(this.player));
    if (this.player.gold() < price * 3n) return;
    const { spying } = epoch;
    const fighting = this.player.outgoingAttacks().map((a) => a.target());
    const rivals = this.player
      .nearby()
      .filter((p): p is Player => p.isPlayer() && !this.player.isFriendly(p));
    const targets = rivals.flatMap((p) =>
      SPY_TARGETS.flatMap((type) => [...p.units(type)]).filter((unit) => {
        const fort = unit.type() === UnitType.DefensePost;
        // A fort is only worth it with an army at the border.
        if (fort && !fighting.includes(p)) return false;
        const but = fort ? unit.id() : undefined;
        return (
          spying.open(this.player, unit) &&
          spying.watched(this.player, unit.tile(), but) === null
        );
      }),
    );
    if (targets.length === 0) return;
    epoch.sendScout(this.player, this.random.randElement(targets).tile());
  }

  private pickEdict(): EdictId {
    const fighting = this.player
      .outgoingAttacks()
      .some((a) => a.target().isPlayer());
    if (fighting) return "conquest";
    const cap = this.game.config().maxTroops(this.player);
    if (this.player.troops() < cap * 0.35) return "conquest";
    return this.temper.science >= this.temper.gold ? "invention" : "fortune";
  }

  private threatened(): boolean {
    let incoming = 0;
    for (const a of this.player.incomingAttacks()) {
      if (a.attacker().type() !== PlayerType.Bot) incoming += a.troops();
    }
    return incoming > this.player.troops() * 0.3;
  }

  private maybeWonder(e: PlayerEpoch): boolean {
    const { difficulty } = this.game.config().gameConfig();
    if (difficulty === Difficulty.Easy && e.wonders.length > 0) return false;
    if (this.player.unitsOwned(UnitType.City) < 1) return false;
    const epoch = this.game.epoch()!;
    const open = epoch.openWonders(this.player).filter((id) => {
      const def = wonderDef(id);
      const pull =
        (worth(def.mods, this.temper) + (def.effect === undefined ? 0 : 1)) *
        this.temper.pride;
      // Each nation has its eye on some of them, not all.
      return pull * 100 > simpleHash(this.player.id() + id) % 420;
    });
    for (const id of open) {
      const price = epoch.wonderCost(this.player, id);
      const gold = Number(this.player.gold());
      const income =
        Number(this.game.config().goldAdditionRate(this.player)) +
        (epoch.of(this.player)?.tradeRate ?? 0) / 10;
      if (gold < price) {
        // Within half a minute's income: hold the gold for it.
        if (gold + income * 300 >= price) return true;
        continue;
      }
      const def = wonderDef(id);
      const tile = this.quietSpot((t) => wonderGround(this.game, def, t));
      if (tile === null) continue;
      this.game.addExecution(new WonderExecution(this.player, id, tile));
      return true;
    }
    return false;
  }

  /** Builds the spaceport, then each stage as soon as it can be paid for. */
  private sail(): boolean {
    const epoch = this.game.epoch()!;
    if (!epoch.allows(this.player, UnitType.Spaceport)) return false;
    const { difficulty } = this.game.config().gameConfig();
    if (difficulty === Difficulty.Easy) return false;
    const gold = this.player.gold();
    const cost = this.game
      .unitInfo(UnitType.Spaceport)
      .cost(this.game, this.player);
    const port = this.player.units(UnitType.Spaceport)[0];
    if (port !== undefined && port.isUnderConstruction()) return false;
    if (gold < cost) return gold * 2n > cost;
    if (port !== undefined) {
      this.game.addExecution(
        new UpgradeStructureExecution(this.player, port.id()),
      );
      return true;
    }
    const tile = this.quietSpot(() => true, UnitType.Spaceport);
    if (tile === null) return false;
    this.game.addExecution(
      new ConstructionExecution(this.player, UnitType.Spaceport, tile),
    );
    return true;
  }

  /** The best-protected of a sample of the nation's own tiles. */
  private quietSpot(
    fits: (tile: TileRef) => boolean,
    type = UnitType.Wonder,
  ): TileRef | null {
    const border = this.player.borderTiles();
    let best: TileRef | null = null;
    let bestDepth = -1;
    for (const t of randTerritoryTileArray(
      this.random,
      this.game,
      this.player,
      24,
    )) {
      if (!fits(t)) continue;
      const spot = this.player.canBuild(type, t, null, true);
      if (spot === false || !fits(spot)) continue;
      const depth = nearestTileDistCapped(this.game, border, spot, 60);
      if (depth > bestDepth) {
        best = spot;
        bestDepth = depth;
      }
    }
    return best;
  }

  /** Until atom bombs, which NationNukeBehavior sends. */
  private maybeStrike(): void {
    if (!this.game.epoch()!.allows(this.player, UnitType.Bomber)) return;
    const { difficulty } = this.game.config().gameConfig();
    if (difficulty === Difficulty.Easy) return;
    const cost = this.game
      .unitInfo(UnitType.Bomber)
      .cost(this.game, this.player);
    if (this.player.gold() < cost * 3n) return;
    if (this.player.unitCount(UnitType.MissileSilo) === 0) return;
    const foe = this.foe();
    if (foe === null) return;
    const targets = foe.units([
      UnitType.DefensePost,
      UnitType.SAMLauncher,
      UnitType.City,
      UnitType.MissileSilo,
    ]);
    if (targets.length === 0) return;
    const target = this.random.randElement(targets).tile();
    if (this.player.canBuild(UnitType.Bomber, target) === false) return;
    this.game.addExecution(
      new ConstructionExecution(
        this.player,
        UnitType.Bomber,
        target,
        undefined,
        1,
        false,
      ),
    );
  }

  private foe(): Player | null {
    for (const a of this.player.outgoingAttacks()) {
      const t = a.target();
      if (t.isPlayer() && t.type() !== PlayerType.Bot) return t;
    }
    for (const a of this.player.incomingAttacks()) {
      if (a.attacker().type() !== PlayerType.Bot) return a.attacker();
    }
    for (const p of this.player.nearby()) {
      if (
        p.isPlayer() &&
        p.type() !== PlayerType.Bot &&
        this.player.relation(p) === Relation.Hostile &&
        !this.player.isFriendly(p)
      ) {
        return p;
      }
    }
    return null;
  }

  private coastal(): boolean {
    for (const t of this.player.borderTiles()) {
      if (this.game.isOceanShore(t)) return true;
    }
    return false;
  }
}

/** Levels of each building a nation wants per city level. */
const PER_CITY: readonly [UnitType, number, keyof Temper][] = [
  [UnitType.Port, 0.75, "gold"],
  [UnitType.Factory, 0.9, "gold"],
  [UnitType.SAMLauncher, 0.2, "land"],
  [UnitType.MissileSilo, 0.18, "attack"],
];

/** What a nation would build next, by how far it is behind its wishes. */
export function nextBuilding(
  game: Game,
  player: Player,
  coastal: boolean,
): UnitType {
  const epoch = game.epoch()!;
  const temper = temperOf(player, epoch.of(player)?.civ);
  const cities = player.unitsOwned(UnitType.City);
  let best: UnitType = UnitType.City;
  // Under this, another city is the better buy.
  let bestLack = cities === 0 ? Infinity : 0.35;
  for (const [type, perCity, lean] of PER_CITY) {
    if (type === UnitType.Port && !coastal) continue;
    if (game.config().isUnitDisabled(type) || !epoch.allows(player, type)) {
      continue;
    }
    const lack = cities * perCity * temper[lean] - player.unitsOwned(type);
    if (lack > bestLack) {
      best = type;
      bestLack = lack;
    }
  }
  return best;
}
