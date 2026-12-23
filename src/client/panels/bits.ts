import { civDef } from "@openfront/engine-api/epoch/Civs";
import { PlayerType } from "@openfront/engine-api/game/GameTypes";
import { html, nothing, type TemplateResult } from "lit";
import { icon } from "../ui/Icon";
import type { PlayerView } from "../view";

/** Small pieces the panels share. */

/** A circle with progress around it and an icon inside. */
export function ring(
  share: number,
  color: string,
  inner: TemplateResult,
  size = 44,
  width = 3,
): TemplateResult {
  const r = (size - width) / 2;
  const length = 2 * Math.PI * r;
  return html`<span
    class="relative inline-flex flex-none items-center justify-center"
    style="width:${size}px;height:${size}px"
  >
    <svg class="absolute inset-0 -rotate-90" width=${size} height=${size}>
      <circle
        cx=${size / 2}
        cy=${size / 2}
        r=${r}
        fill="rgb(0 0 0 / .28)"
        stroke="rgb(255 240 210 / .14)"
        stroke-width=${width}
      ></circle>
      <circle
        class="ef-ring"
        cx=${size / 2}
        cy=${size / 2}
        r=${r}
        fill="none"
        stroke=${color}
        stroke-width=${width}
        stroke-linecap="round"
        stroke-dasharray=${length}
        stroke-dashoffset=${length * (1 - Math.max(0, Math.min(1, share)))}
        opacity=${share > 0.004 ? 1 : 0}
      ></circle>
    </svg>
    <span class="relative inline-flex">${inner}</span>
  </span>`;
}

export function meter(share: number, color: string, from = 0): TemplateResult {
  const pct = (x: number) => `${Math.max(0, Math.min(1, x)) * 100}%`;
  return html`<div class="meter relative">
    <span style="width:${pct(share)};background:${color}"></span>
    ${
      from > 0
        ? html`<i
            class="absolute inset-y-0 w-px bg-white/50"
            style="left:${pct(from)}"
          ></i>`
        : nothing
    }
  </div>`;
}

export function closeButton(
  close: () => void,
  label = "Close",
): TemplateResult {
  return html`<button
    class="btn btn-quiet size-9 min-h-0 p-0"
    aria-label=${label}
    title="${label} (Esc)"
    @click=${close}
  >
    ${icon("cancel", "size-4")}
  </button>`;
}

export const colorOf = (player: PlayerView): string =>
  player.territoryColor().toHex();

export function emblem(player: PlayerView, size = 28): TemplateResult {
  const civ = player.epoch()?.civ;
  return html`<span
    class="seal flex-none"
    style="width:${size}px;height:${size}px;background-color:${colorOf(player)}"
  >
    <span
      class="inline-flex drop-shadow-[0_1px_1px_rgb(0_0_0/.6)]"
      style="width:${size * 0.62}px;height:${size * 0.62}px"
      >${icon(civ === undefined ? "village" : civDef(civ).icon, "size-full")}</span
    >
  </span>`;
}

/** "Lucas of Brazil", or just the name when it is the civilization's own. */
export function fullName(player: PlayerView): string {
  const civ = player.epoch()?.civ;
  const name = player.displayName();
  if (civ === undefined) return name;
  const land = civDef(civ).name;
  return name.includes(land) ? name : `${name} of ${land}`;
}

export const landOf = (player: PlayerView): string => {
  const civ = player.epoch()?.civ;
  // Several people may lead the same country.
  return civ === undefined || player.type() === PlayerType.Human
    ? player.displayName()
    : civDef(civ).name;
};

export const plural = (n: number, one: string, many = `${one}s`): string =>
  `${n} ${n === 1 ? one : many}`;
