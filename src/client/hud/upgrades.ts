import { stageOf } from "@openfront/engine-api/epoch/Structures";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import { districtYield, haulOf } from "@openfront/engine-lib/epoch/Rules";
import { renderNumber, renderTroops } from "@openfront/engine-lib/Format";
import type { GameView, PlayerView, UnitView } from "../view";
import { small } from "./format";
import type { Gain } from "./trade";

/** What one building brings in, with its owner's bonuses. */
export function income(
  owner: PlayerView,
  type: UnitType,
  level: number,
  adjacent: number,
): { science: number; gold: number } {
  const y = districtYield(type, level, adjacent);
  return {
    science: y.science * (1 + owner.mod("science")),
    gold: y.gold * (1 + owner.mod("gold")),
  };
}

const PLURAL = { caravan: "caravans", coach: "coaches", train: "trains" };

const levels = (owner: PlayerView, type: UnitType): number =>
  owner
    .units(type)
    .reduce((sum, u) => sum + (u.isUnderConstruction() ? 0 : u.level()), 0);

const cityTroops = (game: GameView, owner: PlayerView): number =>
  game.config().cityTroopIncrease() * (1 + owner.mod("troopCap"));

/** What a new building adds wherever it stands. */
export function buildGains(
  game: GameView,
  owner: PlayerView,
  type: UnitType,
): Gain[] {
  const y = income(owner, type, 1, 0);
  const gains: Gain[] = [];
  if (type === UnitType.City) {
    const troops = renderTroops(cityTroops(game, owner));
    gains.push({ amount: `+${troops}`, label: "maximum troops" });
  }
  if (y.science > 0) {
    const label = "science per second";
    gains.push({ amount: `+${small(y.science)}`, label });
  }
  if (y.gold > 0) {
    const label = "gold per second";
    gains.push({ amount: `+${renderNumber(y.gold)}`, label });
  }
  return gains;
}

/** What `more` levels of a building of one's own would add, a line each. */
export function upgradeGains(
  game: GameView,
  unit: UnitView,
  more = 1,
): string[] {
  const owner = unit.owner();
  const type = unit.type();
  const now = unit.level();
  const config = game.config();
  const adjacent = game.epoch.own?.adjacency[unit.id()] ?? 0;
  const before = income(owner, type, now, adjacent);
  const after = income(owner, type, now + more, adjacent);
  const lines: string[] = [];
  /** Traffic grows less than evenly: a small land's first levels send more. */
  const traffic = (what: string, weigh = (_: number) => 1) => {
    const rate = (n: number) => n * config.smallEconomySpawnBoost(n) * weigh(n);
    const owned = Math.max(1, levels(owner, type));
    const share = rate(owned + more) / rate(owned) - 1;
    lines.push(`+${Math.max(1, Math.round(share * 100))}% ${what}`);
  };
  switch (type) {
    case UnitType.City: {
      const troops = more * cityTroops(game, owner);
      lines.push(`+${renderTroops(troops)} maximum troops`);
      break;
    }
    case UnitType.Port:
      traffic("trade ships");
      break;
    case UnitType.MissileSilo:
      lines.push(`${now + more} shots ready at once, up from ${now}`);
      break;
    case UnitType.SAMLauncher: {
      const reach = config.samRange(now + more) / config.samRange(now) - 1;
      lines.push(
        `${now + more} missiles ready at once, up from ${now}`,
        `+${Math.round(reach * 100)}% reach`,
      );
      break;
    }
  }
  if (after.science > 0) {
    lines.push(`+${small(after.science - before.science)} science per second`);
  }
  if (after.gold > 0) {
    lines.push(`+${renderNumber(after.gold - before.gold)} gold per second`);
  }
  const turns = owner.epoch()?.turns ?? [];
  if (type === UnitType.Factory) {
    traffic(PLURAL[haulOf(stageOf(type, turns))], (n) => 1 / (n + 20));
  }
  return lines;
}
