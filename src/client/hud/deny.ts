import type { TileRef } from "@openfront/engine-api/game/GameMap";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import { MouseUpEvent } from "../InputHandler";
import type { Cleanup } from "../Lifecycle";
import type { GameContext } from "../Session";
import { PlayCueEvent } from "../sound/Sounds";
import type { PlayerView } from "../view";
import { placementProblem } from "./placement";

/** How far from its landing a click still sends a boat; as in Session. */
const BOAT_REACH = 120;

/** Sounds the "deny" cue when a click on the map can't do what it asks. */
export function denyClicks(context: GameContext): Cleanup {
  const { game, bus, stage, uiState } = context;

  const canPlace = async (me: PlayerView, tile: TileRef): Promise<boolean> => {
    const type = uiState.ghostStructure!;
    // Read now: by the time of the answer the click itself has cost some.
    const gold = Number(me.gold());
    const stacking = !!uiState.preventStacking;
    const [unit] = await me.buildables(tile, [type], stacking);
    return (
      unit !== undefined &&
      placementProblem(context, me, tile, unit, gold) === null
    );
  };
  const canSend = async (me: PlayerView, tile: TileRef): Promise<boolean> => {
    // Water and one's own land are clicked for other reasons.
    if (!game.isLand(tile) || game.owner(tile) === me) return true;
    const actions = await me.actions(tile, [UnitType.TransportShip]);
    if (actions.canAttack) return true;
    const boat = actions.buildableUnits.find(
      (u) => u.type === UnitType.TransportShip,
    )?.canBuild;
    return (
      boat !== undefined &&
      boat !== false &&
      game.euclideanDistSquared(tile, boat) < BOAT_REACH ** 2
    );
  };

  return bus.on(MouseUpEvent, (e) => {
    const me = game.myPlayer();
    if (me === null || !me.isAlive() || game.inSpawnPhase()) return;
    const { x, y } = stage.transform.screenToWorldCoordinates(e.x, e.y);
    if (!game.isValidCoord(x, y)) return;
    const tile = game.ref(x, y);
    const can =
      uiState.ghostStructure !== null ? canPlace(me, tile) : canSend(me, tile);
    can
      .then((ok) => {
        if (!ok) bus.emit(new PlayCueEvent("deny"));
      })
      .catch((error: unknown) => console.warn(error));
  });
}
