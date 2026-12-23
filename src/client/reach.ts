import type { TileRef } from "@openfront/engine-api/game/GameMap";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import type { GameView, PlayerView } from "./view";

/** A click sends boats no further than this, in tiles. */
const BOAT_REACH = 120;

/** How a click on this tile sends troops there, or null when they can't go. */
export async function wayTo(
  game: GameView,
  me: PlayerView,
  tile: TileRef,
): Promise<"land" | "sea" | null> {
  const actions = await me.actions(tile, [UnitType.TransportShip]);
  if (actions.canAttack) return "land";
  const from = actions.buildableUnits.find(
    (u) => u.type === UnitType.TransportShip,
  )?.canBuild;
  return from !== undefined &&
    from !== false &&
    game.isLand(tile) &&
    game.euclideanDistSquared(tile, from) < BOAT_REACH ** 2
    ? "sea"
    : null;
}
