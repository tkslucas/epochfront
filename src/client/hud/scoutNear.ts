import type { Scout } from "@openfront/engine-api/epoch/State";
import { Cell } from "@openfront/engine-api/game/GameTypes";
import { scoutAt } from "@openfront/engine-lib/epoch/Scouts";
import type { GameContext } from "../Session";

/** Where on the map a scout is now, between two tiles of its path. */
export function placeOf(
  { game }: GameContext,
  s: Scout,
): { x: number; y: number } {
  const width = game.width();
  const { index, toward } = scoutAt(width, s.path, game.ticks() - s.from);
  const a = s.path[index];
  const b = s.path[Math.min(index + 1, s.path.length - 1)];
  return {
    x: game.x(a) + (game.x(b) - game.x(a)) * toward,
    y: game.y(a) + (game.y(b) - game.y(a)) * toward,
  };
}

/** The scout nearest to a point of the screen, of those wanted. */
export function scoutNear(
  context: GameContext,
  point: { x: number; y: number },
  reach: number,
  wanted: (s: Scout) => boolean,
): Scout | null {
  let best: Scout | null = null;
  let least = reach;
  for (const s of context.game.epoch.scouts.values()) {
    if (!wanted(s)) continue;
    const { x, y } = placeOf(context, s);
    const at = context.stage.transform.worldToScreenCoordinates(new Cell(x, y));
    // The figure stands on its place.
    const d = Math.hypot(at.x - point.x, at.y - 8 - point.y);
    if (d >= least) continue;
    least = d;
    best = s;
  }
  return best;
}
