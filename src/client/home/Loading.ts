import { AGES } from "@openfront/engine-api/epoch/Ages";
import type { CivDef } from "@openfront/engine-api/epoch/Civs";
import { pathDef } from "@openfront/engine-api/epoch/Paths";
import { html, nothing, svg, type TemplateResult } from "lit";
import { civEffects, civSeal } from "./civs";
import { icon } from "./icon";
import type { Step } from "./Play";

const STEPS: readonly [Step, string][] = [
  ["code", "Unrolling the map"],
  ["map", "Drawing the coastlines"],
  ["world", "Settling the nations"],
];

const ray = (k: number, n: number, from: number, to: number, width: number) =>
  svg`<path d="M0 ${-from}V${-to}" stroke-width=${width} transform="rotate(${(k / n) * 360})"/>`;
const all = (n: number) => Array.from({ length: n }, (_, k) => k);

/** A compass behind the emblem, its sailing lines running off the page. */
const ROSE = html`<svg
  class="hm-rose"
  viewBox="-500 -500 1000 1000"
  aria-hidden="true"
>
  ${all(32).map((k) => ray(k, 32, 172, 1400, k % 4 === 0 ? 1.1 : 0.6))}
  ${all(72).map((k) => ray(k, 72, 158, k % 6 === 0 ? 170 : 164, 1))}
  <circle r="158" />
  <circle r="172" />
  <circle r="176" />
  ${all(16).map(
    (
      k,
    ) => svg`<path class="hm-point" transform="rotate(${k * 22.5}) scale(${k % 4 === 0 ? 1 : k % 2 === 0 ? 0.82 : 0.68})"
      d="M0 -150L13 -70H0z"/><path transform="rotate(${k * 22.5}) scale(${k % 4 === 0 ? 1 : k % 2 === 0 ? 0.82 : 0.68})"
      d="M0 -150L-13 -70H0z"/>`,
  )}
</svg>`;

export interface LoadingOptions {
  civ: CivDef | null;
  step: Step;
  caughtUp: number;
  /** The world's name, when its game is already running. */
  late: string | null;
  /** The map is ready behind it. */
  leaving: boolean;
  onLeave(): void;
}

const heading = (text: string) =>
  html`<h1 class="mt-5 font-title text-5xl leading-none text-balance">
    ${text}
  </h1>`;

function people(civ: CivDef | null): TemplateResult {
  if (civ === null) {
    return html`${civSeal(null, "size-28 hm-seal-big")}
      ${heading("A people of fate's choosing")}
      <p class="mt-2 text-lg">Drawn as the world is settled</p>`;
  }
  return html`${civSeal(civ, "size-28 hm-seal-big")} ${heading(civ.name)}
    <p class="mt-2 font-title text-2xl italic">
      The ${pathDef(civ.path).name.toLowerCase()} path
    </p>
    <p class="mt-1 text-lg leading-snug">
      ${civEffects(civ).map((line) => html`<span class="block">${line}</span>`)}
    </p>`;
}

/** Whose nation a late joiner gets is up to the world. */
function underWay(name: string): TemplateResult {
  return html`<span class="hm-seal hm-seal-big size-28" style="--wax:#5b4a37"
      >${icon("flying-flag", "size-[62%]")}</span
    >
    ${heading(name)}
    <p class="mx-auto mt-3 max-w-xs text-lg leading-snug">
      This world is already turning. You take command of a nation the AI has
      been leading.
    </p>`;
}

/** From the start of a game to its first frame. */
export function loading(o: LoadingOptions): TemplateResult {
  const steps: readonly [Step, string][] =
    o.late !== null
      ? [...STEPS, ["catchup", "Catching up with the others"]]
      : STEPS;
  const at = o.leaving ? steps.length : steps.findIndex(([s]) => s === o.step);
  const done = (at + (o.step === "catchup" ? o.caughtUp : 0.5)) / steps.length;
  return html`<div
    class="hm-loading ${o.leaving ? "hm-reveal" : ""}"
    role="status"
    aria-live="polite"
  >
    ${ROSE}
    <div class="hm-loading-inner">
      ${o.late === null ? people(o.civ) : underWay(o.late)}
      <div class="hm-progress" style="--done:${Math.min(1, done)}">
        ${AGES.map(
          (age, i) =>
            html`<span
              class=${(i + 0.5) / AGES.length <= done ? "on" : ""}
              style="left:${((i + 0.5) / AGES.length) * 100}%"
              >${icon(age.icon, "size-4")}</span
            >`,
        )}
      </div>
      <p class="mt-3 text-lg font-medium" data-step=${o.step}>
        ${steps[Math.min(at, steps.length - 1)]?.[1]}${
          o.step === "catchup"
            ? html`, ${Math.round(o.caughtUp * 100)}%`
            : nothing
        }
      </p>
      <button class="hm-ink-link mt-4" @click=${o.onLeave}>Leave</button>
    </div>
  </div>`;
}
