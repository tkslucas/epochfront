import {
  type CivDef,
  type CivId,
  civDef,
  CIVS,
  PLAYER_CIVS,
} from "@openfront/engine-api/epoch/Civs";
import { describeMods } from "@openfront/engine-api/epoch/Mods";
import { pathDef } from "@openfront/engine-api/epoch/Paths";
import { techDef, type TechId } from "@openfront/engine-api/epoch/Techs";
import { html, nothing, type TemplateResult } from "lit";
import { inkOn } from "./color";
import { icon } from "./icon";

export const civById = (id: string | null | undefined): CivDef | null =>
  CIVS.find((c) => c.id === id) ?? null;

/** The three to choose from, one for each path. */
export const CHOICES = PLAYER_CIVS.map((id) => ({
  id,
  civ: civDef(id),
  path: pathDef(civDef(id).path),
}));
/** The one chosen before, or the first. */
export const chosenCiv = (id: string | null): CivId =>
  PLAYER_CIVS.find((c) => c === id) ?? PLAYER_CIVS[0];

/** What being this people gives, one line each. */
export function civEffects(civ: CivDef): string[] {
  const path = pathDef(civ.path);
  return [
    ...describeMods(path.mods),
    `Starts with ${techDef(path.tech as TechId).name.toLowerCase()}`,
  ];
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
