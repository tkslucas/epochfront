import { type CivId, civDef } from "@openfront/engine-api/epoch/Civs";
import type { DoctrineDef } from "@openfront/engine-api/epoch/Doctrines";
import {
  canAdopt,
  DOCTRINES,
  type DoctrineId,
  type EdictId,
} from "@openfront/engine-api/epoch/Doctrines";
import type { ModKey, Mods } from "@openfront/engine-api/epoch/Mods";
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
import type { PseudoRandom } from "@openfront/engine-lib/PseudoRandom";
import { simpleHash } from "@openfront/engine-lib/Util";
import { ConstructionExecution } from "../execution/ConstructionExecution";
import { randTerritoryTileArray } from "../execution/nation/NationUtils";
import { UpgradeStructureExecution } from "../execution/UpgradeStructureExecution";
import { nearestTileDistCapped } from "../execution/Util";
import type { Game, Player } from "../game/Game";
import { WonderExecution } from "./EpochExecutions";
import type { PlayerEpoch } from "./PlayerEpoch";

/** What a nation leans toward, 0.6 to 1.4 each. Fixed by its id. */
export interface Temper {
  war: number;
  land: number;
  trade: number;
  wisdom: number;
  legacy: number;
}

export function temperOf(player: Player, civ?: CivId): Temper {
  const lean = (salt: string): number =>
    0.6 + ((simpleHash(player.id() + salt) % 1000) / 1000) * 0.8;
  const temper = {
    war: lean("war"),
    land: lean("land"),
    trade: lean("trade"),
    wisdom: lean("wisdom"),
    legacy: lean("legacy"),
  };
  // A people plays to its strengths.
  if (civ !== undefined) {
    for (const key in civDef(civ).mods) {
      const strength = LEANS[key as ModKey];
      if (strength !== undefined) temper[strength] += 0.3;
    }
  }
  return temper;
}

const LEANS: Partial<Record<ModKey, keyof Temper>> = {
  attack: "war",
  attackSpeed: "war",
  siege: "war",
  strikeCost: "war",
  naval: "war",
  defense: "land",
  expand: "land",
  troopCap: "land",
  troopGrowth: "land",
  cityTroops: "land",
  postRange: "land",
  gold: "trade",
  trade: "trade",
  train: "trade",
  buildCost: "trade",
  buildSpeed: "trade",
  science: "wisdom",
  eureka: "wisdom",
  adjacency: "wisdom",
  culture: "legacy",
  cultureFlat: "legacy",
  golden: "legacy",
  wonderCost: "legacy",
  wonderSpeed: "legacy",
};

function worth(mods: Mods | undefined, temper: Temper): number {
  let total = 0;
  for (const key in mods) {
    const lean = LEANS[key as ModKey];
    if (lean === undefined) continue;
    const size = key === "cultureFlat" ? 0.12 : mods[key as ModKey]!;
    total += size * 10 * temper[lean];
  }
  return total;
}

/** What each unlock is worth to a nation, before its temper. */
function unlockWorth(type: UnitType, temper: Temper, coastal: boolean): number {
  switch (type) {
    case UnitType.Campus:
      return 3 * temper.wisdom;
    case UnitType.Market:
      return 2.4 * temper.trade;
    case UnitType.Monument:
      return 2 * temper.legacy;
    case UnitType.DefensePost:
      return 1.6 * temper.land;
    case UnitType.TransportShip:
      return coastal ? 1.8 : 0.2;
    case UnitType.Port:
      return coastal ? 3 * temper.trade : 0;
    case UnitType.Factory:
      return 2 * temper.trade;
    case UnitType.Warship:
      return coastal ? 1 : 0;
    case UnitType.SiegeWorkshop:
      return 1.6 * temper.war;
    case UnitType.SAMLauncher:
      return 1.4 * temper.land;
    default:
      return 1.6 * temper.war;
  }
}

/** A nation's hand on its research, culture, wonders and air force. */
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
    if (e.doctrinePoints > 0) this.pickDoctrine(e);
    if (e.goldenAges > 0 && e.edict === null) {
      epoch.callEdict(this.player, this.pickEdict());
    }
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

  private pickDoctrine(e: PlayerEpoch): void {
    const lean: Record<string, number> = {
      honor: this.temper.war,
      homeland: this.temper.land,
      commerce: this.temper.trade,
      wisdom: this.temper.wisdom,
      legacy: this.temper.legacy,
    };
    let best: DoctrineDef | null = null;
    let bestScore = -1;
    for (const d of DOCTRINES as readonly DoctrineDef[]) {
      if (!canAdopt(d.id as DoctrineId, e.doctrines)) continue;
      // Deeper tiers first: finishing a branch beats starting another.
      const score = lean[d.branch] * (1 + 0.25 * d.tier);
      if (score > bestScore) {
        best = d;
        bestScore = score;
      }
    }
    if (best !== null) {
      this.game.epoch()!.adopt(this.player, best.id as DoctrineId);
    }
  }

  private pickEdict(): EdictId {
    const fighting = this.player
      .outgoingAttacks()
      .some((a) => a.target().isPlayer());
    if (fighting) return "conquest";
    const cap = this.game.config().maxTroops(this.player);
    if (this.player.troops() < cap * 0.35) return "plenty";
    const { temper } = this;
    if (temper.wisdom >= temper.trade && temper.wisdom >= temper.legacy) {
      return "invention";
    }
    return temper.trade >= temper.legacy ? "fortune" : "splendor";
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
        this.temper.legacy;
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

  private maybeStrike(): void {
    const { difficulty } = this.game.config().gameConfig();
    if (difficulty === Difficulty.Easy) return;
    const cost = this.game
      .unitInfo(UnitType.Bomber)
      .cost(this.game, this.player);
    if (this.player.gold() < cost * 3n) return;
    if (this.player.unitCount(UnitType.Airfield) === 0) return;
    const foe = this.foe();
    if (foe === null) return;
    const targets = foe.units([
      UnitType.DefensePost,
      UnitType.SAMLauncher,
      UnitType.City,
      UnitType.Airfield,
      UnitType.SiegeWorkshop,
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
  [UnitType.Campus, 0.8, "wisdom"],
  [UnitType.Market, 0.6, "trade"],
  [UnitType.Monument, 0.55, "legacy"],
  [UnitType.Port, 0.6, "trade"],
  [UnitType.Factory, 0.35, "trade"],
  [UnitType.SiegeWorkshop, 0.22, "war"],
  [UnitType.Airfield, 0.16, "war"],
  [UnitType.SAMLauncher, 0.2, "land"],
  [UnitType.MissileSilo, 0.15, "war"],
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
