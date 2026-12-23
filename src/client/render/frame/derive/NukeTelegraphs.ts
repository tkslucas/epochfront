import { WEAPONS } from "@openfront/engine-api/epoch/Structures";
import { lineOf } from "@openfront/engine-lib/epoch/Shots";
import type { NukeTelegraphData, UnitState } from "../../types";
import { NUKE_MAGNITUDES, UT_ATOM_BOMB } from "../../types";

// Must match RelationMatrix.ts
const RELATION_FRIENDLY = 1;

export const TELEGRAPH_SELF = 0;
export const TELEGRAPH_FRIENDLY = 1;
export const TELEGRAPH_ENEMY = 2;

/**
 * Classify a nuke owner relative to the local player:
 * 0 = own nuke, 1 = ally/teammate, 2 = everyone else.
 * No local player (replay / spectator) → everything is 2 (enemy color).
 */
function classifyOwner(
  ownerID: number,
  localPlayerID: number,
  relationMatrix: Uint8Array | undefined,
  relationSize: number,
): number {
  if (localPlayerID <= 0) return TELEGRAPH_ENEMY;
  if (ownerID === localPlayerID) return TELEGRAPH_SELF;
  if (
    relationMatrix &&
    ownerID > 0 &&
    ownerID < relationSize &&
    localPlayerID < relationSize &&
    relationMatrix[localPlayerID * relationSize + ownerID] === RELATION_FRIENDLY
  ) {
    return TELEGRAPH_FRIENDLY;
  }
  return TELEGRAPH_ENEMY;
}

/**
 * Extract nuke telegraph circles for active nukes with targets.
 *
 * Each telegraph carries a `relation` (self / friendly / enemy) so the
 * renderer can color it by who launched the nuke. Pass the local player's
 * smallID plus the relation matrix from RelationMatrix.ts; omit them in
 * replay / spectator mode to color everything as enemy.
 */
export function extractNukeTelegraphs(
  units: ReadonlyMap<number, UnitState>,
  mapW: number,
  localPlayerID = 0,
  relationMatrix?: Uint8Array,
  relationSize = 0,
  motionPlans?: ReadonlyMap<
    number,
    { startTick: number; path?: ArrayLike<number> }
  >,
  currentTick = 0,
): NukeTelegraphData[] {
  const telegraphs: NukeTelegraphData[] = [];
  for (const u of units.values()) {
    if (u.targetTile === null || !u.isActive || u.waitTicks > 0) continue;

    const plan = motionPlans?.get(u.id);
    if (plan && plan.startTick > currentTick) continue;

    const weapon =
      u.unitType === UT_ATOM_BOMB ? WEAPONS[u.variant ?? -1] : undefined;
    const mag =
      weapon === undefined
        ? NUKE_MAGNITUDES[u.unitType]
        : { inner: weapon.radius * 0.5, outer: weapon.radius };
    if (!mag) continue;
    const x = u.targetTile % mapW;
    const y = (u.targetTile - x) / mapW;
    const from = plan?.path?.[0] ?? u.pos;
    telegraphs.push({
      x,
      y,
      ...(weapon !== undefined &&
        weapon.line > 0 && {
          line: lineOf(
            weapon,
            { x: from % mapW, y: Math.floor(from / mapW) },
            { x, y },
          ),
        }),
      innerRadius: mag.inner,
      outerRadius: mag.outer,
      relation: classifyOwner(
        u.ownerID,
        localPlayerID,
        relationMatrix,
        relationSize,
      ),
    });
  }
  return telegraphs;
}
