import {
  AGES,
  LAST_AGE,
  TECHS_TO_ADVANCE,
} from "@openfront/engine-api/epoch/Ages";
import { describeMods } from "@openfront/engine-api/epoch/Mods";
import { pathIndex } from "@openfront/engine-api/epoch/Paths";
import { RESOURCES } from "@openfront/engine-api/epoch/Resources";
import type { EpochPrivate } from "@openfront/engine-api/epoch/State";
import {
  buildingDef,
  lookOf,
  turnedBy,
} from "@openfront/engine-api/epoch/Structures";
import {
  EUREKA_SHARE,
  TECHS,
  type TechDef,
  techDef,
  type TechId,
} from "@openfront/engine-api/epoch/Techs";
import { WONDERS } from "@openfront/engine-api/epoch/Wonders";
import { UnitType } from "@openfront/engine-api/game/GameTypes";
import { renderNumber, renderTroops } from "@openfront/engine-lib/Format";

export const ALL_TECHS = TECHS as readonly (TechDef & { id: TechId })[];

export type TechStatus =
  | "known"
  | "researching"
  | "queued"
  | "available"
  | "locked";

export interface TechState {
  def: TechDef & { id: TechId };
  status: TechStatus;
  /** Place in the queue from 1; 0 when it isn't there. */
  order: number;
  cost: number;
  /** Science already in it. */
  have: number;
  /** Seconds left at the current pace, once its turn comes. */
  seconds: number;
  eureka: boolean;
  eurekaProgress: [number, number] | null;
}

/** Every technology as the local player stands to it. */
export function techStates(
  own: EpochPrivate,
  age: number,
): Map<TechId, TechState> {
  const known = new Set(own.known);
  const eurekas = new Set(own.eurekas);
  const out = new Map<TechId, TechState>();
  for (const def of ALL_TECHS) {
    const order = own.queue.indexOf(def.id) + 1;
    const ready =
      def.age <= age && def.requires.every((r) => known.has(r as TechId));
    const cost = own.costs[def.id] ?? 0;
    const have = Math.min(cost, own.progress[def.id] ?? 0);
    out.set(def.id, {
      def,
      status: known.has(def.id)
        ? "known"
        : order === 1
          ? "researching"
          : order > 1
            ? "queued"
            : ready
              ? "available"
              : "locked",
      order,
      cost,
      have,
      seconds: (cost - have) / Math.max(0.1, own.science),
      eureka: eurekas.has(def.id),
      eurekaProgress: own.eurekaProgress[def.id] ?? null,
    });
  }
  return out;
}

/** How many technologies of this age are still needed to leave it. */
export function techsToAdvance(known: readonly TechId[], age: number): number {
  if (age >= LAST_AGE) return 0;
  const have = known.filter((id) => techDef(id).age === age).length;
  return Math.max(0, TECHS_TO_ADVANCE - have);
}

export interface Unlock {
  icon: string;
  name: string;
  does: string;
  kind: "building" | "wonder" | "resource" | "effect";
  /** A building everyone with the path already has, made better. */
  better?: boolean;
  /** A resource's own. */
  color?: string;
}

/** What learning a technology gives, apart from its bonuses. */
export function unlocksOf(def: TechDef, age: number): Unlock[] {
  const out: Unlock[] = [];
  for (const type of def.unlocks ?? []) {
    if (type === UnitType.TransportShip) {
      out.push({
        icon: "trireme",
        name: "Boats",
        does: "Send troops across water",
        kind: "building",
      });
      continue;
    }
    // What a launcher throws comes with it.
    if (type === UnitType.AtomBomb || buildingDef(type) === undefined) continue;
    out.push({
      ...lookOf(type, Math.max(age, def.age), []),
      kind: "building",
    });
  }
  const turns = turnedBy(def.id as TechId);
  if (turns !== undefined) {
    const look = lookOf(turns.type, Math.max(age, def.age), [def.id as TechId]);
    out.push({
      ...look,
      better: buildingDef(turns.type)?.names.includes(look.name),
      kind: "building",
    });
  }
  if (def.effect !== undefined) {
    out.push({
      icon: "sparkles",
      name: def.effect,
      does: "",
      kind: "effect",
    });
  }
  for (const r of RESOURCES) {
    if ("revealedBy" in r && r.revealedBy === def.id) {
      out.push({
        icon: r.icon,
        name: r.name,
        does: `Shows ${r.name.toLowerCase()} on the map`,
        kind: "resource",
        color: `color-mix(in srgb, ${r.color} 60%, #f1e8d6)`,
      });
    }
  }
  for (const w of WONDERS) {
    if (w.tech === def.id) {
      out.push({
        icon: w.icon,
        name: w.name,
        does: "Wonder",
        kind: "wonder",
      });
    }
  }
  return out;
}

export const bonusesOf = (def: TechDef): string[] =>
  describeMods(def.mods ?? {});

/** The eureka's count, in the units its text uses; empty for yes or no. */
export function eurekaCount(state: TechState): string {
  const p = state.eurekaProgress;
  if (p === null || state.eureka || p[1] <= 1) return "";
  const show =
    state.def.eureka.rule.kind === "troops" ? renderTroops : renderNumber;
  return `${show(Math.min(p[0], p[1]))}/${show(p[1])}`;
}

export function clock(seconds: number): string {
  const s = Math.max(0, Math.ceil(seconds));
  if (s >= 3600) {
    const m = Math.floor(s / 60);
    return `${Math.floor(m / 60)}h ${m % 60}m`;
  }
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export interface Suggestion {
  state: TechState;
  why: string;
}

/**
 * A few good choices for now, each with its reason: a eureka already met,
 * something new to build, or the shortest way into the next age.
 */
export function suggestTechs(
  states: ReadonlyMap<TechId, TechState>,
  age: number,
  /** Always among them. */
  sure?: TechId,
  count = 3,
): Suggestion[] {
  const open = [...states.values()].filter((s) => s.status === "available");
  const cheapest = Math.min(...open.map((s) => s.cost - s.have));
  const scored = open.map((state) => {
    const { def } = state;
    const left = state.cost - state.have;
    const building = (def.unlocks ?? [])[0];
    const progress = state.eurekaProgress;
    let score = (cheapest / Math.max(1, left)) * 1.5;
    let why = "";
    if (def.age === age) score += 1;
    if (def.mods?.science !== undefined) score += 1;
    if (building !== undefined) score += 1.5;
    if (def.id === "commerce") score += 2.5;
    if (state.eureka) {
      score += 2;
      why = "Eureka met";
    } else if (
      progress !== null &&
      progress[1] > 1 &&
      progress[0] / progress[1] >= 0.5
    ) {
      // Its eureka is close: better to wait for it.
      score -= 1.2;
    }
    if (why === "") {
      const [first] = unlocksOf(def, age);
      why =
        first !== undefined && first.kind !== "effect"
          ? first.kind === "resource"
            ? first.does
            : `Unlocks ${first.name}`
          : (def.effect ?? bonusesOf(def)[0] ?? "");
    }
    return { state, why, score };
  });
  const best = scored.sort(
    (a, b) =>
      b.score - a.score ||
      pathIndex(a.state.def.path) - pathIndex(b.state.def.path),
  );
  const at = best.findIndex((s) => s.state.def.id === sure);
  if (at >= count) best.splice(count - 1, 0, ...best.splice(at, 1));
  return best.slice(0, count);
}

export const ageName = (age: number): string =>
  AGES[Math.max(0, Math.min(LAST_AGE, age))].name;
export const ageIcon = (age: number): string =>
  AGES[Math.max(0, Math.min(LAST_AGE, age))].icon;

export { EUREKA_SHARE };
