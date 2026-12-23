import {
  type WonderGround,
  wonderDef,
} from "@openfront/engine-api/epoch/Wonders";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import {
  type BuildableUnit,
  Structures,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import { wonderGround, wonderPrice } from "@openfront/engine-lib/epoch/Rules";
import { renderNumber } from "@openfront/engine-lib/Format";
import type { GameContext } from "../Session";
import type { PlayerView } from "../view";

const GROUND: Record<WonderGround, string> = {
  plains: "Needs flat ground",
  hills: "Needs hills or mountains",
  coast: "Needs the coast",
  any: "",
};

/** Why it can't go on this tile, in a few words, or null when it can. */
export function placementProblem(
  { game, uiState }: GameContext,
  me: PlayerView,
  tile: TileRef,
  unit: BuildableUnit,
  gold = Number(me.gold()),
): string | null {
  const { type } = unit;
  const wonder = type === UnitType.Wonder ? uiState.ghostWonder : null;
  const cost = wonder === null ? Number(unit.cost) : wonderPrice(me, wonder);
  if (cost > gold) return `${renderNumber(cost - gold)} gold short`;
  if (unit.canUpgrade !== false && !uiState.preventStacking) return null;
  if (unit.canBuild !== false) {
    return wonder !== null &&
      !wonderGround(game, wonderDef(wonder), unit.canBuild)
      ? GROUND[wonderDef(wonder).ground]
      : null;
  }
  if (type === UnitType.Warship) return "Needs water near a harbor";
  if (!Structures.has(type)) {
    return type === UnitType.Bomber
      ? "Out of reach, or still reloading"
      : "No missile ready";
  }
  if (!game.isLand(tile)) return "Needs land";
  if (game.owner(tile) !== me) return "Not your land";
  if (type === UnitType.Port) return "Needs the coast";
  return "Too close to another building";
}
