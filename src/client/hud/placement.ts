import { weaponOf } from "@openfront/engine-api/epoch/Structures";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import {
  type BuildableUnit,
  Structures,
  UnitType,
} from "@openfront/engine-api/game/GameTypes";
import { wonderGround, wonderPrice } from "@openfront/engine-lib/epoch/Rules";
import { renderNumber } from "@openfront/engine-lib/Format";
import type { GameContext } from "../Session";
import type { GameView, PlayerView } from "../view";

/** Why nothing can be thrown, fired or dropped there. */
function shotProblem(game: GameView, me: PlayerView, tile: TileRef): string {
  const { name } = me.building(UnitType.MissileSilo);
  const { reach } = weaponOf(me.epoch()?.turns ?? []);
  const near = me
    .units(UnitType.MissileSilo)
    .filter(
      (u) =>
        !u.isUnderConstruction() &&
        game.euclideanDistSquared(u.tile(), tile) <= reach * reach,
    );
  if (near.length === 0) return `Too far: build a ${name.toLowerCase()} closer`;
  if (near.every((u) => game.epoch.off.has(u.id()))) return "Switched off";
  return near.every((u) => u.isInCooldown()) ? "Reloading" : "Can't aim there";
}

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
  const cost =
    wonder === null
      ? Number(unit.cost)
      : wonderPrice(me, wonder, game.epoch.own?.raised.length ?? 0);
  if (cost > gold) return `${renderNumber(cost - gold)} gold short`;
  if (unit.canUpgrade !== false && !uiState.preventStacking) return null;
  if (unit.canBuild !== false) {
    return wonder !== null && !wonderGround(game, wonder, unit.canBuild)
      ? "Needs the coast"
      : null;
  }
  if (type === UnitType.Warship) return "Needs water near a harbor";
  if (type === UnitType.AtomBomb) return shotProblem(game, me, tile);
  if (!Structures.has(type)) return "No missile ready";
  if (!game.isLand(tile)) return "Needs land";
  if (game.owner(tile) !== me) return "Not your land";
  if (type === UnitType.Port) return "Needs the coast";
  return "Too close to another building";
}
