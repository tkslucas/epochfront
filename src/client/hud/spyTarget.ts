import type { SpyJob } from "@openfront/engine-api/epoch/State";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import {
  SPY_CAUGHT,
  SPY_JOBS,
  SPY_PICK,
  SPY_TARGETS,
  SPY_TECH,
} from "@openfront/engine-lib/epoch/Spies";
import { landOf } from "../panels/bits";
import type { GameView, PlayerView, UnitView } from "../view";

export const hasSpies = (game: GameView): boolean => game.epoch.knows(SPY_TECH);

const rivals = (me: PlayerView) => (unit: UnitView) => {
  const owner = unit.owner();
  return (
    owner !== me &&
    !me.isFriendly(owner) &&
    owner.epoch() !== null &&
    !unit.isUnderConstruction()
  );
};

const WORDS: Record<SpyJob, (land: string) => string> = {
  gold: (land) => `Steal gold from ${land}`,
  science: (land) => `Copy science from ${land}`,
  fort: (land) => `Knock out this fort of ${land}`,
};

/** What a spy sent to this place would do, in a few words; "" for nothing. */
export function spyWords(game: GameView, me: PlayerView, to: TileRef): string {
  if (!hasSpies(game)) return "";
  const rival = rivals(me);
  const [near] = game
    .nearbyUnits(to, SPY_PICK, SPY_TARGETS)
    .filter(({ unit }) => rival(unit))
    .sort((a, b) => a.distSquared - b.distSquared);
  if (near === undefined) return "";
  const { unit } = near;
  const now = game.ticks();
  const guarded = (game.epoch.guarded.get(unit.id()) ?? 0) - now;
  if (guarded > 0) return `On its guard for ${Math.ceil(guarded / 10)} s`;
  const words = WORDS[SPY_JOBS[unit.type()]!](landOf(unit.owner()));
  const caught = game
    .nearbyUnits(unit.tile(), SPY_CAUGHT, UnitType.DefensePost)
    .some(
      ({ unit: fort }) =>
        fort.id() !== unit.id() &&
        rival(fort) &&
        (game.epoch.forts.get(fort.id()) ?? 0) <= now,
    );
  return caught ? `${words}, but a fort would catch them` : words;
}
