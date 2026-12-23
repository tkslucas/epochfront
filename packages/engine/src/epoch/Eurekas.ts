import {
  resourceDef,
  type ResourceId,
} from "@openfront/engine-api/epoch/Resources";
import type { EurekaRule } from "@openfront/engine-api/epoch/Techs";
import { PlayerType, UnitType } from "@openfront/engine-api/game/GameTypes";
import type { Game, Player } from "../game/Game";
import type { PlayerEpoch } from "./PlayerEpoch";

/** How far along a eureka is, as [done, needed]. */
export function eurekaProgress(
  rule: EurekaRule,
  player: Player,
  e: PlayerEpoch,
  game: Game,
): [number, number] {
  switch (rule.kind) {
    case "conquer":
      return [rule.nation ? e.deeds.nations : e.deeds.conquests, rule.n];
    case "attacked":
      return [e.deeds.attacked ? 1 : 0, 1];
    case "bombed":
      return [e.deeds.bombed ? 1 : 0, 1];
    case "meet": {
      let met = 0;
      for (const p of player.nearby()) {
        if (p.isPlayer() && p.type() !== PlayerType.Bot) met++;
      }
      return [met, rule.n];
    }
    case "allies":
      return [player.allies().length, rule.n];
    case "villages":
      return [e.deeds.villages, rule.n];
    case "hits":
      return [e.deeds.hits, rule.n];
    case "landmark":
      return [e.deeds.landmarks > 0 ? 1 : 0, 1];
    case "wonders":
      return [e.wonders.length, rule.n];
    case "eurekas":
      return [e.eurekas.size, rule.n];
    case "land":
      return [Math.min(player.numTilesOwned(), rule.n), rule.n];
    case "shore": {
      let shore = 0;
      player.borderTiles().forEach((t) => {
        if (game.isShore(t)) shore++;
      });
      return [Math.min(shore, rule.n), rule.n];
    }
    case "troops":
      return [player.troops(), rule.n];
    case "gold":
      return [Number(player.gold()), rule.n];
    case "tradeGold":
      return [Number(player.tradeGold() + player.trainGold()), rule.n];
    case "boats":
      return [player.unitsConstructed(UnitType.TransportShip), rule.n];
    case "resource":
      return [e.resources.has(rule.id) ? 1 : 0, 1];
    case "luxuries": {
      let kinds = 0;
      for (const id of e.resources.keys()) {
        if (resourceDef(id as ResourceId).kind === "luxury") kinds++;
      }
      return [kinds, rule.n];
    }
    case "levels":
      return [player.unitsOwned(rule.type), rule.n];
  }
}
