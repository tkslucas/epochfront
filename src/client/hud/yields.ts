import type { ModKey } from "@openfront/engine-api/epoch/Mods";
import {
  RESOURCE_IDS,
  resourceDef,
} from "@openfront/engine-api/epoch/Resources";
import type { EpochPrivate } from "@openfront/engine-api/epoch/State";
import { buildingName } from "@openfront/engine-api/epoch/Structures";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import { districtYield } from "@openfront/engine-lib/epoch/Rules";
import type { PlayerView } from "../view";

export interface YieldPart {
  label: string;
  perSecond: number;
}

/** What each kind of district makes, before the player's percentages. */
export function districtParts(
  me: PlayerView,
  own: EpochPrivate,
  what: "science" | "culture" | "gold",
): YieldPart[] {
  const parts: YieldPart[] = [];
  for (const type of [
    UnitType.City,
    UnitType.Campus,
    UnitType.Monument,
    UnitType.Market,
  ]) {
    let perSecond = 0;
    let levels = 0;
    for (const u of me.units(type)) {
      if (u.isUnderConstruction()) continue;
      levels += u.level();
      perSecond += districtYield(type, u.level(), own.adjacency[u.id()] ?? 0)[
        what
      ];
    }
    if (perSecond > 0) {
      parts.push({
        label: `${buildingName(type, me.age())} × ${levels}`,
        perSecond,
      });
    }
  }
  return parts;
}

/** Resources held that touch any of these bonuses, by name. */
export function resourcesFor(own: EpochPrivate, ...keys: ModKey[]): string {
  return RESOURCE_IDS.filter((id) => {
    const mods = resourceDef(id).mods;
    return (own.resources[id] ?? 0) > 0 && keys.some((k) => mods[k]);
  })
    .map((id) => {
      const n = own.resources[id]!;
      return n > 1 ? `${resourceDef(id).name} × ${n}` : resourceDef(id).name;
    })
    .join(", ");
}
