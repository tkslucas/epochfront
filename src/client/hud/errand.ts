import type {
  Scout,
  ScoutTask,
  SpyJob,
} from "@openfront/engine-api/epoch/State";
import { WONDER_IDS, wonderDef } from "@openfront/engine-api/epoch/Wonders";
import type { TileRef } from "@openfront/engine-api/game/GameMap";
import { scoutLeft } from "@openfront/engine-lib/epoch/Scouts";
import {
  GUARD_REACH,
  LOAN_TICKS,
  SCOUT_TARGETS,
  SPY_AGE,
  SPY_PICK,
  spyJob,
  SWITCHED_OFF,
} from "@openfront/engine-lib/epoch/Spies";
import { renderNumber } from "@openfront/engine-lib/Format";
import { landOf } from "../panels/bits";
import type { GameView, PlayerView, UnitView } from "../view";

/** Whether their scouts can steal, and not only visit. */
export const spies = (player: PlayerView | null): boolean =>
  player !== null && player.age() >= SPY_AGE;

const MINUTES = `${LOAN_TICKS / 600} minutes`;

const wonderOf = (unit: UnitView) => {
  const variant = unit.variant();
  return variant === null ? undefined : WONDER_IDS[variant];
};

function theft(job: SpyJob, unit: UnitView): string {
  const owner = unit.owner();
  switch (job) {
    case "gold":
      return `Steal gold from ${landOf(owner)}`;
    case "science":
      return `Copy science from ${landOf(owner)}`;
    case "off":
      return `Switch this ${owner.building(unit.type()).name.toLowerCase()} off for ${SWITCHED_OFF / 10} s`;
    case "wonder":
      return `Take what ${wonderDef(wonderOf(unit)!).name} does for ${MINUTES}`;
  }
}

/** Whether one of theirs stands watch close enough to catch a thief. */
function watched(game: GameView, unit: UnitView): boolean {
  const now = game.ticks();
  return [...game.epoch.scouts.values()].some(
    (s) =>
      s.player === unit.owner().smallID() &&
      s.task?.job === "guard" &&
      s.task.hides !== null &&
      s.task.hides > now &&
      game.euclideanDistSquared(s.path[s.path.length - 1], unit.tile()) <=
        GUARD_REACH * GUARD_REACH,
  );
}

/** What a scout of ours would do at one building; null for nothing. */
function errandAt(
  game: GameView,
  me: PlayerView,
  unit: UnitView,
): string | null {
  const { epoch } = game;
  const owner = unit.owner();
  if (unit.isUnderConstruction() || owner.epoch() === null) return null;
  if (owner === me) {
    return `Stand guard here for ${MINUTES}, against thieves`;
  }
  const job = me.isFriendly(owner) ? null : spyJob(unit.type(), me.age());
  const wait = (epoch.guarded.get(unit.id()) ?? 0) - game.ticks();
  if (job !== null && wait <= 0) {
    if (
      !epoch.players.get(owner.smallID())?.effects.includes("forbidden_city")
    ) {
      return `${theft(job, unit)}${watched(game, unit) ? ", but a guard would catch them" : ""}`;
    }
  }
  const visits = epoch.own?.visits;
  const wonder = wonderOf(unit);
  if (unit.type() === "Wonder" && wonder !== undefined) {
    if (visits?.wonders.includes(wonder)) {
      return `Borrow what ${wonderDef(wonder).name} does for ${MINUTES}`;
    }
  } else if (visits?.countries.includes(owner.smallID())) {
    return `Visit ${landOf(owner)} and learn from them`;
  }
  return job !== null && wait > 0
    ? `On their guard for ${Math.ceil(wait / 10)} s`
    : null;
}

/** What a scout sent to this place would do, in a few words; "" for nothing. */
export function errandWords(
  game: GameView,
  me: PlayerView,
  to: TileRef,
): string {
  const near = game
    .nearbyUnits(to, SPY_PICK, SCOUT_TARGETS)
    .sort((a, b) => a.distSquared - b.distSquared || a.unit.id() - b.unit.id());
  for (const { unit } of near) {
    const words = errandAt(game, me, unit);
    if (words !== null) return words;
  }
  return "";
}

const GOING: Record<ScoutTask["job"], string> = {
  visit: "On the way to a visit",
  guard: "On the way to stand guard",
  gold: "On the way to steal gold",
  science: "On the way to copy science",
  off: "On the way to switch something off",
  wonder: "On the way to a wonder",
};

/** What a scout of ours is doing now. */
export function doing(s: Scout, now: number): string {
  const { task } = s;
  const left = `${Math.ceil(scoutLeft(s, now) / 10)} s left`;
  if (task === null) return `Exploring, ${left}`;
  if (task.loot !== null) {
    return `Taking ${renderNumber(task.loot)} ${task.job} home`;
  }
  if (task.hides === null) return GOING[task.job];
  return task.job === "guard"
    ? `On guard, ${left}`
    : `At work for ${Math.max(0, Math.ceil((task.hides - now) / 10))} s`;
}
