import { type CivDef, CIVS } from "@openfront/engine-api/epoch/Civs";
import { describeMods } from "@openfront/engine-api/epoch/Mods";
import { html, nothing, type TemplateResult } from "lit";
import { inkOn } from "./color";
import { icon } from "./icon";

export const ALL_CIVS: readonly CivDef[] = CIVS;
export const civById = (id: string | null | undefined): CivDef | null =>
  ALL_CIVS.find((c) => c.id === id) ?? null;

const STARTS_WITH: Partial<Record<string, string>> = {
  animal_husbandry: "Knows animal husbandry from the start",
  sailing: "Knows sailing from the start",
};

/** What being this people gives, one line each. */
export function civEffects(civ: CivDef): string[] {
  const lines = describeMods(civ.mods ?? {});
  if (civ.effect !== undefined) lines.unshift(civ.effect);
  if (civ.tech !== undefined) {
    lines.push(
      STARTS_WITH[civ.tech] ?? `Starts with ${civ.tech.replaceAll("_", " ")}`,
    );
  }
  return lines;
}

/** A people's emblem pressed in wax; a die when it's left to chance. */
export function civSeal(civ: CivDef | null, size = "size-10"): TemplateResult {
  const color = civ?.color ?? "#5b4a37";
  return html`<span
    class="hm-seal ${size}"
    style="--wax:${color};color:${inkOn(color)}"
    >${icon(civ?.icon ?? "perspective-dice-six-faces-random", "size-[62%]")}</span
  >`;
}

export const maybe = (show: boolean, what: () => TemplateResult) =>
  show ? what() : nothing;
